import { neon } from '@neondatabase/serverless';

interface StoredSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  lastUpdatedBy?: string;
  players: { name: string }[];
  rounds: { id: string; scores: number[]; timestamp: number; note?: string }[];
  chipValue: number;
  mode: string;
}

interface SyncPostBody {
  code?: string;
  sessions?: StoredSession[];
  deletedIds?: string[];
}

function normalizeSyncCode(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
}

function getDbUrl(): string | undefined {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL;
}

let tableReadyPromise: Promise<void> | null = null;

async function ensureTable(sql: ReturnType<typeof neon>): Promise<void> {
  if (!tableReadyPromise) {
    tableReadyPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS mj_sync_groups (
          sync_code TEXT PRIMARY KEY,
          sessions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          updated_at BIGINT NOT NULL
        )
      `;
    })().catch((err) => {
      tableReadyPromise = null;
      throw err;
    });
  }
  await tableReadyPromise;
}

const DEFAULT_GUEST_CODE = 'default';
const GUEST_RETENTION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function pruneExpiredGuestSessions(
  code: string,
  sessions: StoredSession[]
): { sessions: StoredSession[]; pruned: boolean } {
  if (code !== DEFAULT_GUEST_CODE) {
    return { sessions, pruned: false };
  }
  const cutoff = Date.now() - GUEST_RETENTION_MS;
  const kept = sessions.filter((s) => (s.updatedAt || s.createdAt || 0) >= cutoff);
  return { sessions: kept, pruned: kept.length !== sessions.length };
}

function mergeSessionArrays(
  existing: StoredSession[],
  incoming: StoredSession[],
  deletedIds: string[] = []
): StoredSession[] {
  const deletedSet = new Set(deletedIds);
  const map = new Map<string, StoredSession>();

  for (const s of existing) {
    if (s && typeof s.id === 'string' && !deletedSet.has(s.id)) {
      map.set(s.id, s);
    }
  }

  for (const s of incoming) {
    if (!s || typeof s.id !== 'string' || deletedSet.has(s.id)) continue;
    const prev = map.get(s.id);
    if (!prev || (s.updatedAt ?? 0) >= (prev.updatedAt ?? 0)) {
      map.set(s.id, s);
    }
  }

  return Array.from(map.values()).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

export async function GET(request: Request): Promise<Response> {
  const dbUrl = getDbUrl();
  if (!dbUrl) {
    console.error('[sessions] DATABASE_URL / POSTGRES_URL is not configured');
    return Response.json(
      {
        error: 'MISSING_DATABASE_URL',
        message: 'Neon Postgres is not connected. Add Neon in Vercel Dashboard -> Storage.',
      },
      { status: 503 }
    );
  }

  const url = new URL(request.url);
  const code = normalizeSyncCode(url.searchParams.get('code'));
  if (code.length < 3 || code.length > 40) {
    return Response.json(
      {
        error: 'INVALID_SYNC_CODE',
        message: 'Sync code must be 3 to 40 characters (letters, numbers, - or _).',
      },
      { status: 400 }
    );
  }

  try {
    const sql = neon(dbUrl);
    await ensureTable(sql);

    const rows = (await sql`
      SELECT sessions_json, updated_at
      FROM mj_sync_groups
      WHERE sync_code = ${code}
      LIMIT 1
    `) as Array<{ sessions_json: StoredSession[]; updated_at: string | number }>;

    if (rows.length === 0) {
      return Response.json({
        syncCode: code,
        sessions: [],
        updatedAt: 0,
        exists: false,
      });
    }

    const row = rows[0];
    const rawSessions = Array.isArray(row.sessions_json) ? row.sessions_json : [];
    const { sessions, pruned } = pruneExpiredGuestSessions(code, rawSessions);

    if (pruned) {
      const now = Date.now();
      await sql`
        UPDATE mj_sync_groups
        SET sessions_json = ${JSON.stringify(sessions)}::jsonb,
            updated_at = ${now}
        WHERE sync_code = ${code}
      `;
    }

    return Response.json({
      syncCode: code,
      sessions,
      updatedAt: Number(row.updated_at) || 0,
      exists: true,
    });
  } catch (err) {
    console.error('[sessions] GET failed:', err);
    return Response.json(
      {
        error: 'DB_ERROR',
        message: err instanceof Error ? err.message : 'Failed to fetch sessions.',
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request): Promise<Response> {
  const dbUrl = getDbUrl();
  if (!dbUrl) {
    console.error('[sessions] DATABASE_URL / POSTGRES_URL is not configured');
    return Response.json(
      {
        error: 'MISSING_DATABASE_URL',
        message: 'Neon Postgres is not connected. Add Neon in Vercel Dashboard -> Storage.',
      },
      { status: 503 }
    );
  }

  let body: SyncPostBody;
  try {
    body = (await request.json()) as SyncPostBody;
  } catch {
    return Response.json(
      { error: 'INVALID_JSON', message: 'Invalid JSON body.' },
      { status: 400 }
    );
  }

  const code = normalizeSyncCode(body.code);
  if (code.length < 3 || code.length > 40) {
    return Response.json(
      {
        error: 'INVALID_SYNC_CODE',
        message: 'Sync code must be 3 to 40 characters (letters, numbers, - or _).',
      },
      { status: 400 }
    );
  }

  const incoming = Array.isArray(body.sessions) ? body.sessions : [];
  const deletedIds = Array.isArray(body.deletedIds) ? body.deletedIds : [];

  try {
    const sql = neon(dbUrl);
    await ensureTable(sql);

    const rows = (await sql`
      SELECT sessions_json
      FROM mj_sync_groups
      WHERE sync_code = ${code}
      LIMIT 1
    `) as Array<{ sessions_json: StoredSession[] }>;

    const existing = rows.length > 0 && Array.isArray(rows[0].sessions_json)
      ? rows[0].sessions_json
      : [];

    const mergedRaw = mergeSessionArrays(existing, incoming, deletedIds);
    const { sessions: merged } = pruneExpiredGuestSessions(code, mergedRaw);
    const now = Date.now();
    const jsonPayload = JSON.stringify(merged);

    await sql`
      INSERT INTO mj_sync_groups (sync_code, sessions_json, updated_at)
      VALUES (${code}, ${jsonPayload}::jsonb, ${now})
      ON CONFLICT (sync_code)
      DO UPDATE SET
        sessions_json = EXCLUDED.sessions_json,
        updated_at = EXCLUDED.updated_at
    `;

    return Response.json({
      syncCode: code,
      sessions: merged,
      updatedAt: now,
    });
  } catch (err) {
    console.error('[sessions] POST failed:', err);
    return Response.json(
      {
        error: 'DB_ERROR',
        message: err instanceof Error ? err.message : 'Failed to sync sessions.',
      },
      { status: 500 }
    );
  }
}
