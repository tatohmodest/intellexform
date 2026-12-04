import { NextResponse } from 'next/server';
import { getVapidKeys } from '@/lib/push/webPush';
import { fcmReady } from '@/lib/push/fcm';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const keys = await getVapidKeys();
    // appPush: whether the server can send Firebase alerts to the Android app (a yes/no, nothing secret).
    return NextResponse.json({ publicKey: keys.publicKey, appPush: fcmReady() });
  } catch (err) {
    console.error('[push] public-key', err);
    return NextResponse.json({ error: 'push unavailable' }, { status: 503 });
  }
}
