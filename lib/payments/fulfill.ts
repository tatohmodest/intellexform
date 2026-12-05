import crypto from 'crypto';
import type { Order } from '@/lib/types';
import { getOrderByTransaction, updateOrderStatus } from '@/lib/repo';
import { createBooking, getLearner } from '@/lib/learn/repo';
import {
  enrollStudentInCourse,
  getTeacherCourse,
  isEnrolledInCourse,
} from '@/lib/learn/ecosystem';

/**
 * After PayUnit marks an order paid, grant access:
 * - teacher_course → enrol the student (commission already on the order)
 * - session_booking → create the mentorship booking
 * - catalogue → no auto-enrol (legacy WhatsApp handoff)
 */
export async function fulfillPaidOrder(transactionId: string): Promise<Order | null> {
  const order = await getOrderByTransaction(transactionId);
  if (!order || order.status !== 'paid') return order;

  if (order.fulfilled) return order;

  const kind = order.kind || 'catalogue';

  try {
    if ((kind === 'catalogue' || !order.kind) && order.userId && order.courseSlug) {
      const { recordContentPurchase } = await import('@/lib/contentAccess');
      await recordContentPurchase({
        userId: order.userId,
        kind: 'course',
        slug: String(order.courseSlug),
        scope: 'full',
        priceXAF: order.amountXAF,
      });
      await recordContentPurchase({
        userId: order.userId,
        kind: 'tutorial',
        slug: String(order.courseSlug),
        scope: 'full',
        priceXAF: order.amountXAF,
      });
      const { getDb } = await import('@/lib/repo');
      const db = await getDb();
      await db.collection('enrollments').updateOne(
        { userId: order.userId, courseSlug: String(order.courseSlug) },
        {
          $set: {
            userId: order.userId,
            courseSlug: String(order.courseSlug),
            courseName: order.courseName,
            enrolledAt: new Date(),
            source: 'purchase',
          },
        },
        { upsert: true },
      );
    }

    if (kind === 'teacher_course' && order.userId && order.productId) {
      const course = await getTeacherCourse(order.productId);
      if (course && !(await isEnrolledInCourse(course.id, order.userId))) {
        const learner = await getLearner(order.userId);
        await enrollStudentInCourse({
          course,
          studentId: order.userId,
          studentName: learner?.name || order.fullName || 'Student',
          studentEmail: learner?.email || order.email || null,
          source: 'purchase',
          priceXAF: order.amountXAF,
          platformXAF: order.platformXAF ?? order.amountXAF,
          instructorXAF: order.instructorXAF ?? 0,
          commissionRate: order.commissionRate ?? 1,
          isTrial: Boolean(order.isTrial),
        });

        const instructorId = course.instructorId || course.authorId;
        try {
          const { createNotification } = await import('@/lib/learn/notifications');
          await createNotification({
            userId: instructorId,
            title: `New paid enrolment · “${course.title}”`,
            body: `${learner?.name || order.fullName || 'A student'} paid ${order.amountXAF.toLocaleString()} XAF.${
              order.isTrial
                ? ' Trial with a new student - InTelleX keeps 100%.'
                : order.instructorXAF
                  ? ` You earn ${order.instructorXAF.toLocaleString()} XAF.`
                  : ''
            }`,
            href: '/dashboard/mentor/income',
            kind: 'system',
            data: { courseId: course.id, transactionId },
          });
        } catch (err) {
          console.error('fulfill teacher_course notify failed:', err);
        }
      }
    }

    if (kind === 'session_booking' && order.userId && order.productId && order.booking) {
      const scheduledAt = new Date(order.booking.scheduledAt);
      if (!Number.isNaN(scheduledAt.getTime())) {
        const channel = `mx-${order.productId}-${crypto.randomBytes(4).toString('hex')}`;
        await createBooking({
          userId: order.userId,
          mentorId: order.productId,
          mentorName: order.courseName.replace(/^Session with\s+/i, '') || 'Instructor',
          topic: order.booking.topic,
          scheduledAt,
          durationMinutes: order.booking.durationMinutes,
          channel,
          priceXAF: order.amountXAF,
          paid: true,
          platformXAF: order.platformXAF ?? order.amountXAF,
          instructorXAF: order.instructorXAF ?? 0,
          commissionRate: order.commissionRate ?? 1,
          isTrial: Boolean(order.isTrial),
          transactionId,
        });

        try {
          const { createNotification } = await import('@/lib/learn/notifications');
          await createNotification({
            userId: order.productId,
            title: 'New paid session booked',
            body: `${order.fullName} booked ${scheduledAt.toLocaleString('en-GB')}.${
              order.isTrial
                ? ' First lesson with this student - InTelleX keeps the trial fee.'
                : order.instructorXAF
                  ? ` You earn ${order.instructorXAF.toLocaleString()} XAF.`
                  : ''
            }`,
            href: '/dashboard/mentor',
            kind: 'system',
            data: { transactionId },
          });
        } catch (err) {
          console.error('fulfill session_booking notify failed:', err);
        }
      }
    }

    if (kind === 'cert_subscription' && order.userId) {
      const { activateCertSubscription } = await import('@/lib/learn/certSubscription');
      const plan = order.certPlan === 'yearly' ? 'yearly' : 'monthly';
      await activateCertSubscription({
        userId: order.userId,
        plan,
        priceXAF: order.amountXAF,
        transactionId,
      });
    }

    if (kind === 'student_registration' && order.userId) {
      await admitStudent(order, transactionId);
    }

    if (kind === 'programme_tuition' && order.userId) {
      const { isOfficialStudent } = await import('@/lib/learn/studentAccess');
      if ((order.registrationXAF ?? 0) > 0 || !(await isOfficialStudent(order.userId))) {
        await admitStudent(order, transactionId, { silent: true });
      }
      await recordOnlineTuition(order, transactionId);
    }
  } catch (err) {
    console.error('fulfillPaidOrder failed:', err);
    // Leave fulfilled=false so notify/verify can retry.
    return order;
  }

  const { getDb } = await import('@/lib/repo');
  const db = await getDb();
  await db.collection('orders').updateOne(
    { transactionId },
    { $set: { fulfilled: true } },
  );

  return { ...order, fulfilled: true };
}

