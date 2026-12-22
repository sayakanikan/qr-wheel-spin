import { NextResponse } from 'next/server';
import { submitGuestData } from '@/lib/store';

export async function POST(req: Request) {
  let token = '';
  let visitorId = '';
  let name = '';
  let company = '';
  let phone = '';
  try {
    const body = (await req.json()) as {
      token?: unknown;
      visitorId?: unknown;
      name?: unknown;
      company?: unknown;
      phone?: unknown;
    };
    if (typeof body.token === 'string') token = body.token;
    if (typeof body.visitorId === 'string') visitorId = body.visitorId;
    if (typeof body.name === 'string') name = body.name;
    if (typeof body.company === 'string') company = body.company;
    if (typeof body.phone === 'string') phone = body.phone;
  } catch {
    return NextResponse.json(
      { error: 'Data permintaan tidak valid.' },
      { status: 400 },
    );
  }

  const result = await submitGuestData(token, visitorId, name, company, phone);
  return NextResponse.json(result, {
    status: result.ok ? 200 : 400,
    headers: { 'Cache-Control': 'no-store' },
  });
}
