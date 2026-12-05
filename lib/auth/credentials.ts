/**
 * Email + password auth.
 * Signup emails a 6-digit code; the account is created only once it is confirmed. Sign-in is password then a 6-digit email OTP.
 * Forgot-password emails a one-time reset link.
 *
 * Mongo is the source of truth for credentials. Prisma/Postgres is synced
 * when reachable and must never block sending mail.
 */

import { createHash, randomBytes } from 'crypto';
import { getDb } from '@/lib/repo';
import { prisma } from '@/lib/db/prisma';
import { timedQuery } from '@/lib/db/queryStats';
import {
  generateOtpCode,
  hashOtp,
  hashPassword,
  normalizeEmail,
  verifyOtpCode,
  verifyPassword,
} from '@/lib/adminAuth';
import {
  isSmtpConfigured,
  sendLearnerLoginOtpEmail,
  sendLearnerSignupOtpEmail,
  sendLearnerPasswordResetEmail,
  sendLearnerVerifyEmail,
} from '@/lib/email';
import { createSession, type SessionUser } from '@/lib/auth/session';
import { isOnboardingComplete } from '@/lib/learn/identity';
import {
  ensureUniqueLearnerEmails,
  findLearnerByEmail,
  getLearner,
  reconcileDuplicateLearnersForEmail,
  type LearnerDoc,
} from '@/lib/learn/repo';
import { PERSONAL_CONTEXT } from '@/lib/learn/identity';
import { withTimeout } from '@/lib/withTimeout';

const PRISMA_MS = 2_500;

export const AUTH_LINK = {
  verifyTtlMs: 24 * 60 * 60 * 1000,
  resetTtlMs: 24 * 60 * 60 * 1000,
  resendMs: 60 * 1000,
} as const;

/** After password succeeds, a 6-digit email OTP must be confirmed. */
export const LOGIN_OTP = {
  ttlMs: 10 * 60 * 1000,
  resendMs: 60 * 1000,
  lockMs: 60 * 1000,
  maxAttempts: 4,
  passwordWindowMs: 15 * 60 * 1000,
} as const;

type LoginOtpDoc = {
  email: string;
  codeHash: string;
  attempts: number;
  lockedUntil?: Date | null;
  passwordOkAt: Date;
  createdAt: Date;
  expiresAt: Date;
};

type PendingSignup = {
  email: string;
  name: string;
  passwordHash: string;
  tokenHash?: string;
  tokenSentAt?: Date;
  /** Signup email OTP: the account is only created once this code is confirmed. */
  otpHash?: string;
  otpAttempts?: number;
  otpLockedUntil?: Date | null;
  otpSentAt?: Date;
  otpExpiresAt?: Date;
  createdAt: Date;
  expiresAt: Date;
};

/** Signup: a 6-digit code emailed before any account exists. */
export const SIGNUP_OTP = {
  ttlMs: 10 * 60 * 1000,
  resendMs: 60 * 1000,
  lockMs: 60 * 1000,
  maxAttempts: 4,
  pendingTtlMs: 60 * 60 * 1000,
} as const;

type AuthLinkDoc = {
  tokenHash: string;
  purpose: 'verify' | 'reset';
  email: string;
  createdAt: Date;
  expiresAt: Date;
  usedAt?: Date | null;
};

export type AuthLinkPeek = {
  purpose: 'verify' | 'reset';
  email: string;
  used: boolean;
  expired: boolean;
};

type CredentialAccount = {
  email: string;
  passwordHash: string;
  userId: string;
  name: string;
  emailVerified: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type AuthError = {
  error: string;
  status: number;
  unverified?: boolean;
  remainingAttempts?: number;
  retryAfterSec?: number;
  needsPassword?: boolean;
};

function splitName(name: string): { firstName: string | null; lastName: string | null } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { firstName: null, lastName: null };
  if (parts.length === 1) return { firstName: parts[0], lastName: null };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

function newLocalUserId() {
  return `usr_${randomBytes(12).toString('hex')}`;
}

function generateLinkToken() {
  // Hex only — email clients and query parsers never mangle 0-9a-f.
  return randomBytes(32).toString('hex');
}

function normalizeToken(raw: string) {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/^token=/i, '');
}

function hashLinkToken(token: string) {
  return createHash('sha256').update(normalizeToken(token)).digest('hex');
}

function smtpErrorMessage(err: unknown) {
  if (err instanceof Error && err.message === 'smtp_not_configured') {
    return 'Email delivery is not configured.';
  }
  if (err instanceof Error && err.message === 'smtp_timeout') {
    return 'Could not send the email in time. Please try again.';
  }
  if (err instanceof Error && err.message === 'smtp_auth') {
    return 'Email credentials were rejected. Check SMTP user, password, and From address.';
  }
  return 'Could not send the email. Please try again.';
}

async function pendingCol() {
  const db = await getDb();
  await db.collection('auth_pending_signups').createIndex({ email: 1 }, { unique: true }).catch(() => {});
  await db.collection('auth_pending_signups').createIndex({ tokenHash: 1 }).catch(() => {});
  return db.collection('auth_pending_signups');
}

let credentialsMaintenanceStarted = false;

async function credentialsCol() {
  const db = await getDb();
  // Index + dedupe maintenance runs once per instance in the background so sign-in never waits on it.
  if (!credentialsMaintenanceStarted) {
    credentialsMaintenanceStarted = true;
    void (async () => {
      await db.collection('auth_credentials').createIndex({ email: 1 }, { unique: true }).catch(() => {});
      await db.collection('auth_credentials').createIndex({ userId: 1 }).catch(() => {});
      await ensureUniqueLearnerEmails().catch(() => {});
    })();
  }
  return db.collection('auth_credentials');
}

async function resetsCol() {
  const db = await getDb();
  await db.collection('auth_password_resets').createIndex({ tokenHash: 1 }, { unique: true }).catch(() => {});
  await db.collection('auth_password_resets').createIndex({ email: 1 }).catch(() => {});
  return db.collection('auth_password_resets');
}

async function linksCol() {
  const db = await getDb();
  await db.collection('auth_links').createIndex({ tokenHash: 1 }, { unique: true }).catch(() => {});
  await db.collection('auth_links').createIndex({ email: 1, purpose: 1, createdAt: -1 }).catch(() => {});
  return db.collection('auth_links');
}

