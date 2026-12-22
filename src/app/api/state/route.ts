import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';
import { getPublicState } from '@/lib/store';

export async function GET() {
  const isAdmin = await isAdminAuthenticated();
  const state = await getPublicState(isAdmin);
  return NextResponse.json(state, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
