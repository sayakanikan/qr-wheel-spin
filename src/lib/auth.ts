import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

const COOKIE_NAME = 'qrspin_admin';
const SESSION_PAYLOAD = 'rekallindo-admin';

function getPin(): string {
  return process.env.ADMIN_PIN || '1234';
}

function signToken(payload: string): string {
  const secret = process.env.ADMIN_SESSION_SECRET || `${getPin()}:qrspin-secret`;
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyPin(input: string): boolean {
  const expected = Buffer.from(getPin(), 'utf8');
  const actual = Buffer.from(input.trim(), 'utf8');
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

export async function setAdminCookie(isHttps = false): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE_NAME, signToken(SESSION_PAYLOAD), {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 60 * 60 * 12,
  });
}

export async function clearAdminCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (!token) return false;

  const expected = signToken(SESSION_PAYLOAD);
  const a = Buffer.from(token, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