async function loginOtpsCol() {
  const db = await getDb();
  await db.collection('login_otps').createIndex({ email: 1 }, { unique: true }).catch(() => {});
  await db.collection('login_otps').createIndex({ expiresAt: 1 }).catch(() => {});
  return db.collection('login_otps');
}

async function issueAuthLink(opts: {
  email: string;
  purpose: 'verify' | 'reset';
  ttlMs: number;
}): Promise<{ token: string } | AuthError> {
  const email = normalizeEmail(opts.email);
  const col = await linksCol();
  const recent = await col.findOne(
    { email, purpose: opts.purpose },
    { sort: { createdAt: -1 } },
  );
  if (
    recent?.createdAt &&
    !recent.usedAt &&
    Date.now() - new Date(recent.createdAt).getTime() < AUTH_LINK.resendMs
  ) {
    return { error: 'Please wait a minute before requesting another email.', status: 429 };
  }

  const token = generateLinkToken();
  const now = new Date();
  await col.insertOne({
    tokenHash: hashLinkToken(token),
    purpose: opts.purpose,
    email,
    createdAt: now,
    expiresAt: new Date(now.getTime() + opts.ttlMs),
    usedAt: null,
  } satisfies AuthLinkDoc);
  return { token };
}

async function lookupAuthLink(token: string): Promise<
  | (AuthLinkDoc & { source: 'links' | 'pending' | 'resets' })
  | null
> {
  const tokenHash = hashLinkToken(token);
  if (!tokenHash || !normalizeToken(token)) return null;

  const links = await linksCol();
  const modern = (await links.findOne({ tokenHash })) as AuthLinkDoc | null;
  if (modern?.email) return { ...modern, source: 'links' };

  const pending = await pendingCol();
  const p = (await pending.findOne({ tokenHash })) as PendingSignup | null;
  if (p?.email) {
    return {
      tokenHash,
      purpose: 'verify',
      email: p.email,
      createdAt: p.createdAt,
      expiresAt: p.expiresAt,
      usedAt: null,
      source: 'pending',
    };
  }

  const resets = await resetsCol();
  const r = await resets.findOne({ tokenHash });
  if (r?.email) {
    return {
      tokenHash,
      purpose: 'reset',
      email: String(r.email),
      createdAt: r.createdAt ? new Date(r.createdAt as Date) : new Date(),
      expiresAt: new Date(r.expiresAt as Date),
      usedAt: null,
      source: 'resets',
    };
  }
  return null;
}

export async function inspectAuthLink(token: string): Promise<AuthLinkPeek | null> {
  const raw = normalizeToken(token);
  if (!raw) return null;
  const row = await lookupAuthLink(raw);
  if (!row) return null;
  return {
    purpose: row.purpose,
    email: row.email,
    used: Boolean(row.usedAt),
    expired: new Date(row.expiresAt).getTime() < Date.now(),
  };
}

async function markLinkUsed(row: AuthLinkDoc & { source: 'links' | 'pending' | 'resets' }) {
  const now = new Date();
  if (row.source === 'links') {
    const col = await linksCol();
    await col.updateOne({ tokenHash: row.tokenHash }, { $set: { usedAt: now } });
    return;
  }
  if (row.source === 'pending') {
    const pending = await pendingCol();
    await pending.updateOne({ tokenHash: row.tokenHash }, { $unset: { tokenHash: '' } }).catch(() => {});
    return;
  }
  const resets = await resetsCol();
  await resets.deleteMany({ tokenHash: row.tokenHash }).catch(() => {});
}

let prismaCooldownUntil = 0;

function isPrismaConfigured(): boolean {
  if (Date.now() < prismaCooldownUntil) return false;
  const url = (process.env.DATABASE_URL || '').trim();
  if (!url) return false;
  if (url.includes('[PROJECT]') || url.includes('[PASSWORD]')) return false;
  return url.startsWith('postgres://') || url.startsWith('postgresql://');
}

async function prismaUserByEmail(email: string): Promise<{
  user: {
    id: string;
    email: string;
    name: string | null;
    passwordHash: string | null;
    emailVerified: Date | null;
    image: string | null;
    loopingBinaryId: string | null;
  } | null;
  timedOut: boolean;
}> {
  if (!isPrismaConfigured()) return { user: null, timedOut: false };
  try {
    const user = await timedQuery('prisma.user', () =>
      withTimeout(
        prisma.user.findUnique({
          where: { email },
          select: {
            id: true,
            email: true,
            name: true,
            passwordHash: true,
            emailVerified: true,
            image: true,
            loopingBinaryId: true,
          },
        }),
        PRISMA_MS,
        'prisma',
      ),
    );
    return { user, timedOut: false };
  } catch (err) {
    prismaCooldownUntil = Date.now() + 60_000;
    console.error('prisma user lookup failed:', err);
    // Mongo is the source of truth; Prisma being unreachable must never block sign-in.
    return { user: null, timedOut: false };
  }
}

async function syncPrismaUser(opts: {
  email: string;
  name: string;
  passwordHash: string;
  emailVerified?: Date | null;
  touchLogin?: boolean;
}): Promise<{ id: string } | null> {
  if (!isPrismaConfigured()) return null;
  const { firstName, lastName } = splitName(opts.name);
  const now = new Date();
  const verifiedAt = opts.emailVerified === undefined ? now : opts.emailVerified;
  try {
    const user = await withTimeout(
      prisma.user.upsert({
        where: { email: opts.email },
        create: {
          email: opts.email,
          name: opts.name,
          firstName,
          lastName,
          passwordHash: opts.passwordHash,
          emailVerified: verifiedAt,
          lastLoginAt: opts.touchLogin ? now : undefined,
          globalRole: 'USER',
        },
        update: {
          name: opts.name,
          firstName,
          lastName,
          passwordHash: opts.passwordHash,
          ...(verifiedAt ? { emailVerified: verifiedAt } : {}),
          ...(opts.touchLogin ? { lastLoginAt: now } : {}),
        },
        select: { id: true },
      }),
      PRISMA_MS,
      'prisma',
    );
    return user;
  } catch (err) {
    prismaCooldownUntil = Date.now() + 60_000;
    console.error('prisma user sync failed:', err);
    return null;
  }
}

