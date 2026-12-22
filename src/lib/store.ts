import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface WheelParticipant {
  id: string;
  name: string;
  company: string;
}

export interface Winner {
  id: string;
  name: string;
  company: string;
  phone?: string;
  selectedOrder: number;
  selectedAt: number;
}

export interface AdminParticipant {
  id: string;
  name: string;
  company: string;
  phone: string;
  joinedAt: number;
  status: 'active' | 'selected';
  selectedOrder: number | null;
  selectedAt: number | null;
}

export interface ActiveSpin {
  id: string;
  winnerId: string;
  winnerName: string;
  winnerCompany: string;
  participantsSnapshot: WheelParticipant[];
  winnerIndex: number;
  startedAt: number;
  durationMs: number;
}

export interface PublicState {
  serverNow: number;
  session: {
    active: boolean;
    mode: 'unlimited' | 'timed';
    startedAt: number | null;
    expiresAt: number | null;
    token?: string | null;
  };
  stats: {
    scannedCount: number;
    submittedCount: number;
    remainingCount: number;
  };
  participants: WheelParticipant[];
  winners: Winner[];
  activeSpin: ActiveSpin | null;
  lastSpin: {
    id: string;
    winnerId: string;
    winnerName: string;
    winnerCompany: string;
    finishedAt: number;
  } | null;
  allParticipants?: AdminParticipant[];
}

const SPIN_DURATION_MS = 5500;

const globalForDb = globalThis as typeof globalThis & {
  __qrSpinDb?: DatabaseSync;
};

