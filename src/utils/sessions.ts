import type { AppMode, Language } from './mahjong';

export interface Round {
  id: string;
  scores: number[];
  timestamp: number;
  note?: string;
}

export interface Player {
  name: string;
}

export interface GameSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  lastUpdatedBy?: string;
  players: Player[];
  rounds: Round[];
  chipValue: number;
  mode: AppMode;
}

export interface PlayerCareerStat {
  key: string;
  name: string;
  totalMoney: number;
  totalChips: number;
  sessionsPlayed: number;
  wins: number;
  losses: number;
  winRate: number;
  bestSessionMoney: number;
  worstSessionMoney: number;
}

export const SESSIONS_STORAGE_KEY = 'mj-sessions-v1';
export const ACTIVE_SESSION_STORAGE_KEY = 'mj-active-session-id';
export const SYNC_CODE_STORAGE_KEY = 'mj-sync-code';
export const DEFAULT_SYNC_CODE = 'default';

export function normalizeSyncCode(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
}

export function generateRandomSyncCode(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `mj-${suffix}`;
}

export function formatDefaultSessionTitle(lang: Language, timestamp = Date.now()): string {
  const d = new Date(timestamp);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return lang === 'zh' ? `${yyyy}-${mm}-${dd} 牌局` : `${yyyy}-${mm}-${dd} Game`;
}

export function getDefaultPlayers(lang: Language): Player[] {
  const label = lang === 'zh' ? '玩家' : 'Player';
  return [
    { name: `${label} 1` },
    { name: `${label} 2` },
    { name: `${label} 3` },
    { name: `${label} 4` },
  ];
}

export function createNewSession(
  lang: Language,
  options?: {
    title?: string;
    players?: Player[];
    chipValue?: number;
    mode?: AppMode;
  }
): GameSession {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    title: options?.title?.trim() || formatDefaultSessionTitle(lang, now),
    createdAt: now,
    updatedAt: now,
    players: options?.players
      ? options.players.map((p) => ({ name: p.name }))
      : getDefaultPlayers(lang),
    rounds: [],
    chipValue: typeof options?.chipValue === 'number' && !isNaN(options.chipValue) ? options.chipValue : 5,
    mode: options?.mode || 'manual',
  };
}

/** Check if a session is just an untouched empty placeholder session */
export function isEmptyPlaceholderSession(session: GameSession): boolean {
  if (session.rounds.length > 0) return false;
  return session.players.every((p, idx) => {
    const n = p.name.trim();
    return n === `玩家 ${idx + 1}` || n === `Player ${idx + 1}`;
  });
}

export function loadCachedSessions(lang: Language): {
  sessions: GameSession[];
  activeSessionId: string;
  hadCachedData: boolean;
} {
  if (typeof window === 'undefined') {
    const initial = createNewSession(lang);
    return { sessions: [initial], activeSessionId: initial.id, hadCachedData: false };
  }

  try {
    const savedSessionsRaw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (savedSessionsRaw) {
      const parsed = JSON.parse(savedSessionsRaw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const savedActiveId = localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
        const validActive =
          savedActiveId && parsed.some((s: GameSession) => s.id === savedActiveId)
            ? savedActiveId
            : parsed[0].id;
        return {
          sessions: parsed as GameSession[],
          activeSessionId: validActive,
          hadCachedData: true,
        };
      }
    }
  } catch (e) {
    console.error('Failed to parse cached sessions:', e);
  }

  // Seamless migration from legacy single-session localStorage keys
  let legacyPlayers: Player[] | undefined;
  let legacyRounds: Round[] = [];
  let legacyChipValue = 5;
  let legacyMode: AppMode = 'manual';

  try {
    const pRaw = localStorage.getItem('mj-players');
    if (pRaw) {
      const pParsed = JSON.parse(pRaw);
      if (Array.isArray(pParsed) && pParsed.length === 4) legacyPlayers = pParsed;
    }
    const rRaw = localStorage.getItem('mj-rounds');
    if (rRaw) {
      const rParsed = JSON.parse(rRaw);
      if (Array.isArray(rParsed)) legacyRounds = rParsed;
    }
    const cRaw = localStorage.getItem('mj-chip-value');
    if (cRaw && !isNaN(Number(cRaw))) legacyChipValue = Number(cRaw);
    const mRaw = localStorage.getItem('mj-mode');
    if (mRaw === 'manual' || mRaw === 'hk' || mRaw === 'red-zhong') legacyMode = mRaw;
  } catch (e) {
    console.error('Failed to migrate legacy data:', e);
  }

  if (legacyRounds.length > 0 || legacyPlayers) {
    const now = Date.now();
    const earliestRoundTs =
      legacyRounds.length > 0
        ? Math.min(...legacyRounds.map((r) => r.timestamp || now))
        : now;
    const migrated: GameSession = {
      id: crypto.randomUUID(),
      title: formatDefaultSessionTitle(lang, earliestRoundTs),
      createdAt: earliestRoundTs,
      updatedAt: now,
      players: legacyPlayers || getDefaultPlayers(lang),
      rounds: legacyRounds,
      chipValue: legacyChipValue,
      mode: legacyMode,
    };
    return { sessions: [migrated], activeSessionId: migrated.id, hadCachedData: true };
  }

  const fresh = createNewSession(lang);
  return { sessions: [fresh], activeSessionId: fresh.id, hadCachedData: false };
}