export async function upsertLearnerLocal(opts: {
  id: string;
  email: string;
  name: string;
}): Promise<LearnerDoc> {
  const base: LearnerDoc = {
    lbId: opts.id,
    email: opts.email,
    name: opts.name,
    avatar: undefined,
    roles: ['student'],
    onboardingComplete: false,
    primaryIntent: null,
    joinPath: null,
    affiliations: [],
    activeContext: PERSONAL_CONTEXT,
    xp: 0,
    streakCount: 0,
    lastActiveDay: null,
    weeklyGoalMinutes: 150,
    createdAt: new Date(),
    lastLoginAt: new Date(),
  };
  try {
    const db = await getDb();
    const col = db.collection('learners');
    // Index/dedupe maintenance scans every learner; never make a sign-in wait for it.
    void col.createIndex({ lbId: 1 }, { unique: true }).catch(() => {});
    void ensureUniqueLearnerEmails().catch(() => {});
    const email = opts.email.trim().toLowerCase();
    const existing = await findLearnerByEmail(email);
    if (existing && existing.lbId === opts.id) {
      // Usual sign-in: the profile exists. Update it and reuse what we already read.
      const lastLoginAt = new Date();
      await col.updateOne({ lbId: opts.id }, { $set: { email, name: opts.name, lastLoginAt } });
      return { ...existing, email, name: opts.name, lastLoginAt } as LearnerDoc;
    }
    if (existing && existing.lbId !== opts.id) {
      await col.updateOne(
        { lbId: existing.lbId },
        {
          $set: {
            email,
            name: opts.name || existing.name,
            lastLoginAt: new Date(),
          },
        },
      );
      return (await getLearner(existing.lbId)) ?? existing;
    }
    try {
      await col.updateOne(
        { lbId: opts.id },
        {
          $set: {
            email,
            name: opts.name,
            lastLoginAt: new Date(),
          },
          $setOnInsert: {
            lbId: opts.id,
            roles: ['student'],
            onboardingComplete: false,
            primaryIntent: null,
            joinPath: null,
            affiliations: [],
            activeContext: PERSONAL_CONTEXT,
            xp: 0,
            streakCount: 0,
            lastActiveDay: null,
            weeklyGoalMinutes: 150,
            createdAt: new Date(),
          },
        },
        { upsert: true },
      );
    } catch (err) {
      const code = err && typeof err === 'object' && 'code' in err ? Number((err as { code?: number }).code) : 0;
      if (code === 11000) {
        const raced = await findLearnerByEmail(email);
        if (raced) {
          await col.updateOne(
            { lbId: raced.lbId },
            { $set: { email, name: opts.name || raced.name, lastLoginAt: new Date() } },
          );
          return (await getLearner(raced.lbId)) ?? raced;
        }
      }
      throw err;
    }
    const doc = await col.findOne(
      { lbId: opts.id },
      { projection: { _id: 0, passwordHash: 0 } },
    );
    return (doc as unknown as LearnerDoc) ?? base;
  } catch (err) {
    console.error('upsertLearnerLocal failed:', err);
    return base;
  }
}