function getDb(): DatabaseSync {
  if (globalForDb.__qrSpinDb) return globalForDb.__qrSpinDb;

  const dbPath =
    process.env.SQLITE_PATH || path.join(process.cwd(), 'data', 'qr-spin.db');
  mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      active INTEGER NOT NULL DEFAULT 0,
      token TEXT,
      mode TEXT NOT NULL DEFAULT 'unlimited',
      started_at INTEGER,
      expires_at INTEGER
    );
    INSERT OR IGNORE INTO sessions (id, active, mode) VALUES (1, 0, 'unlimited');

    CREATE TABLE IF NOT EXISTS scans (
      visitor_id TEXT PRIMARY KEY,
      scanned_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS participants (
      id TEXT PRIMARY KEY,
      visitor_id TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      company TEXT NOT NULL,
      phone TEXT NOT NULL,
      joined_at INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      selected_order INTEGER,
      selected_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS spins (
      id TEXT PRIMARY KEY,
      winner_id TEXT NOT NULL,
      winner_name TEXT NOT NULL,
      winner_company TEXT NOT NULL,
      participants_snapshot TEXT NOT NULL,
      winner_index INTEGER NOT NULL,
      started_at INTEGER NOT NULL,
      duration_ms INTEGER NOT NULL
    );
  `);

  globalForDb.__qrSpinDb = db;
  return db;
}

interface SessionRow {
  active: number;
  token: string | null;
  mode: string;
  started_at: number | null;
  expires_at: number | null;
}

function isSessionRowValid(row: SessionRow | undefined, now: number): boolean {
  if (!row || row.active !== 1 || !row.token) return false;
  if (row.expires_at !== null && now >= row.expires_at) return false;
  return true;
}

export async function getPublicState(
  includeAdminFields = false,
): Promise<PublicState> {
  const db = getDb();
  const now = Date.now();

  const sessionRow = db
    .prepare('SELECT active, token, mode, started_at, expires_at FROM sessions WHERE id = 1')
    .get() as SessionRow | undefined;

  const sessionActive = isSessionRowValid(sessionRow, now);
  const mode: 'unlimited' | 'timed' =
    sessionRow?.mode === 'timed' ? 'timed' : 'unlimited';

  const latestSpinRow = db
    .prepare(
      'SELECT id, winner_id, winner_name, winner_company, participants_snapshot, winner_index, started_at, duration_ms FROM spins ORDER BY started_at DESC LIMIT 1',
    )
    .get() as
    | {
        id: string;
        winner_id: string;
        winner_name: string;
        winner_company: string;
        participants_snapshot: string;
        winner_index: number;
        started_at: number;
        duration_ms: number;
      }
    | undefined;

  const latestSpin: ActiveSpin | null = latestSpinRow
    ? {
        id: latestSpinRow.id,
        winnerId: latestSpinRow.winner_id,
        winnerName: latestSpinRow.winner_name,
        winnerCompany: latestSpinRow.winner_company,
        participantsSnapshot: JSON.parse(
          latestSpinRow.participants_snapshot,
        ) as WheelParticipant[],
        winnerIndex: latestSpinRow.winner_index,
        startedAt: latestSpinRow.started_at,
        durationMs: latestSpinRow.duration_ms,
      }
    : null;

  const isSpinning = Boolean(
    latestSpin && now < latestSpin.startedAt + latestSpin.durationMs,
  );

  const activeRows = db
    .prepare(
      "SELECT id, name, company FROM participants WHERE status = 'active' ORDER BY joined_at ASC",
    )
    .all() as unknown as WheelParticipant[];

  const winnerRows = db
    .prepare(
      "SELECT id, name, company, phone, selected_order, selected_at FROM participants WHERE status = 'selected' AND selected_at <= ? ORDER BY selected_order ASC",
    )
    .all(now) as Array<{
    id: string;
    name: string;
    company: string;
    phone: string;
    selected_order: number;
    selected_at: number;
  }>;

  const scanCountRow = db
    .prepare('SELECT COUNT(*) AS count FROM scans')
    .get() as { count: number };
  const submittedCountRow = db
    .prepare('SELECT COUNT(*) AS count FROM participants')
    .get() as { count: number };

  const winners: Winner[] = winnerRows.map((w) => ({
    id: w.id,
    name: w.name,
    company: w.company,
    ...(includeAdminFields ? { phone: w.phone } : {}),
    selectedOrder: w.selected_order,
    selectedAt: w.selected_at,
  }));

  const state: PublicState = {
    serverNow: now,
    session: {
      active: sessionActive,
      mode,
      startedAt: sessionRow?.started_at ?? null,
      expiresAt: sessionRow?.expires_at ?? null,
      ...(includeAdminFields
        ? { token: sessionActive ? (sessionRow?.token ?? null) : null }
        : {}),
    },
    stats: {
      scannedCount: Number(scanCountRow.count) || 0,
      submittedCount: Number(submittedCountRow.count) || 0,
      remainingCount: activeRows.length,
    },
    participants:
      isSpinning && latestSpin ? latestSpin.participantsSnapshot : activeRows,
    winners,
    activeSpin: isSpinning ? latestSpin : null,
    lastSpin:
      !isSpinning && latestSpin
        ? {
            id: latestSpin.id,
            winnerId: latestSpin.winnerId,
            winnerName: latestSpin.winnerName,
            winnerCompany: latestSpin.winnerCompany,
            finishedAt: latestSpin.startedAt + latestSpin.durationMs,
          }
        : null,
  };

  if (includeAdminFields) {
    const allRows = db
      .prepare(
        'SELECT id, name, company, phone, joined_at, status, selected_order, selected_at FROM participants ORDER BY joined_at DESC',
      )
      .all() as Array<{
      id: string;
      name: string;
      company: string;
      phone: string;
      joined_at: number;
      status: string;
      selected_order: number | null;
      selected_at: number | null;
    }>;

    state.allParticipants = allRows.map((row) => {
      const revealed =
        row.status === 'selected' &&
        row.selected_at !== null &&
        row.selected_at <= now;
      return {
        id: row.id,
        name: row.name,
        company: row.company,
        phone: row.phone,
        joinedAt: row.joined_at,
        status: revealed ? 'selected' : 'active',
        selectedOrder: revealed ? row.selected_order : null,
        selectedAt: revealed ? row.selected_at : null,
      };
    });
  }

  return state;
}

export async function startQrSession(
  durationMinutes: number | null,
): Promise<PublicState> {
  const db = getDb();
  const now = Date.now();
  const isUnlimited = durationMinutes === null || durationMinutes <= 0;
  const token = randomBytes(12).toString('base64url');
  const mode = isUnlimited ? 'unlimited' : 'timed';
  const expiresAt = isUnlimited ? null : now + Math.round(durationMinutes * 60_000);

  db.prepare(
    'UPDATE sessions SET active = 1, token = ?, mode = ?, started_at = ?, expires_at = ? WHERE id = 1',
  ).run(token, mode, now, expiresAt);

  return getPublicState(true);
}

export async function stopQrSession(): Promise<PublicState> {
  const db = getDb();
  db.prepare('UPDATE sessions SET active = 0 WHERE id = 1').run();
  return getPublicState(true);
}

export async function recordScan(
  token: string,
  visitorId: string,
): Promise<{ valid: boolean; alreadySubmitted: boolean; reason?: string }> {
  const db = getDb();
  const now = Date.now();
  const cleanToken = token.trim();
  const cleanVisitor = visitorId.trim();

  if (!cleanToken || !cleanVisitor) {
    return { valid: false, alreadySubmitted: false, reason: 'missing_token' };
  }

  const sessionRow = db
    .prepare('SELECT active, token, mode, started_at, expires_at FROM sessions WHERE id = 1')
    .get() as SessionRow | undefined;

  if (
    !isSessionRowValid(sessionRow, now) ||
    sessionRow?.token !== cleanToken
  ) {
    return { valid: false, alreadySubmitted: false, reason: 'session_closed' };
  }

  db.prepare(
    'INSERT OR IGNORE INTO scans (visitor_id, scanned_at) VALUES (?, ?)',
  ).run(cleanVisitor, now);

  const existing = db
    .prepare('SELECT 1 FROM participants WHERE visitor_id = ?')
    .get(cleanVisitor);

  return { valid: true, alreadySubmitted: Boolean(existing) };
}

export async function submitGuestData(
  token: string,
  visitorId: string,
  rawName: string,
  rawCompany: string,
  rawPhone: string,
): Promise<{ ok: boolean; alreadySubmitted?: boolean; error?: string }> {
  const db = getDb();
  const now = Date.now();
  const cleanToken = token.trim();
  const cleanVisitor = visitorId.trim();
  const name = rawName.trim().replace(/\s+/g, ' ');
  const company = rawCompany.trim().replace(/\s+/g, ' ');
  const phone = rawPhone.trim().replace(/\s+/g, ' ');

  if (!cleanToken || !cleanVisitor) {
    return { ok: false, error: 'Token sesi QR tidak ditemukan.' };
  }
  if (name.length < 1 || name.length > 60) {
    return { ok: false, error: 'Nama harus diisi (1–60 karakter).' };
  }
  if (company.length < 1 || company.length > 80) {
    return { ok: false, error: 'Nama perusahaan harus diisi (1–80 karakter).' };
  }
  if (!/^[+\d\s()-]{6,20}$/.test(phone)) {
    return { ok: false, error: 'No. HP tidak valid (6–20 karakter angka).' };
  }

  const sessionRow = db
    .prepare('SELECT active, token, mode, started_at, expires_at FROM sessions WHERE id = 1')
    .get() as SessionRow | undefined;

  if (
    !isSessionRowValid(sessionRow, now) ||
    sessionRow?.token !== cleanToken
  ) {
    return { ok: false, error: 'Sesi QR ini sudah berakhir.' };
  }

  const existing = db
    .prepare('SELECT 1 FROM participants WHERE visitor_id = ?')
    .get(cleanVisitor);

  if (existing) {
    return {
      ok: false,
      alreadySubmitted: true,
      error: 'Anda sudah mendaftarkan nama pada putaran ini.',
    };
  }

  const id = randomUUID();
  db.exec('BEGIN');
  try {
    db.prepare(
      'INSERT OR IGNORE INTO scans (visitor_id, scanned_at) VALUES (?, ?)',
    ).run(cleanVisitor, now);
    db.prepare(
      "INSERT INTO participants (id, visitor_id, name, company, phone, joined_at, status) VALUES (?, ?, ?, ?, ?, ?, 'active')",
    ).run(id, cleanVisitor, name, company, phone, now);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { ok: true };
}

export async function triggerSpin(): Promise<{
  ok: boolean;
  state?: PublicState;
  error?: string;
  status?: number;
}> {
  const db = getDb();
  const now = Date.now();

  const latestSpin = db
    .prepare(
      'SELECT started_at, duration_ms FROM spins ORDER BY started_at DESC LIMIT 1',
    )
    .get() as { started_at: number; duration_ms: number } | undefined;

  if (latestSpin && now < latestSpin.started_at + latestSpin.duration_ms) {
    return { ok: false, error: 'Roda sedang berputar.', status: 409 };
  }

  const activeRows = db
    .prepare(
      "SELECT id, name, company FROM participants WHERE status = 'active' ORDER BY joined_at ASC",
    )
    .all() as unknown as WheelParticipant[];

  if (activeRows.length === 0) {
    return { ok: false, error: 'Belum ada peserta di roda.', status: 400 };
  }

  const winnerIndex = randomInt(activeRows.length);
  const winner = activeRows[winnerIndex];
  const spinId = randomUUID();

  const orderRow = db
    .prepare(
      'SELECT COALESCE(MAX(selected_order), 0) + 1 AS next_order FROM participants',
    )
    .get() as { next_order: number };
  const nextOrder = Number(orderRow.next_order) || 1;
  const revealAt = now + SPIN_DURATION_MS;

  db.exec('BEGIN');
  try {
    db.prepare(
      "UPDATE participants SET status = 'selected', selected_order = ?, selected_at = ? WHERE id = ?",
    ).run(nextOrder, revealAt, winner.id);

    db.prepare(
      'INSERT INTO spins (id, winner_id, winner_name, winner_company, participants_snapshot, winner_index, started_at, duration_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(
      spinId,
      winner.id,
      winner.name,
      winner.company,
      JSON.stringify(activeRows),
      winnerIndex,
      now,
      SPIN_DURATION_MS,
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { ok: true, state: await getPublicState(true) };
}

export async function resetRound(): Promise<PublicState> {
  const db = getDb();
  db.exec(`
    BEGIN;
    DELETE FROM scans;
    DELETE FROM participants;
    DELETE FROM spins;
    UPDATE sessions SET active = 0, token = NULL, started_at = NULL, expires_at = NULL WHERE id = 1;
    COMMIT;
  `);
  return getPublicState(true);
}
