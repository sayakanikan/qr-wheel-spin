import { NextResponse } from 'next/server';
import {
  clearAdminCookie,
  isAdminAuthenticated,
  setAdminCookie,
  verifyPin,
} from '@/lib/auth';

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  return NextResponse.json(
    { authenticated },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function POST(req: Request) {
  let pin = '';
  try {
    const body = (await req.json()) as { pin?: unknown };
    if (typeof body.pin === 'string') pin = body.pin;
  } catch {
    return NextResponse.json(
      { error: 'Permintaan tidak valid.' },
      { status: 400 },
    );
  }

  if (!verifyPin(pin)) {
    return NextResponse.json({ error: 'PIN salah.' }, { status: 401 });
  }

  const proto = req.headers.get('x-forwarded-proto');
  const isHttps = proto === 'https' || req.url.startsWith('https://');
  await setAdminCookie(isHttps);
  return NextResponse.json(
    { authenticated: true },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function DELETE() {
  await clearAdminCookie();
  return NextResponse.json(
    { authenticated: false },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