/** Mark paid (if needed) then fulfill access. */
export async function markPaidAndFulfill(
  transactionId: string,
  status: 'paid' | 'failed',
): Promise<Order | null> {
  const order = await getOrderByTransaction(transactionId);
  if (!order) return null;
  if (order.status === 'pending') {
    await updateOrderStatus(transactionId, status);
  }
  if (status === 'paid') {
    return fulfillPaidOrder(transactionId);
  }
  return getOrderByTransaction(transactionId);
}

/** Make the payer a student of the programme: student ID, cohort, and a welcome notification. */
async function admitStudent(order: Order, transactionId: string, opts: { silent?: boolean } = {}) {
  if (!order.userId) return;
  const { getProgramById } = await import('@/lib/programs');
  const { activateStudentMembership } = await import('@/lib/learn/studentAccess');
  const { NEXT_COHORT } = await import('@/lib/programmeCovers');
  const programme = getProgramById(String(order.programmeId || order.productId || ''));
  const membership = await activateStudentMembership({
    userId: order.userId,
    program: programme?.title || order.courseName.replace(/^Registration · /, ''),
    name: order.fullName,
    email: order.email || null,
    status: 'active',
  });
  const { getDb } = await import('@/lib/repo');
  const db = await getDb();
  await db.collection('student_records').updateOne(
    { userId: order.userId },
    { $set: { cohort: NEXT_COHORT.label, programmeId: programme?.id || '', registrationTx: transactionId } },
  );
  if (opts.silent) return;
  try {
    const { createNotification } = await import('@/lib/learn/notifications');
    await createNotification({
      userId: order.userId,
      title: 'Your seat is booked. Welcome to InTelleX!',
      body: `You are now a student${membership.matricule ? ` (${membership.matricule})` : ''} in ${
        programme?.title || 'your programme'
      }. Classes start ${NEXT_COHORT.label}. Your receipt is ready.`,
      href: `/dashboard/receipts/${transactionId}`,
      kind: 'system',
      data: { transactionId },
    });
  } catch (err) {
    console.error('fulfill admitStudent notify failed:', err);
  }
}

