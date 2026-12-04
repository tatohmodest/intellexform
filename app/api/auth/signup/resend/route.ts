import { NextRequest, NextResponse } from 'next/server';
import { resendSignupOtp } from '@/lib/auth/credentials';

export const dynamic = 'force-dynamic';

/**
 * POST /api/auth/signup/resend
 * Body: { email }
 * Resends the signup verification code.
 */
export async function POST(req: NextRequest) {
  let body: { email?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  try {
    const result = await resendSignupOtp({
      email: String(body.email || ''),
    });

    if ('error' in result) {
      return NextResponse.json(
        {
          error: result.error,
          remainingAttempts: result.remainingAttempts,
          retryAfterSec: result.retryAfterSec,
        },
        { status: result.status },
      );
    }

    return NextResponse.json({
      ok: true,
      email: result.email,
      expiresInSec: result.expiresInSec,
    });
  } catch (err) {
    console.error('signup resend failed:', err);
    return NextResponse.json(
      { error: 'Could not resend the code. Please try again.' },
      { status: 500 },
    );
  }
}