export function mergeSessions(
  local: GameSession[],
  remote: GameSession[],
  deletedIds: string[] = []
): GameSession[] {
  const deletedSet = new Set(deletedIds);
  const map = new Map<string, GameSession>();

  // If remote already has sessions, ignore untouched empty local placeholder sessions
  const effectiveLocal =
    remote.length > 0
      ? local.filter((s) => !isEmptyPlaceholderSession(s))
      : local;

  for (const s of remote) {
    if (s && s.id && !deletedSet.has(s.id)) {
      map.set(s.id, s);
    }
  }

  for (const s of effectiveLocal) {
    if (!s || !s.id || deletedSet.has(s.id)) continue;
    const prev = map.get(s.id);
    if (!prev || (s.updatedAt ?? 0) >= (prev.updatedAt ?? 0)) {
      map.set(s.id, s);
    }
  }

  return Array.from(map.values()).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

export function pickBestActiveSessionId(
  sessions: GameSession[],
  currentActiveId: string
): string {
  if (sessions.length === 0) return currentActiveId;
  const current = sessions.find((s) => s.id === currentActiveId);
  if (current && !isEmptyPlaceholderSession(current)) {
    return current.id;
  }
  // Prefer the most recently updated session that has actual rounds
  const withRounds = sessions.find((s) => s.rounds.length > 0);
  if (withRounds) return withRounds.id;
  return sessions[0].id;
}

export function getSessionTotals(session: GameSession): number[] {
  return session.players.map((_, idx) =>
    session.rounds.reduce((sum, round) => sum + (round.scores[idx] || 0), 0)
  );
}

export function computeCareerStats(
  sessions: GameSession[],
  modeFilter: 'all' | AppMode = 'all'
): PlayerCareerStat[] {
  const map = new Map<
    string,
    {
      name: string;
      latestTs: number;
      totalMoney: number;
      totalChips: number;
      sessionsPlayed: number;
      wins: number;
      losses: number;
      bestSessionMoney: number;
      worstSessionMoney: number;
    }
  >();

  for (const session of sessions) {
    if (session.rounds.length === 0) continue;
    if (modeFilter !== 'all' && session.mode !== modeFilter) continue;

    const totals = getSessionTotals(session);
    const chipValue = Number(session.chipValue) || 0;

    session.players.forEach((player, idx) => {
      const displayName = (player.name || '').trim();
      if (!displayName) return;
      const key = displayName.toLowerCase();
      const chips = totals[idx] || 0;
      const money = chips * chipValue;

      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          name: displayName,
          latestTs: session.updatedAt || session.createdAt,
          totalMoney: money,
          totalChips: chips,
          sessionsPlayed: 1,
          wins: chips > 0 ? 1 : 0,
          losses: chips < 0 ? 1 : 0,
          bestSessionMoney: money,
          worstSessionMoney: money,
        });
      } else {
        if ((session.updatedAt || 0) >= existing.latestTs) {
          existing.name = displayName;
          existing.latestTs = session.updatedAt || existing.latestTs;
        }
        existing.totalMoney += money;
        existing.totalChips += chips;
        existing.sessionsPlayed += 1;
        if (chips > 0) existing.wins += 1;
        if (chips < 0) existing.losses += 1;
        if (money > existing.bestSessionMoney) existing.bestSessionMoney = money;
        if (money < existing.worstSessionMoney) existing.worstSessionMoney = money;
      }
    });
  }

  return Array.from(map.entries())
    .map(([key, stat]) => ({
      key,
      name: stat.name,
      totalMoney: stat.totalMoney,
      totalChips: stat.totalChips,
      sessionsPlayed: stat.sessionsPlayed,
      wins: stat.wins,
      losses: stat.losses,
      winRate: stat.sessionsPlayed > 0 ? (stat.wins / stat.sessionsPlayed) * 100 : 0,
      bestSessionMoney: stat.bestSessionMoney,
      worstSessionMoney: stat.worstSessionMoney,
    }))
    .sort((a, b) => b.totalMoney - a.totalMoney);
}