async function loadAccount(rawEmail: string): Promise<{
  account: CredentialAccount | null;
  timedOut: boolean;
}> {
  const email = normalizeEmail(rawEmail);
  const creds = await credentialsCol();
  const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const db = await getDb();
  // All three places a password can live are read in one wave (each query is a long round trip).
  // The case-insensitive match runs in SQL; prefer the exact lowercase row.
  const [credRows, learnerWithHash, prismaLookup] = await Promise.all([
    (email.includes('@')
      ? creds.find({ email: { $regex: `^${escaped}$`, $options: 'i' } }).toArray()
      : creds.find({ email }).toArray()) as Promise<unknown> as Promise<CredentialAccount[]>,
    db
      .collection('learners')
      .findOne({
        email: { $regex: `^${escaped}$`, $options: 'i' },
        passwordHash: { $type: 'string', $ne: '' },
      })
      .catch(() => null),
    prismaUserByEmail(email),
  ]);
  const existing = credRows.find((r) => r.email === email) ?? credRows[0] ?? null;
  if (existing?.passwordHash) return { account: existing, timedOut: false };
  if (learnerWithHash?.passwordHash) {
    const now = new Date();
    const account: CredentialAccount = {
      email,
      passwordHash: String(learnerWithHash.passwordHash),
      userId: String(learnerWithHash.lbId || newLocalUserId()),
      name: String(learnerWithHash.name || email.split('@')[0]),
      emailVerified: learnerWithHash.emailVerified ? new Date(learnerWithHash.emailVerified) : null,
      createdAt: now,
      updatedAt: now,
    };
    return { account, timedOut: false };
  }

  if (prismaLookup.user?.passwordHash) {
    const now = new Date();
    const account: CredentialAccount = {
      email,
      passwordHash: prismaLookup.user.passwordHash,
      userId: prismaLookup.user.id,
      name: prismaLookup.user.name || email.split('@')[0],
      emailVerified: prismaLookup.user.emailVerified,
      createdAt: now,
      updatedAt: now,
    };
    await creds
      .updateOne(
        { email },
        {
          $set: {
            email,
            passwordHash: account.passwordHash,
            userId: account.userId,
            name: account.name,
            emailVerified: account.emailVerified,
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true },
      )
      .catch((err) => console.error('backfill auth_credentials failed:', err));
    return { account, timedOut: false };
  }

  return { account: existing, timedOut: prismaLookup.timedOut };
}

type IdentityHit = {
  email: string;
  name: string;
  userId: string | null;
  hasPassword: boolean;
};

const OAUTH_SET_PASSWORD =
  'This email already has an InTelleX account from Looping Binary. Use Forgot password to set a password, then sign in.';

/** Learner, Prisma, or credentials row for this email — including OAuth-only accounts. */
async function findIdentity(
  email: string,
  preloadedAccount?: CredentialAccount | null,
): Promise<IdentityHit | null> {
  const normalized = normalizeEmail(email);
  if (!normalized.includes('@')) return null;
  // Independent lookups run together: each is a round trip to a distant database.
  const [, account, learner, prismaLookup] = await Promise.all([
    reconcileDuplicateLearnersForEmail(normalized).catch(() => null),
    preloadedAccount !== undefined
      ? Promise.resolve(preloadedAccount)
      : loadAccount(normalized).then((r) => r.account),
    findLearnerByEmail(normalized),
    prismaUserByEmail(normalized),
  ]);
  if (!account && !learner && !prismaLookup.user) return null;
  return {
    email: normalized,
    name:
      account?.name ||
      learner?.name ||
      prismaLookup.user?.name ||
      normalized.split('@')[0],
    userId:
      learner?.lbId ||
      prismaLookup.user?.loopingBinaryId ||
      account?.userId ||
      prismaLookup.user?.id ||
      null,
    hasPassword: Boolean(account?.passwordHash || prismaLookup.user?.passwordHash),
  };
}

async function persistAccount(account: CredentialAccount) {
  const creds = await credentialsCol();
  const now = new Date();
  await creds.updateOne(
    { email: account.email },
    {
      $set: {
        email: account.email,
        passwordHash: account.passwordHash,
        userId: account.userId,
        name: account.name,
        emailVerified: account.emailVerified,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: account.createdAt || now },
    },
    { upsert: true },
  );
}

async function activateVerifiedAccount(opts: {
  email: string;
  name: string;
  passwordHash: string;
  existingUserId?: string;
  /** False for instant signups: the account works, but the email is not proven yet. */
  verified?: boolean;
}): Promise<{ userId: string }> {
  const email = normalizeEmail(opts.email);
  const now = new Date();
  const verifiedAt = opts.verified === false ? null : now;
  const keptId = await reconcileDuplicateLearnersForEmail(email).catch(() => null);
  const { account: existingCred } = await loadAccount(email);
  const existingLearner = await findLearnerByEmail(email);
  const prismaLookup = await prismaUserByEmail(email);
  const userId =
    keptId ||
    existingLearner?.lbId ||
    prismaLookup.user?.loopingBinaryId ||
    existingCred?.userId ||
    opts.existingUserId ||
    prismaLookup.user?.id ||
    newLocalUserId();
  const prismaUser = await syncPrismaUser({
    email,
    name: opts.name,
    passwordHash: opts.passwordHash,
    emailVerified: verifiedAt,
    touchLogin: false,
  });
  const canonicalId = userId || prismaUser?.id || newLocalUserId();
  await persistAccount({
    email,
    passwordHash: opts.passwordHash,
    userId: canonicalId,
    name: opts.name,
    emailVerified: verifiedAt,
    createdAt: existingCred?.createdAt || now,
    updatedAt: now,
  });
  await upsertLearnerLocal({ id: canonicalId, email, name: opts.name });
  const pending = await pendingCol();
  await pending.deleteOne({ email }).catch(() => {});
  return { userId: canonicalId };
}

async function buildSessionForAccount(
  rawEmail: string,
  account: CredentialAccount,
): Promise<{
  ok: true;
  email: string;
  session: string;
  nextPath: string;
  user: Omit<SessionUser, 'iat'>;
  expiresInSec: number;
}> {
  const email = normalizeEmail(rawEmail);
  const now = new Date();
  const verifiedAt = account.emailVerified ?? null;
  // The database is far away (~0.5 s a query), so independent lookups run in one wave.
  const [keptId, prismaUser, knownLearner] = await Promise.all([
    reconcileDuplicateLearnersForEmail(email).catch(() => null),
    syncPrismaUser({
      email,
      name: account.name,
      passwordHash: account.passwordHash,
      emailVerified: verifiedAt,
      touchLogin: true,
    }),
    findLearnerByEmail(email),
  ]);
  const userId = keptId || account.userId || prismaUser?.id || newLocalUserId();
  const displayName = account.name || email.split('@')[0];
  let learner: LearnerDoc;
  if (knownLearner && knownLearner.lbId === userId) {
    // Usual sign-in: the profile is already right; record the login without making the learner wait.
    learner = { ...knownLearner, email, name: displayName, lastLoginAt: now } as LearnerDoc;
    void getDb()
      .then((db) =>
        db.collection('learners').updateOne({ lbId: userId }, { $set: { email, name: displayName, lastLoginAt: now } }),
      )
      .catch((err) => console.error('record login failed:', err));
  } else {
    learner = await upsertLearnerLocal({ id: userId, email, name: displayName });
  }
  const canonicalId = learner.lbId || userId;
  // Bookkeeping writes finish in the background; the session does not depend on them.
  void persistAccount({
    ...account,
    email,
    userId: canonicalId,
    emailVerified: verifiedAt,
    updatedAt: now,
  }).catch((err) => console.error('persist account failed:', err));
  void pendingCol()
    .then((pending) => pending.deleteOne({ email }))
    .catch(() => {});

  const sessionUser = {
    uid: canonicalId,
    name: learner.name || account.name || 'Learner',
    email,
    ev: Boolean(verifiedAt),
  };
  const session = createSession(sessionUser);
  const nextPath = isOnboardingComplete(learner) ? '/dashboard' : '/dashboard/onboarding';
  return {
    ok: true,
    email,
    session,
    nextPath,
    user: sessionUser,
    expiresInSec: Math.floor(LOGIN_OTP.ttlMs / 1000),
  };
}

async function sendVerificationForPending(opts: {
  pending: PendingSignup;
  origin: string;
}): Promise<{ ok: true } | AuthError> {
  const email = opts.pending.email;
  const issued = await issueAuthLink({
    email,
    purpose: 'verify',
    ttlMs: AUTH_LINK.verifyTtlMs,
  });
  if ('error' in issued) return issued;

  const pending = await pendingCol();
  const now = new Date();
  await pending.updateOne(
    { email },
    {
      $set: {
        tokenHash: hashLinkToken(issued.token),
        tokenSentAt: now,
        expiresAt: new Date(now.getTime() + AUTH_LINK.verifyTtlMs),
      },
    },
  );

  const verifyUrl = `${opts.origin.replace(/\/$/, '')}/verify-email?token=${issued.token}`;
  try {
    await sendLearnerVerifyEmail({ to: email, verifyUrl });
  } catch (err) {
    console.error('verify email failed:', err);
    const col = await linksCol();
    await col.deleteOne({ tokenHash: hashLinkToken(issued.token) }).catch(() => {});
    await pending
      .updateOne({ email }, { $unset: { tokenHash: '', tokenSentAt: '' } })
      .catch(() => {});
    return { error: smtpErrorMessage(err), status: 503 };
  }
  return { ok: true };
}

export async function startSignup(opts: {
  name: string;
  email: string;
  password: string;
  origin: string;
}): Promise<
  | {
      ok: true;
      email: string;
      session: string;
      nextPath: string;
      user: Omit<SessionUser, 'iat'>;
    }
  | { ok: true; otpRequired: true; email: string; expiresInSec: number }
  | AuthError
> {
  const email = normalizeEmail(opts.email);
  const name = opts.name.trim().slice(0, 120);
  const password = opts.password;

  if (name.length < 2) return { error: 'Enter your name.', status: 400 };
  if (!email.includes('@')) return { error: 'Enter a valid email.', status: 400 };
  if (password.length < 8) return { error: 'Password must be at least 8 characters.', status: 400 };

  // The pending row is read alongside the account lookup, so issuing the code needs no extra read.
  const [{ account }, pendingRow] = await Promise.all([
    loadAccount(email),
    pendingCol().then((col) => col.findOne({ email }) as Promise<PendingSignup | null>),
  ]);
  if (account?.passwordHash) {
    // If the learner entered the correct password for their existing account on
    // the signup screen, sign them right in instead of showing an error.
    if (await verifyPassword(password, account.passwordHash)) {
      return buildSessionForAccount(email, account);
    }
    return { error: 'An account with this email already exists. Sign in instead.', status: 409 };
  }
  const identity = await findIdentity(email, account);
  if (identity?.hasPassword) {
    return { error: 'An account with this email already exists. Sign in instead.', status: 409 };
  }
  if (identity) {
    // Claiming an existing account needs proof of the inbox (Forgot password link).
    return { error: OAUTH_SET_PASSWORD, status: 409, needsPassword: true };
  }

  // No account yet: keep the details as a pending signup and email a code.
  const passwordHash = await hashPassword(password);
  // Submitting the form again within a minute reuses the code already sent.
  return issueSignupOtp(email, true, { name, passwordHash, row: pendingRow });
}

async function issueSignupOtp(
  email: string,
  reuseRecent = false,
  /** From startSignup: the details to save and the pending row already read, so it is saved in one write. */
  fresh?: { name: string; passwordHash: string; row: PendingSignup | null },
): Promise<{ ok: true; otpRequired: true; email: string; expiresInSec: number } | AuthError> {
  const pending = await pendingCol();
  const details = fresh
    ? { email, name: fresh.name, passwordHash: fresh.passwordHash }
    : null;
  const row = fresh
    ? ({ ...(fresh.row || {}), ...details } as PendingSignup)
    : ((await pending.findOne({ email })) as PendingSignup | null);
  if (!row?.passwordHash) return { error: 'Start signup again.', status: 400 };
  const now = Date.now();
  // Throttled or reusing a recent code: still keep the newly entered name and password.
  const saveDetails = async () => {
    if (!details) return;
    await pending.updateOne(
      { email },
      {
        $set: { ...details, expiresAt: new Date(now + SIGNUP_OTP.pendingTtlMs) },
        $setOnInsert: { createdAt: new Date(now) },
      },
      { upsert: true },
    );
  };

  if (row.otpLockedUntil && new Date(row.otpLockedUntil).getTime() > now) {
    await saveDetails();
    const retryAfterSec = Math.max(1, Math.ceil((new Date(row.otpLockedUntil).getTime() - now) / 1000));
    return { error: `Too many incorrect codes. Wait ${retryAfterSec} seconds, then try again.`, status: 429, retryAfterSec };
  }
  if (row.otpSentAt && now - new Date(row.otpSentAt).getTime() < SIGNUP_OTP.resendMs) {
    await saveDetails();
    if (reuseRecent && row.otpHash && row.otpExpiresAt && new Date(row.otpExpiresAt).getTime() > now) {
      return { ok: true, otpRequired: true, email, expiresInSec: Math.ceil((new Date(row.otpExpiresAt).getTime() - now) / 1000) };
    }
    const retryAfterSec = Math.max(1, Math.ceil((SIGNUP_OTP.resendMs - (now - new Date(row.otpSentAt).getTime())) / 1000));
    return { error: `Please wait ${retryAfterSec} seconds before requesting another code.`, status: 429, retryAfterSec };
  }

  const code = generateOtpCode();
  const sentAt = new Date();
  // One write: the sign-up details (when new) and the code.
  await pending.updateOne(
    { email },
    {
      $set: {
        ...(details || {}),
        otpHash: await hashOtp(code),
        otpAttempts: 0,
        otpLockedUntil: null,
        otpSentAt: sentAt,
        otpExpiresAt: new Date(sentAt.getTime() + SIGNUP_OTP.ttlMs),
        expiresAt: new Date(sentAt.getTime() + SIGNUP_OTP.pendingTtlMs),
      },
      ...(details ? { $setOnInsert: { createdAt: sentAt } } : {}),
    },
    details ? { upsert: true } : {},
  );

  try {
    await sendLearnerSignupOtpEmail({ to: email, code });
  } catch (err) {
    if (!isSmtpConfigured() && process.env.NODE_ENV !== 'production') {
      console.info(`[dev] signup OTP for ${email}: ${code}`);
    } else {
      console.error('signup OTP email failed:', err);
      await pending.updateOne({ email }, { $unset: { otpHash: '', otpSentAt: '', otpExpiresAt: '' } }).catch(() => {});
      return { error: smtpErrorMessage(err), status: 503 };
    }
  }
  return { ok: true, otpRequired: true, email, expiresInSec: Math.floor(SIGNUP_OTP.ttlMs / 1000) };
}

export async function resendSignupOtp(opts: {
  email: string;
}): Promise<{ ok: true; otpRequired: true; email: string; expiresInSec: number } | AuthError> {
  const email = normalizeEmail(opts.email);
  if (!email.includes('@')) return { error: 'Enter a valid email.', status: 400 };
  const pending = await pendingCol();
  const row = (await pending.findOne({ email })) as PendingSignup | null;
  if (!row?.passwordHash || new Date(row.expiresAt).getTime() < Date.now()) {
    return { error: 'That signup expired. Go back and enter your details again.', status: 400 };
  }
  return issueSignupOtp(email);
}

/** Confirms the signup code, then creates the account and signs the learner in. */
export async function finishSignupWithOtp(opts: {
  email: string;
  code: string;
}): Promise<
  | { ok: true; email: string; session: string; nextPath: string; user: Omit<SessionUser, 'iat'> }
  | AuthError
> {
  const email = normalizeEmail(opts.email);
  const code = String(opts.code || '').replace(/\s+/g, '');
  if (!email.includes('@')) return { error: 'Enter your email.', status: 400 };
  if (!/^\d{6}$/.test(code)) return { error: 'Enter the 6-digit code from your email.', status: 400 };

  const pending = await pendingCol();
  const row = (await pending.findOne({ email })) as PendingSignup | null;
  if (!row?.passwordHash || !row.otpHash) {
    return { error: 'No code pending. Go back and enter your details again.', status: 400 };
  }
  const now = Date.now();
  if (row.otpLockedUntil && new Date(row.otpLockedUntil).getTime() > now) {
    const retryAfterSec = Math.max(1, Math.ceil((new Date(row.otpLockedUntil).getTime() - now) / 1000));
    return { error: `Too many incorrect codes. Wait ${retryAfterSec} seconds, then try again.`, status: 429, remainingAttempts: 0, retryAfterSec };
  }
  if (!row.otpExpiresAt || new Date(row.otpExpiresAt).getTime() < now) {
    return { error: 'That code expired. Tap Resend code to get a new one.', status: 400 };
  }
  let attempts = row.otpAttempts || 0;
  if (row.otpLockedUntil) attempts = 0; // lock has passed

  if (!(await verifyOtpCode(code, row.otpHash))) {
    attempts += 1;
    if (attempts >= SIGNUP_OTP.maxAttempts) {
      await pending.updateOne({ email }, { $set: { otpAttempts: attempts, otpLockedUntil: new Date(now + SIGNUP_OTP.lockMs) } });
      return {
        error: 'Too many incorrect codes. Wait 60 seconds, then try again.',
        status: 429,
        remainingAttempts: 0,
        retryAfterSec: Math.floor(SIGNUP_OTP.lockMs / 1000),
      };
    }
    await pending.updateOne({ email }, { $set: { otpAttempts: attempts, otpLockedUntil: null } });
    const left = SIGNUP_OTP.maxAttempts - attempts;
    return { error: `Incorrect code. ${left} ${left === 1 ? 'try' : 'tries'} left.`, status: 401, remainingAttempts: left };
  }

  // Someone may have finished another signup for this email meanwhile.
  const { account: existing } = await loadAccount(email);
  if (existing?.passwordHash) {
    await pending.deleteOne({ email }).catch(() => {});
    return { error: 'An account with this email already exists. Sign in instead.', status: 409 };
  }

  const activated = await activateVerifiedAccount({
    email,
    name: row.name,
    passwordHash: row.passwordHash,
    verified: true,
  });
  const created = new Date();
  return buildSessionForAccount(email, {
    email,
    passwordHash: row.passwordHash,
    userId: activated.userId,
    name: row.name,
    emailVerified: created,
    createdAt: created,
    updatedAt: created,
  });
}

export async function resendVerification(opts: {
  email: string;
  origin: string;
}): Promise<{ ok: true; email: string } | AuthError> {
  const email = normalizeEmail(opts.email);
  if (!email.includes('@')) return { error: 'Enter a valid email.', status: 400 };

  const { account } = await loadAccount(email);
  if (account?.emailVerified) {
    return { error: 'This email is already verified. Sign in instead.', status: 409 };
  }

  const pending = await pendingCol();
  let row = (await pending.findOne({ email })) as PendingSignup | null;
  if (!row?.passwordHash && account?.passwordHash) {
    const now = new Date();
    await pending.updateOne(
      { email },
      {
        $set: {
          email,
          name: account.name,
          passwordHash: account.passwordHash,
          createdAt: now,
          expiresAt: new Date(now.getTime() + AUTH_LINK.verifyTtlMs),
        },
      },
      { upsert: true },
    );
    row = (await pending.findOne({ email })) as PendingSignup | null;
  }
  if (!row?.passwordHash) {
    return { error: 'Start signup again — this email is not pending verification.', status: 400 };
  }

  const sent = await sendVerificationForPending({ pending: row, origin: opts.origin });
  if ('error' in sent) return sent;
  return { ok: true, email };
}

export async function verifyEmailToken(
  token: string,
): Promise<{ ok: true; email: string } | { redirect: string } | AuthError> {
  const raw = normalizeToken(token);
  if (!raw) return { error: 'Missing verification link.', status: 400 };

  const row = await lookupAuthLink(raw);
  if (!row) {
    return {
      error: 'This link is invalid or has already been used. If you already verified, sign in.',
      status: 400,
    };
  }

  if (row.purpose === 'reset') {
    return { redirect: `/reset-password?token=${raw}` };
  }

  if (row.usedAt) {
    return { ok: true, email: normalizeEmail(row.email) };
  }
  if (new Date(row.expiresAt).getTime() < Date.now()) {
    return { error: 'This verification link expired. Sign up again to get a new one.', status: 400 };
  }

  const email = normalizeEmail(row.email);
  const pending = await pendingCol();
  const p = (await pending.findOne({ email })) as PendingSignup | null;
  const { account } = await loadAccount(email);

  if (account?.emailVerified) {
    await markLinkUsed(row);
    await pending.deleteOne({ email }).catch(() => {});
    return { ok: true, email };
  }

  const passwordHash = p?.passwordHash || account?.passwordHash;
  const name = p?.name || account?.name || email.split('@')[0];
  if (!passwordHash) {
    return { error: 'Signup expired. Start again.', status: 400 };
  }

  await activateVerifiedAccount({
    email,
    name,
    passwordHash,
    existingUserId: account?.userId,
  });
  await markLinkUsed(row);
  return { ok: true, email };
}

export async function completeLogin(opts: {
  email: string;
  password: string;
}) {
  return beginLogin(opts);
}

export async function beginLogin(opts: {
  email: string;
  password: string;
}): Promise<
  | {
      ok: true;
      email: string;
      expiresInSec: number;
      session: string;
      nextPath: string;
      user: Omit<SessionUser, 'iat'>;
    }
  | AuthError
> {
  const identifier = String(opts.email || '').trim();
  if (!identifier) return { error: 'Enter your email or matricule.', status: 400 };
  if (!opts.password) return { error: 'Enter your password.', status: 400 };

  let email = identifier.includes('@') ? normalizeEmail(identifier) : '';
  if (!email) {
    const { findAccountByMatricule } = await import('@/lib/learn/studentAccess');
    const byMatricule = await findAccountByMatricule(identifier);
    if (!byMatricule) return { error: 'Invalid matricule or password.', status: 401 };
    email = normalizeEmail(byMatricule.email);
  }

  const loaded = await loadAccount(email);
  if (!loaded.account?.passwordHash) {
    const identity = await findIdentity(email, loaded.account);
    if (identity && !identity.hasPassword) {
      // Account exists without a password (e.g. old Looping Binary sign-in): set one via Forgot password.
      return { error: OAUTH_SET_PASSWORD, status: 403, needsPassword: true };
    }
    return { error: 'Invalid email or password.', status: 401 };
  }

  const account = loaded.account;
  const ok = await verifyPassword(opts.password, account.passwordHash);
  if (!ok) return { error: 'Invalid email or password.', status: 401 };

  return buildSessionForAccount(email, account);
}

async function issueLoginOtp(opts: {
  email: string;
  passwordAlreadyOk: boolean;
}): Promise<{ ok: true; email: string; expiresInSec: number } | AuthError> {
  const email = normalizeEmail(opts.email);
  const col = await loginOtpsCol();
  const existing = (await col.findOne({ email })) as LoginOtpDoc | null;
  const now = Date.now();

  if (existing?.lockedUntil && new Date(existing.lockedUntil).getTime() > now) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((new Date(existing.lockedUntil).getTime() - now) / 1000),
    );
    return {
      error: `Too many incorrect codes. Wait ${retryAfterSec} seconds, then try again.`,
      status: 429,
      remainingAttempts: 0,
      retryAfterSec,
    };
  }

  if (
    existing?.createdAt &&
    existing.expiresAt &&
    new Date(existing.expiresAt).getTime() > now &&
    (existing.attempts || 0) < LOGIN_OTP.maxAttempts &&
    now - new Date(existing.createdAt).getTime() < LOGIN_OTP.resendMs
  ) {
    if (opts.passwordAlreadyOk) {
      return {
        ok: true,
        email,
        expiresInSec: Math.max(
          1,
          Math.ceil((new Date(existing.expiresAt).getTime() - now) / 1000),
        ),
      };
    }
    return {
      error: 'Please wait a minute before requesting another code.',
      status: 429,
      retryAfterSec: Math.max(
        1,
        Math.ceil((LOGIN_OTP.resendMs - (now - new Date(existing.createdAt).getTime())) / 1000),
      ),
    };
  }

  const code = generateOtpCode();
  const codeHash = await hashOtp(code);
  const createdAt = new Date();
  await col.updateOne(
    { email },
    {
      $set: {
        email,
        codeHash,
        attempts: 0,
        lockedUntil: null,
        passwordOkAt: opts.passwordAlreadyOk
          ? createdAt
          : existing?.passwordOkAt || createdAt,
        createdAt,
        expiresAt: new Date(createdAt.getTime() + LOGIN_OTP.ttlMs),
      } satisfies LoginOtpDoc,
    },
    { upsert: true },
  );

  try {
    await sendLearnerLoginOtpEmail({ to: email, code });
  } catch (err) {
    if (!isSmtpConfigured() && process.env.NODE_ENV !== 'production') {
      console.info(`[dev] login OTP for ${email}: ${code}`);
    } else {
      console.error('login OTP email failed:', err);
      await col.deleteOne({ email }).catch(() => {});
      return { error: smtpErrorMessage(err), status: 503 };
    }
  }

  return {
    ok: true,
    email,
    expiresInSec: Math.floor(LOGIN_OTP.ttlMs / 1000),
  };
}

