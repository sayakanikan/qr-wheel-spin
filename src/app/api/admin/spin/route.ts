import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';
import { triggerSpin } from '@/lib/store';

export async function POST() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json(
      { error: 'Tidak memiliki akses.' },
      { status: 401 },
    );
  }

  const result = await triggerSpin();
  if (!result.ok || !result.state) {
    return NextResponse.json(
      { error: result.error || 'Gagal memutar roda.' },
      { status: result.status || 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(result.state, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
