import { neon } from '@neondatabase/serverless';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

interface AuthPostBody {
  action?: 'login' | 'register';
  username?: string;
  password?: string;
}

function getDbUrl(): string | undefined {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL;
}

function getTokenSecret(): string {
  // Derive a stable signing secret from env (dedicated AUTH_SECRET if set, otherwise DB URL)
  return (
    process.env.AUTH_SECRET ||
    createHmac('sha256', 'mj-auth-fallback-v1')
      .update(getDbUrl() || 'local-dev-secret')
      .digest('hex')
  );
}

function normalizeUsername(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '');
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return timingSafeEqual(derived, storedBuf);
}

function signToken(username: string): string {
  const payload = Buffer.from(
    JSON.stringify({ u: username, iat: Date.now() }),
    'utf8'
  ).toString('base64url');
  const sig = createHmac('sha256', getTokenSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = createHmac('sha256', getTokenSecret()).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      u?: string;
    };
    return typeof parsed.u === 'string' && parsed.u.length >= 3 ? parsed.u : null;
  } catch {
    return null;
  }
}

let usersTableReadyPromise: Promise<void> | null = null;

async function ensureUsersTable(sql: ReturnType<typeof neon>): Promise<void> {
  if (!usersTableReadyPromise) {
    usersTableReadyPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS mj_users (
          username TEXT PRIMARY KEY,
          display_name TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          created_at BIGINT NOT NULL
        )
      `;
    })().catch((err) => {
      usersTableReadyPromise = null;
      throw err;
    });
  }
  await usersTableReadyPromise;
}

export async function GET(request: Request): Promise<Response> {
  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return Response.json({ authenticated: false }, { status: 200 });
  }

  const username = verifyToken(token);
  if (!username) {
    return Response.json({ authenticated: false }, { status: 401 });
  }

  const dbUrl = getDbUrl();
  if (!dbUrl) {
    return Response.json({
      authenticated: true,
      user: { username, displayName: username, syncCode: `u_${username}` },
    });
  }

  try {
    const sql = neon(dbUrl);
    await ensureUsersTable(sql);
    const rows = (await sql`
      SELECT username, display_name
      FROM mj_users
      WHERE username = ${username}
      LIMIT 1
    `) as Array<{ username: string; display_name: string }>;

    if (rows.length === 0) {
      return Response.json({ authenticated: false }, { status: 401 });
    }

    return Response.json({
      authenticated: true,
      user: {
        username: rows[0].username,
        displayName: rows[0].display_name,
        syncCode: `u_${rows[0].username}`,
      },
    });
  } catch (err) {
    console.error('[auth] GET verify failed:', err);
    return Response.json({ authenticated: false, error: 'DB_ERROR' }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<Response> {
  const dbUrl = getDbUrl();
  if (!dbUrl) {
    console.error('[auth] DATABASE_URL / POSTGRES_URL is not configured');
    return Response.json(
      {
        error: 'MISSING_DATABASE_URL',
        message: 'Neon Postgres is not connected yet.',
      },
      { status: 503 }
    );
  }

  let body: AuthPostBody;
  try {
    body = (await request.json()) as AuthPostBody;
  } catch {
    return Response.json({ error: 'INVALID_JSON', message: 'Invalid JSON body.' }, { status: 400 });
  }

  const action = body.action === 'register' ? 'register' : 'login';
  const rawDisplayName = (body.username || '').trim();
  const username = normalizeUsername(rawDisplayName);
  const password = body.password || '';

  if (username.length < 3 || username.length > 24) {
    return Response.json(
      {
        error: 'INVALID_USERNAME',
        message: 'Username must be 3–24 characters (letters, numbers, _ . -).',
      },
      { status: 400 }
    );
  }

  if (password.length < 4 || password.length > 100) {
    return Response.json(
      {
        error: 'INVALID_PASSWORD',
        message: 'Password must be at least 4 characters.',
      },
      { status: 400 }
    );
  }

  try {
    const sql = neon(dbUrl);
    await ensureUsersTable(sql);

    const existing = (await sql`
      SELECT username, display_name, password_hash
      FROM mj_users
      WHERE username = ${username}
      LIMIT 1
    `) as Array<{ username: string; display_name: string; password_hash: string }>;

    if (action === 'register') {
      if (existing.length > 0) {
        return Response.json(
          { error: 'USERNAME_TAKEN', message: 'This username is already registered.' },
          { status: 409 }
        );
      }

      const passwordHash = hashPassword(password);
      const now = Date.now();
      await sql`
        INSERT INTO mj_users (username, display_name, password_hash, created_at)
        VALUES (${username}, ${rawDisplayName}, ${passwordHash}, ${now})
      `;

      const token = signToken(username);
      return Response.json(
        {
          token,
          user: {
            username,
            displayName: rawDisplayName,
            syncCode: `u_${username}`,
          },
        },
        { status: 201 }
      );
    }

    // Login
    if (existing.length === 0 || !verifyPassword(password, existing[0].password_hash)) {
      return Response.json(
        { error: 'INVALID_CREDENTIALS', message: 'Incorrect username or password.' },
        { status: 401 }
      );
    }

    const token = signToken(existing[0].username);
    return Response.json({
      token,
      user: {
        username: existing[0].username,
        displayName: existing[0].display_name,
        syncCode: `u_${existing[0].username}`,
      },
    });
  } catch (err) {
    console.error('[auth] POST failed:', err);
    return Response.json(
      {
        error: 'DB_ERROR',
        message: err instanceof Error ? err.message : 'Authentication failed.',
      },
      { status: 500 }
    );
  }
}