export async function resendLoginOtp(opts: {
  email: string;
}): Promise<{ ok: true; email: string; expiresInSec: number } | AuthError> {
  const email = normalizeEmail(opts.email);
  if (!email.includes('@')) return { error: 'Enter a valid email.', status: 400 };
  const col = await loginOtpsCol();
  const existing = (await col.findOne({ email })) as LoginOtpDoc | null;
  if (!existing?.passwordOkAt) {
    return { error: 'Sign in with your password first to get a code.', status: 400 };
  }
  if (Date.now() - new Date(existing.passwordOkAt).getTime() > LOGIN_OTP.passwordWindowMs) {
    await col.deleteOne({ email }).catch(() => {});
    return { error: 'That sign-in expired. Enter your password again.', status: 400 };
  }
  return issueLoginOtp({ email, passwordAlreadyOk: false });
}

export async function finishLoginWithOtp(opts: {
  email: string;
  code: string;
}): Promise<
  | { ok: true; session: string; nextPath: string; user: Omit<SessionUser, 'iat'> }
  | AuthError
> {
  const email = normalizeEmail(opts.email);
  const code = String(opts.code || '').replace(/\s+/g, '');
  if (!email.includes('@')) return { error: 'Enter your email.', status: 400 };
  if (!/^\d{6}$/.test(code)) return { error: 'Enter the 6-digit code from your email.', status: 400 };

  const col = await loginOtpsCol();
  const doc = (await col.findOne({ email })) as LoginOtpDoc | null;
  if (!doc?.codeHash) {
    return { error: 'No code pending — sign in with your password first.', status: 400 };
  }

  const now = Date.now();
  if (new Date(doc.expiresAt).getTime() < now) {
    await col.deleteOne({ email });
    return { error: 'That code expired. Sign in again to get a new one.', status: 400 };
  }

  if (doc.lockedUntil && new Date(doc.lockedUntil).getTime() > now) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((new Date(doc.lockedUntil).getTime() - now) / 1000),
    );
    return {
      error: `Too many incorrect codes. Wait ${retryAfterSec} seconds, then try again.`,
      status: 429,
      remainingAttempts: 0,
      retryAfterSec,
    };
  }

  if (doc.lockedUntil && new Date(doc.lockedUntil).getTime() <= now) {
    await col.updateOne({ email }, { $set: { attempts: 0, lockedUntil: null } });
    doc.attempts = 0;
    doc.lockedUntil = null;
  }

  const valid = await verifyOtpCode(code, doc.codeHash);
  if (!valid) {
    const attempts = (doc.attempts || 0) + 1;
    if (attempts >= LOGIN_OTP.maxAttempts) {
      const lockedUntil = new Date(now + LOGIN_OTP.lockMs);
      await col.updateOne({ email }, { $set: { attempts, lockedUntil } });
      return {
        error: 'Too many incorrect codes. Wait 60 seconds, then try again.',
        status: 429,
        remainingAttempts: 0,
        retryAfterSec: Math.floor(LOGIN_OTP.lockMs / 1000),
      };
    }
    await col.updateOne({ email }, { $set: { attempts } });
    return {
      error: `Incorrect code. ${LOGIN_OTP.maxAttempts - attempts} ${LOGIN_OTP.maxAttempts - attempts === 1 ? 'try' : 'tries'} left.`,
      status: 401,
      remainingAttempts: LOGIN_OTP.maxAttempts - attempts,
    };
  }

  await col.deleteOne({ email });

  const keptId = await reconcileDuplicateLearnersForEmail(email).catch(() => null);
  const loaded = await loadAccount(email);
  if (!loaded.account?.passwordHash || !loaded.account.emailVerified) {
    return { error: 'Could not finish sign-in. Try again.', status: 400 };
  }
  const account = loaded.account;

  const prismaUser = await syncPrismaUser({
    email,
    name: account.name,
    passwordHash: account.passwordHash,
    emailVerified: account.emailVerified,
    touchLogin: true,
  });
  const userId = keptId || account.userId || prismaUser?.id || newLocalUserId();

  const learner = await upsertLearnerLocal({
    id: userId,
    email,
    name: account.name || email.split('@')[0],
  });
  const canonicalId = learner.lbId || userId;
  if (canonicalId !== account.userId) {
    await persistAccount({ ...account, userId: canonicalId, updatedAt: new Date() }).catch(() => {});
  }

  const sessionUser = {
    uid: canonicalId,
    name: learner.name || account.name || 'Learner',
    email,
    // An emailed code was just entered, so the inbox is proven.
    ev: true,
  };
  const session = createSession(sessionUser);
  const nextPath = isOnboardingComplete(learner) ? '/dashboard' : '/dashboard/onboarding';
  return { ok: true, session, nextPath, user: sessionUser };
}

