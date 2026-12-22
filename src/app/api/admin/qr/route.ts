import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';
import { startQrSession, stopQrSession } from '@/lib/store';

export async function POST(req: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json(
      { error: 'Tidak memiliki akses.' },
      { status: 401 },
    );
  }

  let durationMinutes: number | null = null;
  try {
    const body = (await req.json()) as { durationMinutes?: unknown };
    if (
      typeof body.durationMinutes === 'number' &&
      Number.isFinite(body.durationMinutes) &&
      body.durationMinutes > 0
    ) {
      durationMinutes = Math.min(body.durationMinutes, 24 * 60);
    }
  } catch {
    // Empty body defaults to unlimited session
  }

  const state = await startQrSession(durationMinutes);
  return NextResponse.json(state, {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function DELETE() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json(
      { error: 'Tidak memiliki akses.' },
      { status: 401 },
    );
  }

  const state = await stopQrSession();
  return NextResponse.json(state, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
