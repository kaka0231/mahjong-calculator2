import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Plus, Trash2, RotateCcw, UserPlus, History, Trophy, AlertCircle, Coins, ArrowRight, Languages, ChevronDown, ChevronUp, Share2, Edit2, Check, QrCode, TrendingUp, FolderOpen, Cloud, Loader2, LogIn, UserCheck, Clock, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { HongKongCalculator } from './components/HongKongCalculator';
import { SessionsModal, type SyncStatus } from './components/SessionsModal';
import { AuthModal, type AuthUser } from './components/AuthModal';
import {
  calculateRedZhongScores,
  type AppMode,
  type HkDiscardRule,
  type HkMaxFan,
  type HkScoringScale,
  type HkTenFanBase,
  type Language,
} from './utils/mahjong';
import {
  ACTIVE_SESSION_STORAGE_KEY,
  DEFAULT_SYNC_CODE,
  SESSIONS_STORAGE_KEY,
  SYNC_CODE_STORAGE_KEY,
  createNewSession,
  loadCachedSessions,
  mergeSessions,
  normalizeSyncCode,
  pickBestActiveSessionId,
  type GameSession,
  type Player,
  type Round,
} from './utils/sessions';

const translations = {
  zh: {
    title: '麻雀計分板',
    subtitle: '記錄每一局的輸贏，保證結算平衡',
    editNames: '修改玩家名',
    cancelEdit: '取消修改',
    reset: '重設',
    resetConfirm: '確定要清除所有紀錄嗎？',
    saveNames: '儲存名稱',
    player: '玩家',
    unnamed: '未命名',
    addRound: '新增局數',
    balanceZero: '總和為 0 (平衡)',
    sum: '總和',
    recordRound: '記錄此局',
    history: '歷史紀錄',
    noHistory: '尚無紀錄，開始第一局吧！',
    finalSettlement: '最後結算',
    chipValue: '每個籌碼價值:',
    settlementAmount: '結算金額',
    paymentAdvice: '支付建議',
    noPayment: '目前無須支付',
    footer: '麻雀計分板 © 2026 • 保持平衡，公平競技 • kakit',
    modeManual: '手動輸入',
    modeHk: '香港牌',
    modeRedZhong: '紅中模式',
    previewScores: '本局分數預覽',
    kongNoRzTip: '槓牌不乘以飛紅中倍數（僅胡牌計算倍數）',
    winner: '贏家 / 槓家',
    action: '動作',
    selfDrawn: '自摸 (+2)',
    kong: '槓',
    birds: '摸碼',
    redZhongDouble: '飛紅中數量',
    kongType: '槓類型',
    kongDark: '暗槓 (+2 全收)',
    kongExposed: '明槓 (+3 點槓)',
    kongAdd: '補槓 (+1 全收)',
    discarder: '放槓者',
    confirmRecord: '確認記錄',
    kongBloom: '槓上開花 (點槓者全包 x3)',
    editRound: '編輯局數',
    saveChanges: '儲存修改',
    balanceAlert: '分數總和必須為 0 以保持平衡！',
    shareGame: '即時分享',
    shareConfirm: '檢測到分享的記分數據！是否要匯入這些數據並覆蓋目前的紀錄？',
    shareSuccess: '連結已複製到剪貼簿！',
    qrCodeTip: '最新數據已自動上傳雲端！牌友掃描 QR Code 或打開連結即可同步查看即時分數。',
    loadShare: '匯入數據',
    ignoreShare: '忽略',
    loadingSharedData: '載入分享數據中...',
    deleteRoundConfirm: '確定要刪除此局紀錄嗎？這個操作無法復原。',
    report: '數據報告',
    trendChart: '玩家盈虧走勢 (折線圖)',
    roundTimeline: '每局流水線',
    noDataToAnalyze: '尚無數據，請先新增紀錄！',
    cumulativeScore: '累計盈虧 (籌碼)',
    roundShort: '局',
    netValue: '淨盈虧',
  },
  en: {
    title: 'Mahjong Scoreboard',
    subtitle: 'Track every round and ensure balance.',
    editNames: 'Edit Names',
    cancelEdit: 'Cancel',
    reset: 'Reset',
    resetConfirm: 'Are you sure you want to clear all records?',
    saveNames: 'Save Names',
    player: 'Player',
    unnamed: 'Unnamed',
    addRound: 'Add Round',
    balanceZero: 'Sum is 0 (Balanced)',
    sum: 'Sum',
    recordRound: 'Record Round',
    history: 'History',
    noHistory: 'No records yet. Start your first round!',
    finalSettlement: 'Final Settlement',
    chipValue: 'Value per chip:',
    settlementAmount: 'Settlement Amount',
    paymentAdvice: 'Payment Advice',
    noPayment: 'No payment needed.',
    footer: 'Mahjong Scoreboard © 2026 • Stay balanced, play fair • kakit',
    modeManual: 'Manual',
    modeHk: 'HK Mahjong',
    modeRedZhong: 'Red Zhong',
    previewScores: 'Round Score Preview',
    kongNoRzTip: 'Kong scores do not multiply by Red Zhongs (win only)',
    winner: 'Winner / Konger',
    action: 'Action',
    selfDrawn: 'Self-Drawn (+2)',
    kong: 'Kong',
    birds: 'Birds Drawn',
    redZhongDouble: 'Red Zhongs',
    kongType: 'Kong Type',
    kongDark: 'Dark (+2 each)',
    kongExposed: 'Exposed (+3 from 1)',
    kongAdd: 'Add (+1 each)',
    discarder: 'Discarder',
    confirmRecord: 'Confirm',
    kongBloom: 'Kong Bloom (Discarder pays all x3)',
    editRound: 'Edit Round',
    saveChanges: 'Save Changes',
    balanceAlert: 'The sum of scores must be 0 to keep balance!',
    shareGame: 'Live Share',
    shareConfirm: 'Shared game data detected! Do you want to import this data and overwrite your current records?',
    shareSuccess: 'Link copied to clipboard!',
    qrCodeTip: 'Latest scores are synced to the cloud! Scan the QR Code or open the link to view live updates.',
    loadShare: 'Import',
    ignoreShare: 'Ignore',
    loadingSharedData: 'Loading shared data...',
    deleteRoundConfirm: 'Are you sure you want to delete this round record? This action cannot be undone.',
    report: 'Data Report',
    trendChart: 'P&L Trend (Line Chart)',
    roundTimeline: 'Round Flow',
    noDataToAnalyze: 'No data yet, please add records first!',
    cumulativeScore: 'Cumulative Score (Chips)',
    roundShort: 'R',
    netValue: 'Net P&L',
  }
};

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('mj-lang') : null;
    return (saved as Language) || 'zh';
  });

  // Auth State (optional Neon Postgres login so users can access their cloud space without a link)
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = localStorage.getItem('mj-auth-user');
      return saved ? (JSON.parse(saved) as AuthUser) : null;
    } catch {
      return null;
    }
  });
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Multi-session state (cloud-first with fast localStorage cache)
  const initialSessionBundle = useMemo(() => loadCachedSessions(lang), []);
  const [sessions, setSessions] = useState<GameSession[]>(initialSessionBundle.sessions);
  const [activeSessionId, setActiveSessionId] = useState<string>(initialSessionBundle.activeSessionId);
  const [showSessionsModal, setShowSessionsModal] = useState(false);

  // Always-on Cloud Sync state (Neon Postgres via /api/sessions)
  const [syncCode, setSyncCode] = useState<string>(() => {
    if (typeof window === 'undefined') return DEFAULT_SYNC_CODE;
    const urlSync = normalizeSyncCode(new URLSearchParams(window.location.search).get('sync') || '');
    if (urlSync.length >= 3) {
      localStorage.setItem(SYNC_CODE_STORAGE_KEY, urlSync);
      return urlSync;
    }
    const saved = normalizeSyncCode(localStorage.getItem(SYNC_CODE_STORAGE_KEY) || '');
    return saved.length >= 3 ? saved : DEFAULT_SYNC_CODE;
  });
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('syncing');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const sessionsRef = useRef<GameSession[]>(sessions);
  sessionsRef.current = sessions;
  const activeSessionIdRef = useRef<string>(activeSessionId);
  activeSessionIdRef.current = activeSessionId;
  const deletedIdsRef = useRef<string[]>([]);
  const skipNextAutoPushRef = useRef<boolean>(true);
  const isSyncingRef = useRef<boolean>(false);
  const lastActivityRef = useRef<number>(Date.now());

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0],
    [sessions, activeSessionId]
  );

  const players = activeSession.players;
  const rounds = activeSession.rounds;
  const chipValue = activeSession.chipValue;
  const mode = activeSession.mode;

  const updateActiveSession = useCallback(
    (updater: (session: GameSession) => GameSession) => {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSessionId
            ? {
                ...updater(s),
                updatedAt: Date.now(),
                lastUpdatedBy: authUser?.displayName || s.lastUpdatedBy,
              }
            : s
        )
      );
    },
    [activeSessionId, authUser]
  );

  const setMode = useCallback(
    (nextMode: AppMode) => {
      updateActiveSession((s) => ({ ...s, mode: nextMode }));
    },
    [updateActiveSession]
  );

  const setPlayers = useCallback(
    (next: Player[] | ((prev: Player[]) => Player[])) => {
      updateActiveSession((s) => ({
        ...s,
        players: typeof next === 'function' ? next(s.players) : next,
      }));
    },
    [updateActiveSession]
  );

  const setRounds = useCallback(
    (next: Round[] | ((prev: Round[]) => Round[])) => {
      updateActiveSession((s) => ({
        ...s,
        rounds: typeof next === 'function' ? next(s.rounds) : next,
      }));
    },
    [updateActiveSession]
  );

  const setChipValue = useCallback(
    (nextVal: number) => {
      updateActiveSession((s) => ({ ...s, chipValue: nextVal }));
    },
    [updateActiveSession]
  );

  const [currentScores, setCurrentScores] = useState<string[]>(['', '', '', '']);
  const [isEditingNames, setIsEditingNames] = useState(false);
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(true);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [tempNames, setTempNames] = useState<string[]>(players.map(p => p.name));

  // History Editing State
  const [editingRound, setEditingRound] = useState<Round | null>(null);
  const [editingScores, setEditingScores] = useState<string[]>(['', '', '', '']);
  const [roundToDelete, setRoundToDelete] = useState<Round | null>(null);

  // Sharing State
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [pendingImport, setPendingImport] = useState<any>(null);

  // HK Mahjong Settings
  const [hkScale, setHkScale] = useState<HkScoringScale>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('mj-hk-scale') : null;
    return saved === 'full-spicy' ? 'full-spicy' : 'half-spicy';
  });
  const [hkMaxFan, setHkMaxFan] = useState<HkMaxFan>(() => {
    const saved = typeof window !== 'undefined' ? Number(localStorage.getItem('mj-hk-max-fan')) : 10;
    return saved === 8 || saved === 13 ? saved : 10;
  });
  const [hkTenFanBase, setHkTenFanBase] = useState<HkTenFanBase>(() => {
    const saved = typeof window !== 'undefined' ? Number(localStorage.getItem('mj-hk-ten-fan-base')) : 128;
    return saved === 256 || saved === 512 ? saved : 128;
  });
  const [hkDiscardRule, setHkDiscardRule] = useState<HkDiscardRule>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('mj-hk-discard-rule') : null;
    return saved === 'half' ? 'half' : 'full';
  });

  // Red Zhong Calculator State
  const [rzWinner, setRzWinner] = useState<number>(0);
  const [rzAction, setRzAction] = useState<'win' | 'kong'>('win');
  const [rzBirds, setRzBirds] = useState<number>(0);
  const [rzPlayerRedZhongs, setRzPlayerRedZhongs] = useState<number[]>([0, 0, 0, 0]);
  const [rzIsKongBloom, setRzIsKongBloom] = useState(false);
  const [rzKongType, setRzKongType] = useState<'dark' | 'exposed' | 'add'>('dark');
  const [rzDiscarder, setRzDiscarder] = useState<number>(1);

  const t = translations[lang];

  // Persist sessions & active session id to localStorage
  useEffect(() => {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
  }, [sessions]);

  useEffect(() => {
    localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, activeSessionId);
  }, [activeSessionId]);

  // Sync player names when language changes IF they are the default ones
  useEffect(() => {
    setSessions((prev) =>
      prev.map((session) => {
        if (session.id !== activeSessionId) return session;
        let changed = false;
        const nextPlayers = session.players.map((p, i) => {
          const oldZhDefault = `玩家 ${i + 1}`;
          const oldEnDefault = `Player ${i + 1}`;
          const newDefault = `${t.player} ${i + 1}`;
          if ((p.name === oldZhDefault || p.name === oldEnDefault) && p.name !== newDefault) {
            changed = true;
            return { name: newDefault };
          }
          return p;
        });
        return changed ? { ...session, players: nextPlayers } : session;
      })
    );
  }, [lang, t.player, activeSessionId]);

  useEffect(() => {
    setTempNames(players.map(p => p.name));
  }, [players]);

  useEffect(() => {
    localStorage.setItem('mj-lang', lang);
  }, [lang]);

  // Always-on Cloud Sync helpers (Neon Postgres)
  const syncWithCloud = useCallback(
    async (
      code: string,
      modeType: 'push' | 'pull' = 'push',
      options?: { replaceLocal?: boolean; silent?: boolean }
    ) => {
      const cleanCode = normalizeSyncCode(code);
      if (cleanCode.length < 3) return;
      if (options?.silent && isSyncingRef.current) return;

      isSyncingRef.current = true;
      if (!options?.silent) {
        setSyncStatus('syncing');
      }
      setSyncError(null);

      try {
        const res =
          modeType === 'pull'
            ? await fetch(`/api/sessions?code=${encodeURIComponent(cleanCode)}`)
            : await fetch('/api/sessions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  code: cleanCode,
                  sessions: sessionsRef.current,
                  deletedIds: deletedIdsRef.current,
                }),
              });

        const data = await res.json();
        if (!res.ok) {
          setSyncStatus('error');
          if (data?.error === 'MISSING_DATABASE_URL') {
            setSyncError(
              lang === 'zh'
                ? '尚未連結雲端資料庫。請在 Vercel 後台 → Storage → 連結 Neon Postgres 後重新部署。'
                : 'Cloud database not connected yet. Link Neon Postgres in Vercel Dashboard → Storage and redeploy.'
            );
          } else {
            setSyncError(
              data?.message ||
                (lang === 'zh' ? '雲端同步失敗，請稍後再試。' : 'Cloud sync failed. Please try again.')
            );
          }
          return;
        }

        const remoteSessions: GameSession[] = Array.isArray(data.sessions) ? data.sessions : [];
        let nextSessions: GameSession[];

        if (options?.replaceLocal) {
          nextSessions =
            remoteSessions.length > 0 ? remoteSessions : [createNewSession(lang)];
        } else {
          nextSessions = mergeSessions(
            sessionsRef.current,
            remoteSessions,
            deletedIdsRef.current
          );
          if (nextSessions.length === 0) {
            nextSessions = [createNewSession(lang)];
          }
        }

        if (modeType === 'push') {
          deletedIdsRef.current = [];
        }

        const nextActiveId = pickBestActiveSessionId(nextSessions, activeSessionIdRef.current);

        skipNextAutoPushRef.current = true;
        setSessions(nextSessions);
        setActiveSessionId(nextActiveId);
        setSyncStatus('synced');
        setLastSyncedAt(Date.now());
      } catch {
        setSyncStatus('error');
        setSyncError(
          lang === 'zh'
            ? '暫時無法連線至雲端資料庫，稍後會自動重試。'
            : 'Temporarily unable to reach cloud database. Will retry automatically.'
        );
      } finally {
        isSyncingRef.current = false;
      }
    },
    [lang]
  );

  // Switch to another cloud room/table code
  const handleSwitchRoom = useCallback(
    async (code: string) => {
      const clean = normalizeSyncCode(code);
      if (clean.length < 3) return;
      localStorage.setItem(SYNC_CODE_STORAGE_KEY, clean);
      deletedIdsRef.current = [];
      setSyncCode(clean);
      await syncWithCloud(clean, 'pull', { replaceLocal: true });
    },
    [syncWithCloud]
  );

  // Auth handlers
  const handleAuthSuccess = useCallback(
    (user: AuthUser, token: string) => {
      localStorage.setItem('mj-auth-token', token);
      localStorage.setItem('mj-auth-user', JSON.stringify(user));
      setAuthUser(user);
      handleSwitchRoom(user.syncCode);
    },
    [handleSwitchRoom]
  );

  const handleLogout = useCallback(() => {
    localStorage.removeItem('mj-auth-token');
    localStorage.removeItem('mj-auth-user');
    setAuthUser(null);
    handleSwitchRoom(DEFAULT_SYNC_CODE);
  }, [handleSwitchRoom]);

  // Verify saved auth token on mount
  useEffect(() => {
    const token = localStorage.getItem('mj-auth-token');
    if (!token) return;
    fetch('/api/auth', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.authenticated && data.user) {
          setAuthUser(data.user as AuthUser);
          localStorage.setItem('mj-auth-user', JSON.stringify(data.user));
        } else {
          localStorage.removeItem('mj-auth-token');
          localStorage.removeItem('mj-auth-user');
          setAuthUser(null);
        }
      })
      .catch(() => {
        // Keep cached user if network momentarily unavailable
      });
  }, []);

  // Keep relative "last updated" label fresh every 15s
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const formatRelativeTime = (ts: number) => {
    const diffSec = Math.max(0, Math.floor((nowTick - ts) / 1000));
    if (diffSec < 15) return lang === 'zh' ? '剛剛' : 'just now';
    if (diffSec < 60) return lang === 'zh' ? `${diffSec} 秒前` : `${diffSec}s ago`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return lang === 'zh' ? `${diffMin} 分鐘前` : `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return lang === 'zh' ? `${diffHr} 小時前` : `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    return lang === 'zh' ? `${diffDay} 天前` : `${diffDay}d ago`;
  };

  // Initial cloud sync on mount (and strip ?sync= from URL cleanly)
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has('sync')) {
      urlParams.delete('sync');
      const remaining = urlParams.toString();
      window.history.replaceState(
        {},
        document.title,
        remaining ? `${window.location.pathname}?${remaining}` : window.location.pathname
      );
    }

    // If this device had no cached data, pull from cloud first so we don't upload an empty placeholder
    const initialMode = initialSessionBundle.hadCachedData ? 'push' : 'pull';
    syncWithCloud(syncCode, initialMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-upload to Neon Postgres shortly after any local edit (350ms debounce)
  useEffect(() => {
    if (skipNextAutoPushRef.current) {
      skipNextAutoPushRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      syncWithCloud(syncCode, 'push');
    }, 350);
    return () => clearTimeout(timer);
  }, [sessions, syncCode, syncWithCloud]);

  // Smart idle-aware auto-refresh: every 30s while active, pauses after 20m idle so Neon can auto-suspend
  useEffect(() => {
    const IDLE_PAUSE_MS = 20 * 60 * 1000; // 20 minutes
    const markActive = () => {
      lastActivityRef.current = Date.now();
    };

    window.addEventListener('pointerdown', markActive, { passive: true });
    window.addEventListener('keydown', markActive, { passive: true });
    window.addEventListener('touchstart', markActive, { passive: true });

    const interval = setInterval(() => {
      const isIdle = Date.now() - lastActivityRef.current > IDLE_PAUSE_MS;
      if (document.visibilityState === 'visible' && !isIdle) {
        syncWithCloud(syncCode, 'pull', { silent: true });
      }
    }, 30000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        lastActivityRef.current = Date.now();
        syncWithCloud(syncCode, 'pull', { silent: true });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', markActive);
      window.removeEventListener('keydown', markActive);
      window.removeEventListener('touchstart', markActive);
    };
  }, [syncCode, syncWithCloud]);

  // Session management handlers
  const handleCreateSession = useCallback(
    (title?: string) => {
      const fresh = createNewSession(lang, {
        title,
        players: activeSession.players,
        chipValue: activeSession.chipValue,
        mode: activeSession.mode,
      });
      setSessions((prev) => [fresh, ...prev]);
      setActiveSessionId(fresh.id);
      setCurrentScores(['', '', '', '']);
    },
    [lang, activeSession]
  );

  const handleRenameSession = useCallback((id: string, title: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, title, updatedAt: Date.now() } : s))
    );
  }, []);

  const handleDeleteSession = useCallback(
    (id: string) => {
      deletedIdsRef.current = Array.from(new Set([...deletedIdsRef.current, id]));
      setSessions((prev) => {
        const remaining = prev.filter((s) => s.id !== id);
        if (remaining.length === 0) {
          const fallback = createNewSession(lang);
          setActiveSessionId(fallback.id);
          return [fallback];
        }
        if (id === activeSessionId) {
          setActiveSessionId(remaining[0].id);
        }
        return remaining;
      });
    },
    [activeSessionId, lang]
  );

  const handleImportBackup = useCallback((imported: GameSession[]) => {
    setSessions((prev) => {
      const merged = mergeSessions(prev, imported);
      if (merged.length > 0) {
        setActiveSessionId((curr) => (merged.some((s) => s.id === curr) ? curr : merged[0].id));
      }
      return merged;
    });
  }, []);

  useEffect(() => {
    localStorage.setItem('mj-hk-scale', hkScale);
  }, [hkScale]);

  useEffect(() => {
    localStorage.setItem('mj-hk-max-fan', String(hkMaxFan));
  }, [hkMaxFan]);

  useEffect(() => {
    localStorage.setItem('mj-hk-ten-fan-base', String(hkTenFanBase));
  }, [hkTenFanBase]);

  useEffect(() => {
    localStorage.setItem('mj-hk-discard-rule', hkDiscardRule);
  }, [hkDiscardRule]);

  // Handle Shared URL data
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const shareData = urlParams.get('share');
    if (shareData) {
      try {
        const decodedJson = decodeURIComponent(escape(atob(shareData)));
        const importedState = JSON.parse(decodedJson);
        if (importedState.players && importedState.rounds) {
          setPendingImport(importedState);
        }
      } catch (e) {
        console.error('Failed to parse shared state:', e);
      }
    }
  }, []);

  const totalScores = players.map((_, idx) => 
    rounds.reduce((sum, round) => sum + round.scores[idx], 0)
  );

  const currentSum = currentScores.reduce((sum, val) => sum + (Number(val) || 0), 0);
  const isValid = currentSum === 0 && currentScores.every(s => s !== '' && s !== '-' && !isNaN(Number(s)));

  const handleAddRound = () => {
    if (!isValid) return;

    const newRound: Round = {
      id: crypto.randomUUID(),
      scores: currentScores.map(Number),
      timestamp: Date.now()
    };

    setRounds([newRound, ...rounds]);
    setCurrentScores(['', '', '', '']);
  };

  const rzPreviewScores = useMemo(
    () =>
      calculateRedZhongScores({
        action: rzAction,
        winner: rzWinner,
        birds: rzBirds,
        playerRedZhongs: rzPlayerRedZhongs,
        isKongBloom: rzIsKongBloom,
        kongType: rzKongType,
        discarder: rzDiscarder,
      }),
    [rzAction, rzWinner, rzBirds, rzPlayerRedZhongs, rzIsKongBloom, rzKongType, rzDiscarder]
  );

  const buildRedZhongNote = (): string => {
    if (rzAction === 'win') {
      if (rzIsKongBloom) {
        return lang === 'zh'
          ? `紅中 槓上開花 (${rzBirds}碼)`
          : `Red Zhong Kong Bloom (${rzBirds} birds)`;
      }
      return lang === 'zh'
        ? `紅中 自摸 (${rzBirds}碼)`
        : `Red Zhong Self-Drawn (${rzBirds} birds)`;
    }
    if (rzKongType === 'dark') return lang === 'zh' ? '紅中 暗槓' : 'Red Zhong Dark Kong';
    if (rzKongType === 'exposed') return lang === 'zh' ? '紅中 明槓' : 'Red Zhong Exposed Kong';
    return lang === 'zh' ? '紅中 補槓' : 'Red Zhong Add Kong';
  };

  const handleAddHkRound = (scores: number[], note: string) => {
    const newRound: Round = {
      id: crypto.randomUUID(),
      scores,
      timestamp: Date.now(),
      note,
    };
    setRounds([newRound, ...rounds]);
  };

  const handleAddRedZhongRound = () => {
    const newRound: Round = {
      id: crypto.randomUUID(),
      scores: rzPreviewScores,
      timestamp: Date.now(),
      note: buildRedZhongNote(),
    };

    setRounds([newRound, ...rounds]);
    // Reset some states
    setRzIsKongBloom(false);
    setRzBirds(0); // Reset birds after recording
    setRzPlayerRedZhongs([0, 0, 0, 0]); // Reset RZ counts
  };

  const handleDeleteRound = (id: string) => {
    setRounds(rounds.filter(r => r.id !== id));
    setRoundToDelete(null);
  };

  const handleStartEditRound = (round: Round) => {
    setEditingRound(round);
    setEditingScores(round.scores.map(String));
  };

  const editingSum = editingScores.reduce((sum, val) => sum + (Number(val) || 0), 0);
  const isEditingValid = editingSum === 0 && editingScores.every(s => s !== '' && s !== '-' && !isNaN(Number(s)));

  const handleSaveEditRound = () => {
    if (!isEditingValid || !editingRound) return;
    setRounds(rounds.map(r => r.id === editingRound.id ? { ...r, scores: editingScores.map(Number) } : r));
    setEditingRound(null);
  };

  const handleShareGame = () => {
    // Ensure latest scores are immediately uploaded before sharing
    syncWithCloud(syncCode, 'push');
    const url =
      syncCode === DEFAULT_SYNC_CODE
        ? `${window.location.origin}${window.location.pathname}`
        : `${window.location.origin}${window.location.pathname}?sync=${encodeURIComponent(syncCode)}`;
    setShareUrl(url);
    setCopied(false);
    setShowShareModal(true);
  };

  const handleReset = () => {
    setRounds([]);
    setCurrentScores(['', '', '', '']);
    setShowResetConfirm(false);
  };

  const handleSaveNames = () => {
    setPlayers(tempNames.map(name => ({ name: name || t.unnamed })));
    setIsEditingNames(false);
  };

  const calculatePayments = () => {
    const balances = totalScores.map((score, idx) => ({
      name: players[idx].name,
      amount: score * chipValue
    }));

    const winners = balances.filter(b => b.amount > 0).map(b => ({ ...b })).sort((a, b) => b.amount - a.amount);
    const losers = balances.filter(b => b.amount < 0).map(b => ({ ...b, amount: Math.abs(b.amount) })).sort((a, b) => b.amount - a.amount);

    const payments: { from: string, to: string, amount: number }[] = [];

    let wIdx = 0;
    let lIdx = 0;

    while (wIdx < winners.length && lIdx < losers.length) {
      const winner = winners[wIdx];
      const loser = losers[lIdx];
      const amount = Math.min(winner.amount, loser.amount);

      if (amount > 0) {
        payments.push({ from: loser.name, to: winner.name, amount });
      }

      winner.amount -= amount;
      loser.amount -= amount;

      if (winner.amount < 0.01) wIdx++;
      if (loser.amount < 0.01) lIdx++;
    }

    return payments;
  };

  const payments = calculatePayments();

  const getChartData = () => {
    const initialPoint: any = {
      name: lang === 'zh' ? '開始' : 'Start',
    };
    players.forEach((player) => {
      initialPoint[player.name] = 0;
    });

    const data = [initialPoint];
    const cumulative = players.map(() => 0);

    for (let i = rounds.length - 1; i >= 0; i--) {
      const round = rounds[i];
      const roundNumber = rounds.length - i;
      const dataPoint: any = {
        name: `${t.roundShort}${roundNumber}`,
      };
      players.forEach((player, pIdx) => {
        cumulative[pIdx] += round.scores[pIdx];
        dataPoint[player.name] = cumulative[pIdx];
      });
      data.push(dataPoint);
    }
    return data;
  };

  const chartData = getChartData();
  const PLAYER_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'];

  return (
    <div className="min-h-screen bg-[#f8f9fa] text-[#212529] font-sans p-4 md:p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 pb-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-gray-900 flex items-center gap-2">
              <Trophy className="text-amber-500" />
              {t.title}
            </h1>
            <p className="text-gray-500 mt-1 italic">{t.subtitle}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setShowAuthModal(true)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition-colors shadow-sm text-sm font-bold cursor-pointer border ${
                authUser
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                  : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
              }`}
              title={lang === 'zh' ? '登入帳號以跨手機保存紀錄' : 'Sign in to access your sessions anywhere'}
            >
              {authUser ? <UserCheck size={17} /> : <LogIn size={17} />}
              <span className="max-w-[100px] truncate">
                {authUser ? authUser.displayName : lang === 'zh' ? '登入' : 'Sign In'}
              </span>
            </button>
            <button
              onClick={() => setShowSessionsModal(true)}
              className="flex items-center gap-2 px-3.5 py-2 bg-white border border-amber-300 text-amber-800 rounded-lg hover:bg-amber-50 transition-colors shadow-sm text-sm font-bold cursor-pointer max-w-[240px]"
              title={lang === 'zh' ? '場次管理、跨場戰績與雲端資料庫' : 'Sessions, Career Stats & Cloud DB'}
            >
              <FolderOpen size={17} className="text-amber-500 flex-shrink-0" />
              <span className="truncate">{activeSession.title}</span>
              <span className="flex items-center flex-shrink-0">
                {syncStatus === 'syncing' ? (
                  <Loader2 size={14} className="text-amber-500 animate-spin" />
                ) : (
                  <Cloud
                    size={14}
                    className={syncStatus === 'synced' ? 'text-emerald-500' : 'text-rose-500'}
                  />
                )}
              </span>
            </button>
            <button
              onClick={handleShareGame}
              className="flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg transition-colors shadow-sm text-sm font-medium cursor-pointer"
            >
              <Share2 size={18} />
              {t.shareGame}
            </button>
            <button
              onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors shadow-sm text-sm font-medium cursor-pointer"
            >
              <Languages size={18} />
              {lang === 'zh' ? 'English' : '中文'}
            </button>
            <button
              onClick={() => setIsEditingNames(!isEditingNames)}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors shadow-sm text-sm font-medium cursor-pointer"
            >
              <UserPlus size={18} />
              {isEditingNames ? t.cancelEdit : t.editNames}
            </button>
            <button
              onClick={() => setShowResetConfirm(true)}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-red-200 text-red-600 rounded-lg hover:bg-red-50 transition-colors shadow-sm text-sm font-medium cursor-pointer"
            >
              <RotateCcw size={18} />
              {t.reset}
            </button>
          </div>
        </header>

        {/* Auth Modal */}
        <AuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          lang={lang}
          user={authUser}
          onAuthSuccess={handleAuthSuccess}
          onLogout={handleLogout}
        />

        {/* Sessions & Cloud Database Modal */}
        <SessionsModal
          isOpen={showSessionsModal}
          onClose={() => setShowSessionsModal(false)}
          lang={lang}
          sessions={sessions}
          activeSessionId={activeSessionId}
          onSelectSession={(id) => {
            setActiveSessionId(id);
            setCurrentScores(['', '', '', '']);
          }}
          onCreateSession={handleCreateSession}
          onRenameSession={handleRenameSession}
          onDeleteSession={handleDeleteSession}
          onImportBackup={handleImportBackup}
          syncCode={syncCode}
          syncStatus={syncStatus}
          syncError={syncError}
          lastSyncedAt={lastSyncedAt}
          onSwitchRoom={handleSwitchRoom}
          onSyncNow={() => syncWithCloud(syncCode, 'push')}
        />

        {/* Reset Confirmation Modal */}
        <AnimatePresence>
          {showResetConfirm && (
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-white p-6 rounded-2xl shadow-2xl max-w-sm w-full space-y-4"
              >
                <div className="flex items-center gap-3 text-red-600">
                  <AlertCircle size={24} />
                  <h3 className="text-lg font-bold">{t.reset}</h3>
                </div>
                <p className="text-gray-600">{t.resetConfirm}</p>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowResetConfirm(false)}
                    className="flex-1 py-2 bg-gray-100 text-gray-600 rounded-lg font-bold hover:bg-gray-200 transition-all"
                  >
                    {t.cancelEdit}
                  </button>
                  <button
                    onClick={handleReset}
                    className="flex-1 py-2 bg-red-600 text-white rounded-lg font-bold hover:bg-red-700 transition-all"
                  >
                    {t.reset}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Delete Round Confirmation Modal */}
        <AnimatePresence>
          {roundToDelete && (
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-white p-6 rounded-2xl shadow-2xl max-w-sm w-full space-y-4"
              >
                <div className="flex items-center gap-3 text-red-600">
                  <AlertCircle size={24} />
                  <h3 className="text-lg font-bold">{lang === 'zh' ? '確認刪除' : 'Delete Round'}</h3>
                </div>
                <p className="text-gray-600 text-sm">{t.deleteRoundConfirm}</p>
                
                {/* Preview of the round to delete */}
                <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 text-xs text-gray-500 space-y-2">
                  <div className="font-bold text-gray-700">
                    #{rounds.length - rounds.findIndex(r => r.id === roundToDelete.id)} (
                    {new Date(roundToDelete.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    )
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {roundToDelete.scores.map((score, sIdx) => (
                      <div key={sIdx} className="flex flex-col">
                        <span className="font-semibold text-gray-400 truncate">{players[sIdx].name}</span>
                        <span className={`font-bold ${score > 0 ? 'text-emerald-600' : score < 0 ? 'text-rose-600' : 'text-gray-400'}`}>
                          {score > 0 ? `+${score}` : score}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex gap-3 mt-4">
                  <button
                    onClick={() => setRoundToDelete(null)}
                    className="flex-1 py-2 bg-gray-100 text-gray-600 rounded-lg font-bold hover:bg-gray-200 transition-all text-sm cursor-pointer"
                  >
                    {t.cancelEdit}
                  </button>
                  <button
                    onClick={() => handleDeleteRound(roundToDelete.id)}
                    className="flex-1 py-2 bg-red-600 text-white rounded-lg font-bold hover:bg-red-700 transition-all text-sm cursor-pointer"
                  >
                    {lang === 'zh' ? '刪除' : 'Delete'}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Share Modal */}
        <AnimatePresence>
          {showShareModal && (
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-white p-6 rounded-2xl shadow-2xl max-w-md w-full space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3 text-amber-500">
                    <Share2 size={24} />
                    <h3 className="text-lg font-bold">{t.shareGame}</h3>
                  </div>
                  <button
                    onClick={() => setShowShareModal(false)}
                    className="text-gray-400 hover:text-gray-600 text-sm font-bold p-1 hover:bg-gray-100 rounded-full w-8 h-8 flex items-center justify-center cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
                
                <p className="text-gray-500 text-xs">{t.qrCodeTip}</p>

                {/* QR Code Container */}
                <div className="flex flex-col items-center justify-center py-4 bg-gray-50 rounded-2xl border border-gray-100">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(shareUrl)}`}
                    alt="Share QR Code"
                    className="w-48 h-48 bg-white p-2 rounded-xl shadow-sm border border-gray-100"
                    referrerPolicy="no-referrer"
                  />
                  <span className="text-[10px] text-gray-400 mt-2">Scan with camera to open</span>
                </div>

                <div className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={shareUrl}
                      onClick={(e) => (e.target as HTMLInputElement).select()}
                      className="flex-grow px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs outline-none select-all text-gray-600 truncate font-mono"
                    />
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(shareUrl);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                      className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {copied ? <Check size={16} /> : null}
                      {copied ? '已複製' : '複製連結'}
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Pending Import Modal */}
        <AnimatePresence>
          {pendingImport && (
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-white p-6 rounded-2xl shadow-2xl max-w-md w-full space-y-4"
              >
                <div className="flex items-center gap-3 text-amber-500">
                  <Share2 size={24} />
                  <h3 className="text-lg font-bold">{t.shareGame}</h3>
                </div>
                <p className="text-gray-600 text-sm">{t.shareConfirm}</p>
                
                {/* Preview of the imported data */}
                <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 text-xs text-gray-500 space-y-1">
                  <div><strong>{t.player}:</strong> {pendingImport.players.map((p: Player) => p.name).join(', ')}</div>
                  <div><strong>{t.history}:</strong> {pendingImport.rounds.length} {lang === 'zh' ? '局紀錄' : 'rounds'}</div>
                  {pendingImport.chipValue && <div><strong>{t.chipValue}</strong> ${pendingImport.chipValue}</div>}
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      setPendingImport(null);
                      window.history.replaceState({}, document.title, window.location.pathname);
                    }}
                    className="flex-1 py-2 bg-gray-100 text-gray-600 rounded-lg font-bold hover:bg-gray-200 transition-all text-sm cursor-pointer"
                  >
                    {t.ignoreShare}
                  </button>
                  <button
                    onClick={() => {
                      setPlayers(pendingImport.players);
                      setRounds(pendingImport.rounds);
                      if (pendingImport.chipValue) setChipValue(pendingImport.chipValue);
                      if (pendingImport.mode) setMode(pendingImport.mode);
                      setPendingImport(null);
                      window.history.replaceState({}, document.title, window.location.pathname);
                    }}
                    className="flex-1 py-2 bg-amber-500 text-white rounded-lg font-bold hover:bg-amber-600 transition-all text-sm cursor-pointer"
                  >
                    {t.loadShare}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Edit Round Modal */}
        <AnimatePresence>
          {editingRound && (
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-white p-6 rounded-2xl shadow-2xl max-w-md w-full space-y-4"
              >
                <div className="flex items-center gap-3 text-amber-500">
                  <Edit2 size={24} />
                  <h3 className="text-lg font-bold">
                    {t.editRound} (#{rounds.length - rounds.findIndex(r => r.id === editingRound.id)})
                  </h3>
                </div>

                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    {players.map((player, idx) => (
                      <div key={idx} className="space-y-1">
                        <label className="text-xs font-bold text-gray-400 block truncate">{player.name}</label>
                        <input
                          type="text"
                          value={editingScores[idx]}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '' || val === '-' || !isNaN(Number(val))) {
                              const next = [...editingScores];
                              next[idx] = val;
                              setEditingScores(next);
                            }
                          }}
                          placeholder="0"
                          className="w-full px-3 py-2 border border-gray-200 rounded-xl font-bold text-center text-lg outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between px-1">
                    <span className={`text-xs font-semibold ${isEditingValid ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {isEditingValid ? t.balanceZero : t.balanceAlert}
                    </span>
                    <span className={`text-xs font-mono font-bold ${editingSum === 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {t.sum}: {editingSum > 0 ? `+${editingSum}` : editingSum}
                    </span>
                  </div>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={() => setEditingRound(null)}
                    className="flex-1 py-2 bg-gray-100 text-gray-600 rounded-lg font-bold hover:bg-gray-200 transition-all text-sm cursor-pointer"
                  >
                    {t.cancelEdit}
                  </button>
                  <button
                    onClick={handleSaveEditRound}
                    disabled={!isEditingValid}
                    className="flex-1 py-2 bg-amber-500 text-white rounded-lg font-bold hover:bg-amber-600 transition-all text-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {t.saveChanges}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Player Names Editing */}
        <AnimatePresence>
          {isEditingNames && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 grid grid-cols-1 md:grid-cols-4 gap-4">
                {tempNames.map((name, idx) => (
                  <div key={idx} className="space-y-1">
                    <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{t.player} {idx + 1}</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => {
                        const next = [...tempNames];
                        next[idx] = e.target.value;
                        setTempNames(next);
                      }}
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none transition-all"
                      placeholder={`${t.player} ${idx + 1}`}
                    />
                  </div>
                ))}
                <div className="md:col-span-4 flex justify-end mt-2">
                  <button
                    onClick={handleSaveNames}
                    className="px-6 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors font-medium shadow-sm cursor-pointer"
                  >
                    {t.saveNames}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Live Last Updated & Sync Status Bar */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-white rounded-xl border border-gray-200/80 shadow-xs text-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-gray-600">
              <span className="flex items-center gap-1.5 font-bold">
                <span
                  className={`w-2 h-2 rounded-full ${
                    syncStatus === 'synced'
                      ? 'bg-emerald-500'
                      : syncStatus === 'syncing'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-rose-500'
                  }`}
                />
                {syncStatus === 'synced'
                  ? lang === 'zh' ? '雲端已同步' : 'Synced'
                  : syncStatus === 'syncing'
                  ? lang === 'zh' ? '同步中...' : 'Syncing...'
                  : lang === 'zh' ? '連線異常' : 'Sync Error'}
              </span>
              <span className="flex items-center gap-1 text-gray-500">
                <Clock size={13} className="text-amber-500" />
                {lang === 'zh' ? '最後更新：' : 'Last updated: '}
                <strong className="text-gray-800 font-mono">
                  {new Date(activeSession.updatedAt || activeSession.createdAt).toLocaleString([], {
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </strong>
                <span className="text-gray-400">
                  ({formatRelativeTime(activeSession.updatedAt || activeSession.createdAt)})
                </span>
              </span>
              {activeSession.lastUpdatedBy && (
                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-bold">
                  {lang === 'zh'
                    ? `由 ${activeSession.lastUpdatedBy} 更新`
                    : `by ${activeSession.lastUpdatedBy}`}
                </span>
              )}
            </div>
            <button
              onClick={() => {
                lastActivityRef.current = Date.now();
                syncWithCloud(syncCode, 'pull');
              }}
              disabled={syncStatus === 'syncing'}
              className="flex items-center gap-1 px-2.5 py-1 bg-gray-50 hover:bg-amber-50 hover:text-amber-700 text-gray-600 border border-gray-200 rounded-lg font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={12} className={syncStatus === 'syncing' ? 'animate-spin' : ''} />
              {lang === 'zh' ? '立即刷新' : 'Refresh'}
            </button>
          </div>

          {!authUser && syncCode === DEFAULT_SYNC_CODE && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-amber-50/70 border border-amber-200/70 rounded-xl text-xs text-amber-800">
              <span>
                {lang === 'zh'
                  ? '提示：未登入的公共主牌桌紀錄將保留 7 天後自動清理；登入帳號即可永久保存所有場次與戰績。'
                  : 'Note: Guest main table records auto-clear after 7 days. Sign in to keep all sessions & career stats permanently.'}
              </span>
              <button
                onClick={() => setShowAuthModal(true)}
                className="font-bold text-amber-700 underline hover:text-amber-900 whitespace-nowrap cursor-pointer"
              >
                {lang === 'zh' ? '立即登入 / 註冊' : 'Sign In / Register'}
              </button>
            </div>
          )}
        </div>

        {/* Summary Cards */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {players.map((player, idx) => (
            <div key={idx} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col items-center justify-center text-center space-y-1">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">{player.name}</span>
              <span className={`text-2xl font-black ${totalScores[idx] > 0 ? 'text-emerald-600' : totalScores[idx] < 0 ? 'text-rose-600' : 'text-gray-400'}`}>
                {totalScores[idx] > 0 ? `+${totalScores[idx]}` : totalScores[idx]}
              </span>
            </div>
          ))}
        </section>

        {/* Mode Switcher */}
        <div className="flex bg-gray-100 p-1 rounded-xl w-fit mx-auto">
          <button
            onClick={() => setMode('manual')}
            className={`px-4 sm:px-6 py-2 rounded-lg text-sm font-bold transition-all cursor-pointer ${mode === 'manual' ? 'bg-white shadow-sm text-amber-600' : 'text-gray-500 hover:text-gray-700'}`}
          >
            {t.modeManual}
          </button>
          <button
            onClick={() => setMode('hk')}
            className={`px-4 sm:px-6 py-2 rounded-lg text-sm font-bold transition-all cursor-pointer ${mode === 'hk' ? 'bg-white shadow-sm text-amber-600' : 'text-gray-500 hover:text-gray-700'}`}
          >
            {t.modeHk}
          </button>
          <button
            onClick={() => setMode('red-zhong')}
            className={`px-4 sm:px-6 py-2 rounded-lg text-sm font-bold transition-all cursor-pointer ${mode === 'red-zhong' ? 'bg-white shadow-sm text-amber-600' : 'text-gray-500 hover:text-gray-700'}`}
          >
            {t.modeRedZhong}
          </button>
        </div>

        {/* Input Form / HK Calculator / Red Zhong Calculator */}
        <section className="bg-white p-6 rounded-2xl shadow-md border border-gray-100 space-y-6">
          {mode === 'manual' ? (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <Plus className="text-amber-500" />
                  {t.addRound}
                </h2>
                <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium ${currentSum === 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                  {currentSum === 0 ? (
                    <>{t.balanceZero}</>
                  ) : (
                    <>
                      <AlertCircle size={14} />
                      {t.sum}: {currentSum > 0 ? `+${currentSum}` : currentSum}
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {players.map((player, idx) => (
                  <div key={idx} className="space-y-2">
                    <label className="text-sm font-medium text-gray-600 truncate block">{player.name}</label>
                    <input
                      type="text"
                      value={currentScores[idx]}
                      onChange={(e) => {
                        const val = e.target.value;
                        // Allow empty, single minus, or valid number
                        if (val === '' || val === '-' || !isNaN(Number(val))) {
                          const next = [...currentScores];
                          next[idx] = val;
                          setCurrentScores(next);
                        }
                      }}
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 outline-none transition-all text-lg font-semibold text-center"
                      placeholder="0"
                    />
                  </div>
                ))}
              </div>

              <button
                onClick={handleAddRound}
                disabled={!isValid}
                className={`w-full py-4 rounded-xl font-bold text-lg shadow-lg transition-all flex items-center justify-center gap-2 ${
                  isValid 
                    ? 'bg-amber-500 text-white hover:bg-amber-600 active:scale-[0.98] cursor-pointer' 
                    : 'bg-gray-100 text-gray-400 cursor-not-allowed shadow-none'
                }`}
              >
                <Plus size={24} />
                {t.recordRound}
              </button>
            </>
          ) : mode === 'hk' ? (
            <HongKongCalculator
              lang={lang}
              players={players}
              scale={hkScale}
              onScaleChange={setHkScale}
              maxFan={hkMaxFan}
              onMaxFanChange={setHkMaxFan}
              tenFanBase={hkTenFanBase}
              onTenFanBaseChange={setHkTenFanBase}
              discardRule={hkDiscardRule}
              onDiscardRuleChange={setHkDiscardRule}
              onRecordRound={handleAddHkRound}
            />
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <Trophy className="text-amber-500" />
                  {t.modeRedZhong}
                </h2>
              </div>

              <div className="space-y-4">
                {/* Winner Selection */}
                <div className="space-y-2">
                  <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">{t.winner}</label>
                  <div className="grid grid-cols-4 gap-2">
                    {players.map((p, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          setRzWinner(idx);
                          if (rzDiscarder === idx) setRzDiscarder((idx + 1) % 4);
                        }}
                        className={`py-3 rounded-xl font-bold transition-all border-2 ${rzWinner === idx ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-gray-600 border-gray-100 hover:border-amber-200'}`}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Action Selection */}
                <div className="space-y-2">
                  <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">{t.action}</label>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setRzAction('win')}
                      className={`flex-1 py-3 rounded-xl font-bold transition-all border-2 ${rzAction === 'win' ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-gray-600 border-gray-100 hover:border-amber-200'}`}
                    >
                      {t.selfDrawn}
                    </button>
                    <button
                      onClick={() => setRzAction('kong')}
                      className={`flex-1 py-3 rounded-xl font-bold transition-all border-2 ${rzAction === 'kong' ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-gray-600 border-gray-100 hover:border-amber-200'}`}
                    >
                      {t.kong}
                    </button>
                  </div>
                </div>

                {/* Birds Drawn */}
                {rzAction === 'win' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">{t.birds}</label>
                      <span className="min-w-9 rounded-full bg-amber-100 px-3 py-1 text-center text-sm font-bold text-amber-700">{rzBirds}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="8"
                      step="1"
                      value={rzBirds}
                      onChange={(e) => setRzBirds(Number(e.target.value))}
                      className="w-full accent-amber-500"
                      aria-label={t.birds}
                    />
                    <div className="flex justify-between px-0.5 text-xs font-medium text-gray-400">
                      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((count) => <span key={count}>{count}</span>)}
                    </div>
                  </div>
                )}

                {/* Red Zhong Counts for each player (Win only; Kongs do not multiply) */}
                {rzAction === 'win' ? (
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">{t.redZhongDouble}</label>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {players.map((p, idx) => (
                        <div key={idx} className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-100">
                          <span className="text-xs font-bold text-gray-600 truncate mr-2">{p.name}</span>
                          <div className="flex gap-1">
                            {[0, 1, 2, 3, 4].map((count) => (
                              <button
                                key={count}
                                onClick={() => {
                                  const next = [...rzPlayerRedZhongs];
                                  next[idx] = count;
                                  setRzPlayerRedZhongs(next);
                                }}
                                className={`w-10 h-8 rounded-lg text-xs font-bold transition-all border-2 cursor-pointer ${rzPlayerRedZhongs[idx] === count ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-gray-500 border-gray-100 hover:border-amber-200'}`}
                              >
                                {count}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="px-3.5 py-2.5 bg-gray-50 border border-gray-100 rounded-xl text-xs text-gray-500">
                    {t.kongNoRzTip}
                  </div>
                )}

                {rzAction === 'win' ? (
                  <div className="space-y-6">
                    {/* Kong Bloom Toggle */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between p-4 bg-rose-50 rounded-xl border border-rose-100">
                        <div className="flex flex-col">
                          <span className="font-bold text-rose-800">{t.kongBloom}</span>
                          <span className="text-[10px] text-rose-600 opacity-70">If win after Kong, discarder pays all x3</span>
                        </div>
                        <button
                          onClick={() => setRzIsKongBloom(!rzIsKongBloom)}
                          className={`w-12 h-6 rounded-full transition-all relative ${rzIsKongBloom ? 'bg-rose-500' : 'bg-gray-300'}`}
                        >
                          <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${rzIsKongBloom ? 'left-7' : 'left-1'}`} />
                        </button>
                      </div>

                      {rzIsKongBloom && (
                        <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
                          <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">{t.discarder}</label>
                          <div className="grid grid-cols-4 gap-2">
                            {players.map((p, idx) => (
                              <button
                                key={idx}
                                disabled={idx === rzWinner}
                                onClick={() => setRzDiscarder(idx)}
                                className={`py-2 rounded-lg text-xs font-bold transition-all border-2 ${rzDiscarder === idx ? 'bg-rose-500 text-white border-rose-500' : 'bg-white text-gray-600 border-gray-100 hover:border-rose-200 disabled:opacity-30 disabled:cursor-not-allowed'}`}
                              >
                                {p.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Kong Type */}
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">{t.kongType}</label>
                      <div className="grid grid-cols-3 gap-2">
                        {(['dark', 'exposed', 'add'] as const).map((type) => (
                          <button
                            key={type}
                            onClick={() => setRzKongType(type)}
                            className={`py-2 rounded-lg text-xs font-bold transition-all border-2 ${rzKongType === type ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-gray-600 border-gray-100 hover:border-amber-200'}`}
                          >
                            {type === 'dark' ? t.kongDark : type === 'exposed' ? t.kongExposed : t.kongAdd}
                          </button>
                        ))}
                      </div>
                    </div>
                    {/* Discarder (for exposed kong) */}
                    {rzKongType === 'exposed' && (
                      <div className="space-y-2">
                        <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">{t.discarder}</label>
                        <div className="grid grid-cols-4 gap-2">
                          {players.map((p, idx) => (
                            <button
                              key={idx}
                              disabled={idx === rzWinner}
                              onClick={() => setRzDiscarder(idx)}
                              className={`py-2 rounded-lg text-xs font-bold transition-all border-2 ${rzDiscarder === idx ? 'bg-rose-500 text-white border-rose-500' : 'bg-white text-gray-600 border-gray-100 hover:border-rose-200 disabled:opacity-30 disabled:cursor-not-allowed'}`}
                            >
                              {p.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Live Score Preview for Red Zhong */}
                <div className="bg-amber-50/60 border border-amber-200/70 rounded-2xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-800 uppercase tracking-wider">
                      {t.previewScores}
                    </span>
                    <span className="text-[11px] font-semibold text-amber-700">
                      {buildRedZhongNote()}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {players.map((p, idx) => {
                      const val = rzPreviewScores[idx];
                      return (
                        <div key={idx} className="bg-white rounded-xl py-2 px-1 border border-amber-100">
                          <div className="text-[11px] font-bold text-gray-400 truncate">{p.name}</div>
                          <div className={`text-base font-black ${val > 0 ? 'text-emerald-600' : val < 0 ? 'text-rose-600' : 'text-gray-400'}`}>
                            {val > 0 ? `+${val}` : val}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <button
                  onClick={handleAddRedZhongRound}
                  className="w-full py-4 bg-amber-500 text-white rounded-xl font-bold text-lg shadow-lg hover:bg-amber-600 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus size={24} />
                  {t.confirmRecord}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* History */}
        <section className="space-y-4">
          <div className="flex items-center justify-between px-2">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <History className="text-amber-500" />
              {t.history}
              <span className="text-xs font-normal text-gray-400 ml-2 bg-gray-100 px-2 py-0.5 rounded-full">
                {rounds.length}
              </span>
            </h2>
            <button
              onClick={() => setIsHistoryExpanded(!isHistoryExpanded)}
              className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-400"
            >
              {isHistoryExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
            </button>
          </div>
          
          <AnimatePresence>
            {isHistoryExpanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
                  {rounds.length === 0 ? (
                    <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-gray-300 text-gray-400">
                      {t.noHistory}
                    </div>
                  ) : (
                    <AnimatePresence initial={false}>
                      {rounds.map((round, rIdx) => (
                        <motion.div
                          key={round.id}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: -50 }}
                          className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4 group"
                        >
                          <div className="flex-shrink-0 flex flex-col items-center justify-center w-12 h-12 bg-gray-50 rounded-full">
                            <span className="text-[10px] font-bold text-gray-400">#{rounds.length - rIdx}</span>
                            <span className="text-[8px] text-gray-400">{new Date(round.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                          <div className="flex-grow min-w-0 space-y-1.5">
                            {round.note && (
                              <div className="flex items-center">
                                <span className="inline-block text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-100 px-2 py-0.5 rounded-full truncate max-w-full">
                                  {round.note}
                                </span>
                              </div>
                            )}
                            <div className="grid grid-cols-4 gap-2">
                              {round.scores.map((score, sIdx) => (
                                <div key={sIdx} className="flex flex-col items-center">
                                  <span className="text-[10px] text-gray-400 uppercase font-bold truncate w-full text-center">{players[sIdx].name}</span>
                                  <span className={`font-bold ${score > 0 ? 'text-emerald-600' : score < 0 ? 'text-rose-600' : 'text-gray-400'}`}>
                                    {score > 0 ? `+${score}` : score}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div className="flex gap-1">
                            <button
                              onClick={() => handleStartEditRound(round)}
                              className="p-2 text-gray-400 hover:text-amber-500 transition-colors cursor-pointer"
                              title={t.editRound}
                            >
                              <Edit2 size={18} />
                            </button>
                            <button
                              onClick={() => setRoundToDelete(round)}
                              className="p-2 text-gray-400 hover:text-rose-500 transition-colors cursor-pointer"
                              title={t.reset}
                            >
                              <Trash2 size={18} />
                            </button>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Report / Analytics Section */}
        <section className="bg-white p-6 rounded-2xl shadow-md border border-gray-100 space-y-6">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <TrendingUp className="text-amber-500" />
            {t.report}
          </h2>

          {rounds.length === 0 ? (
            <div className="text-center py-12 bg-gray-50 rounded-2xl border border-dashed border-gray-200 text-gray-400 italic">
              {t.noDataToAnalyze}
            </div>
          ) : (
            <div className="space-y-6">
              {/* Line Chart */}
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider">{t.trendChart}</h3>
                <div className="h-[300px] w-full bg-gray-50 p-4 rounded-xl border border-gray-100">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis dataKey="name" stroke="#9ca3af" fontSize={11} />
                      <YAxis stroke="#9ca3af" fontSize={11} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e5e7eb', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                        labelClassName="font-bold text-gray-700 text-xs"
                      />
                      <Legend verticalAlign="top" height={36} iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                      {players.map((player, idx) => (
                        <Line
                          key={idx}
                          type="monotone"
                          dataKey={player.name}
                          stroke={PLAYER_COLORS[idx % PLAYER_COLORS.length]}
                          strokeWidth={2.5}
                          activeDot={{ r: 6 }}
                          dot={{ r: 3 }}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Round Timeline table */}
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider">{t.roundTimeline}</h3>
                <div className="overflow-x-auto rounded-xl border border-gray-200">
                  <table className="min-w-full divide-y divide-gray-200 text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-bold text-gray-400 uppercase tracking-wider w-16">{lang === 'zh' ? '局數' : 'Round'}</th>
                        {players.map((player, idx) => (
                          <th key={idx} className="px-4 py-3 text-center text-xs font-bold text-gray-400 uppercase tracking-wider">
                            <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ backgroundColor: PLAYER_COLORS[idx % PLAYER_COLORS.length] }}></span>
                            {player.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {(() => {
                        const cumulativeAtRound: number[][] = [];
                        const running = players.map(() => 0);
                        for (let i = rounds.length - 1; i >= 0; i--) {
                          const round = rounds[i];
                          round.scores.forEach((score, sIdx) => {
                            running[sIdx] += score;
                          });
                          cumulativeAtRound.push([...running]);
                        }
                        cumulativeAtRound.reverse();

                        return rounds.map((round, rIdx) => {
                          const roundNumber = rounds.length - rIdx;
                          return (
                            <tr key={round.id} className="hover:bg-gray-50/50 transition-colors">
                              <td className="px-4 py-3 font-bold text-gray-500 whitespace-nowrap text-xs">#{roundNumber}</td>
                              {round.scores.map((score, sIdx) => {
                                const cum = cumulativeAtRound[rIdx][sIdx];
                                return (
                                  <td key={sIdx} className="px-4 py-3 text-center whitespace-nowrap">
                                    <div className="flex flex-col items-center">
                                      <span className={`font-bold ${score > 0 ? 'text-emerald-600' : score < 0 ? 'text-rose-600' : 'text-gray-400'}`}>
                                        {score > 0 ? `+${score}` : score}
                                      </span>
                                      <span className="text-[10px] text-gray-400 mt-0.5">
                                        {lang === 'zh' ? '累計' : 'Cum'}: {cum > 0 ? `+${cum}` : cum}
                                      </span>
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Final Settlement Section */}
        <section className="bg-white p-6 rounded-2xl shadow-md border border-gray-100 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Coins className="text-amber-500" />
              {t.finalSettlement}
            </h2>
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-500">{t.chipValue}</span>
              <input
                type="number"
                value={chipValue}
                onChange={(e) => setChipValue(Number(e.target.value))}
                className="w-20 px-2 py-1 border border-gray-200 rounded-lg text-center font-bold outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Money Summary */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider">{t.settlementAmount}</h3>
              <div className="space-y-2">
                {players.map((player, idx) => (
                  <div key={idx} className="flex justify-between items-center p-3 bg-gray-50 rounded-xl">
                    <span className="font-medium">{player.name}</span>
                    <span className={`font-bold ${totalScores[idx] > 0 ? 'text-emerald-600' : totalScores[idx] < 0 ? 'text-rose-600' : 'text-gray-400'}`}>
                      ${(totalScores[idx] * chipValue).toFixed(1)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Payment Instructions */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider">{t.paymentAdvice}</h3>
              <div className="space-y-2">
                {payments.length === 0 ? (
                  <div className="p-4 text-center text-gray-400 bg-gray-50 rounded-xl italic">
                    {t.noPayment}
                  </div>
                ) : (
                  payments.map((p, idx) => (
                    <div key={idx} className="flex items-center justify-between p-3 bg-amber-50 border border-amber-100 rounded-xl">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-rose-600">{p.from}</span>
                        <ArrowRight size={14} className="text-gray-400" />
                        <span className="font-bold text-emerald-600">{p.to}</span>
                      </div>
                      <span className="font-black text-amber-700">${p.amount.toFixed(1)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      <footer className="mt-12 text-center text-gray-400 text-xs pb-8">
        {t.footer}
      </footer>
    </div>
  );
}