export async function changePassword(opts: {
  email: string;
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: true } | AuthError> {
  const email = normalizeEmail(opts.email);
  if (!opts.currentPassword) return { error: 'Enter your current password.', status: 400 };
  if (!opts.newPassword || opts.newPassword.length < 8) {
    return { error: 'New password must be at least 8 characters.', status: 400 };
  }
  if (opts.currentPassword === opts.newPassword) {
    return { error: 'Choose a different password from the current one.', status: 400 };
  }

  const loaded = await loadAccount(email);
  if (!loaded.account?.passwordHash) {
    return { error: 'Could not update password. Sign in again and retry.', status: 400 };
  }
  const ok = await verifyPassword(opts.currentPassword, loaded.account.passwordHash);
  if (!ok) return { error: 'Current password is incorrect.', status: 401 };

  const passwordHash = await hashPassword(opts.newPassword);
  const account = loaded.account;
  await persistAccount({
    ...account,
    passwordHash,
    updatedAt: new Date(),
  });
  await syncPrismaUser({
    email,
    name: account.name,
    passwordHash,
    emailVerified: account.emailVerified,
    touchLogin: false,
  });
  return { ok: true };
}

export async function requestPasswordReset(opts: {
  email: string;
  origin: string;
}): Promise<{ ok: true } | AuthError> {
  const email = normalizeEmail(opts.email);
  if (!email.includes('@')) return { error: 'Enter a valid email.', status: 400 };
  if (!opts.origin) return { error: 'Could not build a reset link.', status: 500 };

  const { account } = await loadAccount(email);
  const pending = await pendingCol();
  const p = (await pending.findOne({ email })) as PendingSignup | null;
  const identity = await findIdentity(email);
  const canReset = Boolean(account?.passwordHash || p?.passwordHash || identity);
  if (!canReset) return { ok: true };

  const issued = await issueAuthLink({
    email,
    purpose: 'reset',
    ttlMs: AUTH_LINK.resetTtlMs,
  });
  if ('error' in issued) return issued;

  const resetUrl = `${opts.origin.replace(/\/$/, '')}/reset-password?token=${issued.token}`;
  try {
    await sendLearnerPasswordResetEmail({ to: email, resetUrl });
  } catch (err) {
    if (!isSmtpConfigured() && process.env.NODE_ENV !== 'production') {
      console.info(`[dev] password reset link for ${email}: ${resetUrl}`);
    } else {
      console.error('password reset email failed:', err);
      const col = await linksCol();
      await col.deleteOne({ tokenHash: hashLinkToken(issued.token) }).catch(() => {});
      return { error: smtpErrorMessage(err), status: 503 };
    }
  }
  return { ok: true };
}

export async function resetPassword(opts: {
  token: string;
  password: string;
}): Promise<{ ok: true } | AuthError> {
  const raw = normalizeToken(opts.token);
  if (!raw) return { error: 'Missing reset link.', status: 400 };
  if (opts.password.length < 8) {
    return { error: 'Password must be at least 8 characters.', status: 400 };
  }

  const row = await lookupAuthLink(raw);
  if (!row || row.purpose !== 'reset') {
    return { error: 'This reset link is invalid or has already been used.', status: 400 };
  }
  if (row.usedAt) {
    return { error: 'This reset link has already been used. Sign in, or request a new one.', status: 400 };
  }
  if (new Date(row.expiresAt).getTime() < Date.now()) {
    return { error: 'This reset link expired. Request a new one.', status: 400 };
  }

  const email = normalizeEmail(row.email);
  const loaded = await loadAccount(email);
  const pending = await pendingCol();
  const p = (await pending.findOne({ email })) as PendingSignup | null;
  const identity = await findIdentity(email);
  if (!loaded.account?.passwordHash && !p?.passwordHash && !identity) {
    return { error: 'No account found for this reset link.', status: 400 };
  }

  const passwordHash = await hashPassword(opts.password);
  const name =
    loaded.account?.name || p?.name || identity?.name || email.split('@')[0];
  await activateVerifiedAccount({
    email,
    name,
    passwordHash,
    existingUserId: identity?.userId || loaded.account?.userId,
  });
  await markLinkUsed(row);
  const resets = await resetsCol();
  await resets.deleteMany({ email }).catch(() => {});
  return { ok: true };
}
