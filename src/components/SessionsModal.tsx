import React, { useState, useMemo, useRef } from 'react';
import {
  X,
  FolderOpen,
  Trophy,
  Cloud,
  CloudOff,
  Plus,
  Trash2,
  Edit2,
  Check,
  RefreshCw,
  Download,
  Upload,
  Sparkles,
  Copy,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { AppMode, Language } from '../utils/mahjong';
import {
  computeCareerStats,
  generateRandomSyncCode,
  getSessionTotals,
  normalizeSyncCode,
  type GameSession,
} from '../utils/sessions';

export type SyncStatus = 'offline' | 'syncing' | 'synced' | 'error';

interface SessionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  sessions: GameSession[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onCreateSession: (title?: string) => void;
  onRenameSession: (id: string, title: string) => void;
  onDeleteSession: (id: string) => void;
  onImportBackup: (imported: GameSession[]) => void;
  syncCode: string;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: number | null;
  onConnectSync: (code: string) => Promise<void>;
  onDisconnectSync: () => void;
  onSyncNow: () => Promise<void>;
}

type ModalTab = 'sessions' | 'stats' | 'sync';

export const SessionsModal: React.FC<SessionsModalProps> = ({
  isOpen,
  onClose,
  lang,
  sessions,
  activeSessionId,
  onSelectSession,
  onCreateSession,
  onRenameSession,
  onDeleteSession,
  onImportBackup,
  syncCode,
  syncStatus,
  syncError,
  lastSyncedAt,
  onConnectSync,
  onDisconnectSync,
  onSyncNow,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('sessions');
  const [newTitle, setNewTitle] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Career Stats Filter
  const [modeFilter, setModeFilter] = useState<'all' | AppMode>('all');

  // Cloud Sync UI State
  const [codeInput, setCodeInput] = useState(syncCode || '');
  const [copiedSyncLink, setCopiedSyncLink] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const careerStats = useMemo(
    () => computeCareerStats(sessions, modeFilter),
    [sessions, modeFilter]
  );

  const filteredSessionsCount = useMemo(
    () =>
      sessions.filter(
        (s) => s.rounds.length > 0 && (modeFilter === 'all' || s.mode === modeFilter)
      ).length,
    [sessions, modeFilter]
  );

  const modeLabel = (m: AppMode) => {
    if (m === 'hk') return lang === 'zh' ? '香港牌' : 'HK';
    if (m === 'red-zhong') return lang === 'zh' ? '紅中' : 'Red Zhong';
    return lang === 'zh' ? '手動' : 'Manual';
  };

  const formatMoney = (val: number) => {
    const fixed = Number.isInteger(val) ? val.toString() : val.toFixed(1);
    return val > 0 ? `+$${fixed}` : val < 0 ? `-$${Math.abs(Number(fixed))}` : `$0`;
  };

  const handleCreate = () => {
    onCreateSession(newTitle.trim() || undefined);
    setNewTitle('');
    onClose();
  };

  const handleStartRename = (session: GameSession) => {
    setEditingId(session.id);
    setEditingTitle(session.title);
  };

  const handleSaveRename = (id: string) => {
    if (editingTitle.trim()) {
      onRenameSession(id, editingTitle.trim());
    }
    setEditingId(null);
  };

  const handleExportJson = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      sessions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `mahjong-sessions-${dateStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice(
      lang === 'zh' ? `已匯出 ${sessions.length} 個場次備份檔！` : `Exported ${sessions.length} sessions!`
    );
    setTimeout(() => setBackupNotice(null), 3000);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : parsed?.sessions;
      if (!Array.isArray(list) || list.length === 0) {
        setBackupNotice(
          lang === 'zh' ? '檔案格式不正確或沒有場次資料。' : 'Invalid backup file or no sessions found.'
        );
        return;
      }
      onImportBackup(list as GameSession[]);
      setBackupNotice(
        lang === 'zh'
          ? `已成功匯入並合併 ${list.length} 個場次！`
          : `Successfully imported and merged ${list.length} sessions!`
      );
      setTimeout(() => setBackupNotice(null), 3500);
    } catch {
      setBackupNotice(lang === 'zh' ? '無法讀取 JSON 備份檔。' : 'Could not parse JSON backup file.');
    }
    e.target.value = '';
  };

  const syncShareUrl =
    typeof window !== 'undefined' && syncCode
      ? `${window.location.origin}${window.location.pathname}?sync=${encodeURIComponent(syncCode)}`
      : '';

  const handleConnectSubmit = async () => {
    const normalized = normalizeSyncCode(codeInput);
    if (normalized.length < 3) return;
    setCodeInput(normalized);
    await onConnectSync(normalized);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <div className="flex items-center gap-2.5">
                <FolderOpen className="text-amber-500" size={22} />
                <h3 className="text-lg font-bold text-gray-900">
                  {lang === 'zh' ? '場次管理與雲端同步' : 'Sessions & Cloud Sync'}
                </h3>
              </div>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600 p-1.5 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-gray-100 px-6 bg-gray-50/70">
              {([
                {
                  id: 'sessions',
                  icon: FolderOpen,
                  zh: `場次清單 (${sessions.length})`,
                  en: `Sessions (${sessions.length})`,
                },
                {
                  id: 'stats',
                  icon: Trophy,
                  zh: '跨場總戰績',
                  en: 'Career Stats',
                },
                {
                  id: 'sync',
                  icon: syncCode ? Cloud : CloudOff,
                  zh: '雲端同步與備份',
                  en: 'Cloud Sync',
                },
              ] as const).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-1.5 px-4 py-3 text-xs sm:text-sm font-bold border-b-2 transition-all cursor-pointer ${
                      active
                        ? 'border-amber-500 text-amber-600'
                        : 'border-transparent text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    <Icon size={16} />
                    <span>{lang === 'zh' ? tab.zh : tab.en}</span>
                    {tab.id === 'sync' && syncCode && (
                      <span
                        className={`w-2 h-2 rounded-full ${
                          syncStatus === 'synced'
                            ? 'bg-emerald-500'
                            : syncStatus === 'syncing'
                            ? 'bg-amber-400 animate-pulse'
                            : 'bg-rose-500'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-5">
              {/* TAB 1: SESSIONS LIST */}
              {activeTab === 'sessions' && (
                <div className="space-y-4">
                  {/* New Session Bar */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCreate();
                      }}
                      placeholder={
                        lang === 'zh'
                          ? '新場次名稱（留空自動用今日日期）'
                          : 'New session name (leave blank for today)'
                      }
                      className="flex-1 px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:bg-white focus:ring-2 focus:ring-amber-500"
                    />
                    <button
                      onClick={handleCreate}
                      className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold text-sm flex items-center gap-1.5 whitespace-nowrap shadow-sm transition-colors cursor-pointer"
                    >
                      <Plus size={18} />
                      {lang === 'zh' ? '開新場' : 'New'}
                    </button>
                  </div>

                  {/* Session Cards */}
                  <div className="space-y-2.5">
                    {sessions.map((session) => {
                      const isActive = session.id === activeSessionId;
                      const totals = getSessionTotals(session);
                      const isEditing = editingId === session.id;
                      const isConfirmDelete = confirmDeleteId === session.id;

                      return (
                        <div
                          key={session.id}
                          className={`p-4 rounded-2xl border transition-all space-y-2.5 ${
                            isActive
                              ? 'bg-amber-50/60 border-amber-300 shadow-sm'
                              : 'bg-white border-gray-100 hover:border-gray-200'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div
                              className="flex-1 min-w-0 cursor-pointer"
                              onClick={() => {
                                if (!isEditing) {
                                  onSelectSession(session.id);
                                  onClose();
                                }
                              }}
                            >
                              {isEditing ? (
                                <div
                                  className="flex items-center gap-1.5"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <input
                                    type="text"
                                    value={editingTitle}
                                    onChange={(e) => setEditingTitle(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') handleSaveRename(session.id);
                                      if (e.key === 'Escape') setEditingId(null);
                                    }}
                                    autoFocus
                                    className="flex-1 px-2.5 py-1 border border-amber-400 rounded-lg text-sm font-bold outline-none bg-white"
                                  />
                                  <button
                                    onClick={() => handleSaveRename(session.id)}
                                    className="p-1.5 bg-amber-500 text-white rounded-lg cursor-pointer"
                                  >
                                    <Check size={14} />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-gray-900 truncate">
                                    {session.title}
                                  </span>
                                  {isActive && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-white">
                                      {lang === 'zh' ? '目前場次' : 'Active'}
                                    </span>
                                  )}
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                                    {modeLabel(session.mode)}
                                  </span>
                                </div>
                              )}
                              <div className="text-[11px] text-gray-400 mt-0.5">
                                {new Date(session.createdAt).toLocaleDateString()} •{' '}
                                {session.rounds.length} {lang === 'zh' ? '局' : 'rounds'} • $
                                {session.chipValue}/{lang === 'zh' ? '碼' : 'chip'}
                              </div>
                            </div>

                            {/* Actions */}
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <button
                                onClick={() => handleStartRename(session)}
                                className="p-1.5 text-gray-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                                title={lang === 'zh' ? '重新命名' : 'Rename'}
                              >
                                <Edit2 size={15} />
                              </button>
                              {sessions.length > 1 && (
                                <>
                                  {isConfirmDelete ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        onClick={() => {
                                          onDeleteSession(session.id);
                                          setConfirmDeleteId(null);
                                        }}
                                        className="px-2 py-1 bg-rose-600 text-white text-[11px] font-bold rounded-lg cursor-pointer"
                                      >
                                        {lang === 'zh' ? '確認刪除' : 'Confirm'}
                                      </button>
                                      <button
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="px-2 py-1 bg-gray-100 text-gray-600 text-[11px] font-bold rounded-lg cursor-pointer"
                                      >
                                        {lang === 'zh' ? '取消' : 'Cancel'}
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      onClick={() => setConfirmDeleteId(session.id)}
                                      className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                      title={lang === 'zh' ? '刪除場次' : 'Delete session'}
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>

                          {/* Mini 4-player net money preview */}
                          <div
                            className="grid grid-cols-4 gap-1.5 cursor-pointer"
                            onClick={() => {
                              if (!isEditing) {
                                onSelectSession(session.id);
                                onClose();
                              }
                            }}
                          >
                            {session.players.map((p, idx) => {
                              const money = totals[idx] * session.chipValue;
                              return (
                                <div
                                  key={idx}
                                  className="bg-white/80 border border-gray-100 rounded-lg px-2 py-1 text-center"
                                >
                                  <div className="text-[10px] text-gray-400 font-semibold truncate">
                                    {p.name}
                                  </div>
                                  <div
                                    className={`text-xs font-bold ${
                                      money > 0
                                        ? 'text-emerald-600'
                                        : money < 0
                                        ? 'text-rose-600'
                                        : 'text-gray-400'
                                    }`}
                                  >
                                    {formatMoney(money)}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 2: CAREER STATS */}
              {activeTab === 'stats' && (
                <div className="space-y-4">
                  {/* Mode Filter */}
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex gap-1.5 flex-wrap">
                      {([
                        { id: 'all', zh: '全部模式', en: 'All Modes' },
                        { id: 'hk', zh: '香港牌', en: 'HK' },
                        { id: 'red-zhong', zh: '紅中', en: 'Red Zhong' },
                        { id: 'manual', zh: '手動', en: 'Manual' },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          onClick={() => setModeFilter(opt.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                            modeFilter === opt.id
                              ? 'bg-amber-500 text-white border-amber-500'
                              : 'bg-white text-gray-600 border-gray-200 hover:border-amber-200'
                          }`}
                        >
                          {lang === 'zh' ? opt.zh : opt.en}
                        </button>
                      ))}
                    </div>
                    <span className="text-xs text-gray-400 font-semibold">
                      {lang === 'zh'
                        ? `共統計 ${filteredSessionsCount} 個有效場次`
                        : `${filteredSessionsCount} completed sessions`}
                    </span>
                  </div>

                  {careerStats.length === 0 ? (
                    <div className="text-center py-12 bg-gray-50 rounded-2xl border border-dashed border-gray-200 text-gray-400 text-sm">
                      {lang === 'zh'
                        ? '尚無可統計的場次紀錄（場次內至少需有 1 局紀錄）。'
                        : 'No sessions with recorded rounds yet.'}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {careerStats.map((stat, idx) => (
                        <div
                          key={stat.key}
                          className="p-4 bg-white border border-gray-100 rounded-2xl shadow-sm space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black ${
                                  idx === 0
                                    ? 'bg-amber-100 text-amber-700'
                                    : idx === 1
                                    ? 'bg-gray-200 text-gray-700'
                                    : idx === 2
                                    ? 'bg-orange-100 text-orange-700'
                                    : 'bg-gray-100 text-gray-500'
                                }`}
                              >
                                #{idx + 1}
                              </span>
                              <div>
                                <div className="font-bold text-gray-900">{stat.name}</div>
                                <div className="text-[11px] text-gray-400">
                                  {stat.sessionsPlayed} {lang === 'zh' ? '場' : 'sessions'} •{' '}
                                  {lang === 'zh' ? '勝率' : 'Win'}{' '}
                                  {stat.winRate.toFixed(0)}% ({stat.wins}W/{stat.losses}L)
                                </div>
                              </div>
                            </div>
                            <div className="text-right">
                              <div
                                className={`text-lg font-black ${
                                  stat.totalMoney > 0
                                    ? 'text-emerald-600'
                                    : stat.totalMoney < 0
                                    ? 'text-rose-600'
                                    : 'text-gray-400'
                                }`}
                              >
                                {formatMoney(stat.totalMoney)}
                              </div>
                              <div className="text-[11px] text-gray-400 font-semibold">
                                {stat.totalChips > 0 ? `+${stat.totalChips}` : stat.totalChips}{' '}
                                {lang === 'zh' ? '籌碼' : 'chips'}
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-50 text-xs">
                            <div className="bg-emerald-50/60 rounded-xl px-3 py-1.5 flex items-center justify-between">
                              <span className="text-gray-500">
                                {lang === 'zh' ? '單場最高贏' : 'Best Session'}
                              </span>
                              <span className="font-bold text-emerald-700">
                                {formatMoney(stat.bestSessionMoney)}
                              </span>
                            </div>
                            <div className="bg-rose-50/60 rounded-xl px-3 py-1.5 flex items-center justify-between">
                              <span className="text-gray-500">
                                {lang === 'zh' ? '單場最多輸' : 'Worst Session'}
                              </span>
                              <span className="font-bold text-rose-700">
                                {formatMoney(stat.worstSessionMoney)}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: CLOUD SYNC & BACKUP */}
              {activeTab === 'sync' && (
                <div className="space-y-5">
                  {/* Sync Status Banner */}
                  <div
                    className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                      syncCode
                        ? syncStatus === 'error'
                          ? 'bg-rose-50 border-rose-200'
                          : 'bg-emerald-50/70 border-emerald-200'
                        : 'bg-gray-50 border-gray-200'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {syncStatus === 'syncing' ? (
                        <Loader2 size={22} className="text-amber-500 animate-spin flex-shrink-0" />
                      ) : syncCode ? (
                        <Cloud
                          size={22}
                          className={
                            syncStatus === 'error'
                              ? 'text-rose-500 flex-shrink-0'
                              : 'text-emerald-600 flex-shrink-0'
                          }
                        />
                      ) : (
                        <CloudOff size={22} className="text-gray-400 flex-shrink-0" />
                      )}
                      <div>
                        <div className="text-sm font-bold text-gray-900">
                          {syncCode
                            ? lang === 'zh'
                              ? `已連結雲端同步碼：${syncCode}`
                              : `Cloud Sync Active: ${syncCode}`
                            : lang === 'zh'
                            ? '目前為本機離線模式'
                            : 'Local Offline Mode'}
                        </div>
                        <div className="text-xs text-gray-500">
                          {syncCode
                            ? lastSyncedAt
                              ? `${lang === 'zh' ? '上次同步：' : 'Last synced: '}${new Date(
                                  lastSyncedAt
                                ).toLocaleTimeString()}`
                              : lang === 'zh'
                              ? '正在與雲端資料庫同步...'
                              : 'Syncing with cloud database...'
                            : lang === 'zh'
                            ? '輸入同步碼即可跨手機與電腦自動同步所有場次。'
                            : 'Enter a sync code to automatically sync all sessions across devices.'}
                        </div>
                      </div>
                    </div>

                    {syncCode && (
                      <button
                        onClick={() => onSyncNow()}
                        disabled={syncStatus === 'syncing'}
                        className="px-3 py-1.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw
                          size={14}
                          className={syncStatus === 'syncing' ? 'animate-spin' : ''}
                        />
                        {lang === 'zh' ? '立即同步' : 'Sync Now'}
                      </button>
                    )}
                  </div>

                  {syncError && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                      <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
                      <span>{syncError}</span>
                    </div>
                  )}

                  {/* Connect or Connected View */}
                  {!syncCode ? (
                    <div className="space-y-3 bg-white p-4 rounded-2xl border border-gray-100">
                      <label className="text-xs font-bold text-gray-500 uppercase tracking-wider block">
                        {lang === 'zh'
                          ? '輸入或產生同步碼（3–40 字元，英數 / - / _）'
                          : 'Enter or Generate Sync Code (3–40 chars)'}
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={codeInput}
                          onChange={(e) => setCodeInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleConnectSubmit();
                          }}
                          placeholder={lang === 'zh' ? '例如：kakit-mj' : 'e.g. kakit-mj'}
                          className="flex-1 px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-mono outline-none focus:bg-white focus:ring-2 focus:ring-amber-500"
                        />
                        <button
                          onClick={() => setCodeInput(generateRandomSyncCode())}
                          className="px-3 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Sparkles size={14} />
                          {lang === 'zh' ? '隨機產生' : 'Random'}
                        </button>
                      </div>
                      <button
                        onClick={handleConnectSubmit}
                        disabled={normalizeSyncCode(codeInput).length < 3 || syncStatus === 'syncing'}
                        className="w-full py-3 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white rounded-xl font-bold text-sm transition-colors cursor-pointer"
                      >
                        {lang === 'zh' ? '連接雲端並合併同步' : 'Connect & Merge Cloud Data'}
                      </button>
                      <p className="text-[11px] text-gray-400">
                        {lang === 'zh'
                          ? '放心：初次連線會自動合併本機與雲端的場次，不會覆蓋遺失舊紀錄。'
                          : 'Safe merge: connecting merges local and cloud sessions without losing data.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4 bg-white p-4 rounded-2xl border border-gray-100">
                      <div className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                        {lang === 'zh'
                          ? '跨裝置同步連結與 QR Code'
                          : 'Cross-Device Sync Link & QR Code'}
                      </div>
                      <div className="flex flex-col sm:flex-row items-center gap-4">
                        <img
                          src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
                            syncShareUrl
                          )}`}
                          alt="Sync QR Code"
                          className="w-32 h-32 rounded-xl border border-gray-100 bg-white p-1.5 flex-shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        <div className="flex-1 w-full space-y-2.5">
                          <p className="text-xs text-gray-500">
                            {lang === 'zh'
                              ? '用另一支手機掃描 QR Code 或打開連結，即可自動綁定同一組同步碼並同步所有場次。'
                              : 'Scan on another phone or open this link to sync all sessions automatically.'}
                          </p>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              readOnly
                              value={syncShareUrl}
                              onClick={(e) => (e.target as HTMLInputElement).select()}
                              className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono text-gray-600 truncate outline-none"
                            />
                            <button
                              onClick={() => {
                                navigator.clipboard.writeText(syncShareUrl);
                                setCopiedSyncLink(true);
                                setTimeout(() => setCopiedSyncLink(false), 2000);
                              }}
                              className="px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              {copiedSyncLink ? <Check size={14} /> : <Copy size={14} />}
                              {copiedSyncLink
                                ? lang === 'zh' ? '已複製' : 'Copied'
                                : lang === 'zh' ? '複製' : 'Copy'}
                            </button>
                          </div>
                          <button
                            onClick={() => {
                              onDisconnectSync();
                              setCodeInput('');
                            }}
                            className="text-xs font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                          >
                            {lang === 'zh' ? '中斷此裝置的雲端同步（保留本機資料）' : 'Disconnect Cloud Sync (Keep local data)'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Local JSON Backup */}
                  <div className="pt-4 border-t border-gray-100 space-y-3">
                    <div className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                      {lang === 'zh' ? '本機 JSON 備份（選用）' : 'Local JSON Backup (Optional)'}
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      onChange={handleImportFile}
                      className="hidden"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={handleExportJson}
                        className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Download size={15} />
                        {lang === 'zh' ? '匯出全部場次 (.json)' : 'Export Backup (.json)'}
                      </button>
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Upload size={15} />
                        {lang === 'zh' ? '匯入並合併備份檔' : 'Import & Merge (.json)'}
                      </button>
                    </div>
                    {backupNotice && (
                      <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
                        {backupNotice}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
