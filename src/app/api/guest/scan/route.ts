import { NextResponse } from 'next/server';
import { recordScan } from '@/lib/store';

export async function POST(req: Request) {
  let token = '';
  let visitorId = '';
  try {
    const body = (await req.json()) as { token?: unknown; visitorId?: unknown };
    if (typeof body.token === 'string') token = body.token;
    if (typeof body.visitorId === 'string') visitorId = body.visitorId;
  } catch {
    return NextResponse.json(
      { error: 'Data permintaan tidak valid.' },
      { status: 400 },
    );
  }

  const result = await recordScan(token, visitorId);
  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