/**
 * Put an online tuition payment into School fees: one tuition charge per programme (the whole plan),
 * and a payment against it with the receipt. Safe to run twice for the same transaction.
 */
async function recordOnlineTuition(order: Order, transactionId: string) {
  if (!order.userId) return;
  const tuitionXAF = Math.max(0, order.tuitionXAF ?? order.amountXAF - (order.registrationXAF ?? 0));
  if (tuitionXAF <= 0) return;
  const { getDb } = await import('@/lib/repo');
  const { getProgramById } = await import('@/lib/programs');
  const { NEXT_COHORT } = await import('@/lib/programmeCovers');
  const db = await getDb();
  const payments = db.collection('fee_payments');
  if (await payments.findOne({ reference: transactionId })) return;

  const programmeId = String(order.programmeId || order.productId || '');
  const programme = getProgramById(programmeId);
  const title = `Tuition · ${programme?.title || order.courseName}`;
  const now = new Date();
  const charges = db.collection('fee_charges');
  let charge = await charges.findOne({ studentUserId: order.userId, programmeId, feeKind: 'tuition' });
  if (!charge) {
    const planTotal = Math.max(order.planTotalXAF ?? 0, tuitionXAF);
    const ins = await charges.insertOne({
      studentUserId: order.userId,
      structureId: null,
      title,
      amountXAF: planTotal,
      paidXAF: 0,
      status: 'open',
      programmeId,
      feeKind: 'tuition',
      courseId: null,
      createdBy: 'online-payment',
      createdAt: now,
    });
    charge = await charges.findOne({ _id: ins.insertedId });
  }
  if (!charge) return;

  const paidXAF = Number(charge.paidXAF || 0) + tuitionXAF;
  // Paying more than the plan (e.g. monthly first, then the rest) raises the total rather than losing money.
  const amountXAF = Math.max(Number(charge.amountXAF || 0), paidXAF);
  const status = paidXAF >= amountXAF ? 'paid' : 'partial';
  await charges.updateOne({ _id: charge._id }, { $set: { paidXAF, amountXAF, status, updatedAt: now } });

  const { receiptNumber } = await import('@/lib/receipts');
  await payments.insertOne({
    studentUserId: order.userId,
    chargeId: String(charge._id),
    amountXAF: tuitionXAF,
    method: order.operator === 'ORANGE' ? 'Orange Money' : 'MTN MoMo',
    receiptCode: receiptNumber(transactionId, now),
    reference: transactionId,
    note: order.courseName,
    recordedBy: 'online-payment',
    recordedByName: 'Online payment',
    paidAt: now,
    createdAt: now,
  });

  try {
    const { createNotification } = await import('@/lib/learn/notifications');
    const left = Math.max(0, amountXAF - paidXAF);
    await createNotification({
      userId: order.userId,
      title: 'Payment received. You are in!',
      body: `${order.amountXAF.toLocaleString()} XAF paid for ${programme?.title || 'your programme'} (${
        order.tuitionPlan === 'full' ? 'full programme' : `${order.tuitionPlan} month${order.tuitionPlan === 1 ? '' : 's'}`
      }). Classes start ${NEXT_COHORT.label}.${left ? ` ${left.toLocaleString()} XAF left on your plan.` : ''} Your receipt is ready.`,
      href: `/dashboard/receipts/${transactionId}`,
      kind: 'system',
      data: { transactionId },
    });
  } catch (err) {
    console.error('fulfill tuition notify failed:', err);
  }
}
