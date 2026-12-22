import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';
import { resetRound } from '@/lib/store';

export async function POST() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json(
      { error: 'Tidak memiliki akses.' },
      { status: 401 },
    );
  }

  const state = await resetRound();
  return NextResponse.json(state, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
