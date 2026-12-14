import React, { useState } from 'react';
import { X, LogIn, UserPlus, LogOut, AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { Language } from '../utils/mahjong';

export interface AuthUser {
  username: string;
  displayName: string;
  syncCode: string;
}

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  user: AuthUser | null;
  onAuthSuccess: (user: AuthUser, token: string) => void;
  onLogout: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  lang,
  user,
  onAuthSuccess,
  onLogout,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsLoading(true);

    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: mode,
          username: username.trim(),
          password,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const code = data?.error;
        if (code === 'USERNAME_TAKEN') {
          setErrorMsg(lang === 'zh' ? '此帳號名稱已被註冊，請換一個或改用登入。' : 'Username is already taken.');
        } else if (code === 'INVALID_CREDENTIALS') {
          setErrorMsg(lang === 'zh' ? '帳號或密碼錯誤，請再試一次。' : 'Incorrect username or password.');
        } else if (code === 'INVALID_USERNAME') {
          setErrorMsg(lang === 'zh' ? '帳號需為 3–24 個英數字（可含 _ . -）。' : 'Username must be 3–24 chars (letters, numbers, _ . -).');
        } else if (code === 'INVALID_PASSWORD') {
          setErrorMsg(lang === 'zh' ? '密碼至少需要 4 個字元。' : 'Password must be at least 4 characters.');
        } else if (code === 'MISSING_DATABASE_URL') {
          setErrorMsg(lang === 'zh' ? '雲端資料庫尚未連接，請確認 Vercel Storage 設定。' : 'Cloud database is not connected.');
        } else {
          setErrorMsg(data?.message || (lang === 'zh' ? '登入失敗，請稍後再試。' : 'Authentication failed.'));
        }
        return;
      }

      onAuthSuccess(data.user as AuthUser, data.token as string);
      setUsername('');
      setPassword('');
      onClose();
    } catch {
      setErrorMsg(lang === 'zh' ? '無法連線至伺服器，請稍後再試。' : 'Unable to reach server.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            className="bg-white rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <div className="flex items-center gap-2">
                {user ? (
                  <ShieldCheck className="text-emerald-600" size={20} />
                ) : (
                  <LogIn className="text-amber-500" size={20} />
                )}
                <h3 className="text-base font-bold text-gray-900">
                  {user
                    ? lang === 'zh' ? '帳號管理' : 'Account'
                    : mode === 'login'
                    ? lang === 'zh' ? '登入雲端帳號' : 'Sign In'
                    : lang === 'zh' ? '註冊新帳號' : 'Create Account'}
                </h3>
              </div>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600 p-1 hover:bg-gray-100 rounded-full cursor-pointer"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {user ? (
                <div className="space-y-4">
                  <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-1">
                    <div className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
                      {lang === 'zh' ? '已登入帳號' : 'Signed In As'}
                    </div>
                    <div className="text-lg font-black text-gray-900">{user.displayName}</div>
                    <div className="text-xs text-gray-500">
                      {lang === 'zh'
                        ? '換任何手機只要登入此帳號，所有歷史場次與戰績都會自動同步回來，不需要記住連結。'
                        : 'Sign in on any device to access all your sessions and career stats without needing a link.'}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      onLogout();
                      onClose();
                    }}
                    className="w-full py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <LogOut size={16} />
                    {lang === 'zh' ? '登出（切回預設主牌桌）' : 'Sign Out (Back to Default Table)'}
                  </button>
                </div>
              ) : (
                <>
                  {/* Mode Toggle */}
                  <div className="flex bg-gray-100 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setErrorMsg(null);
                      }}
                      className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        mode === 'login' ? 'bg-white shadow-sm text-amber-600' : 'text-gray-500'
                      }`}
                    >
                      {lang === 'zh' ? '登入' : 'Sign In'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setErrorMsg(null);
                      }}
                      className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        mode === 'register' ? 'bg-white shadow-sm text-amber-600' : 'text-gray-500'
                      }`}
                    >
                      {lang === 'zh' ? '註冊帳號' : 'Register'}
                    </button>
                  </div>

                  <p className="text-xs text-gray-500 leading-relaxed">
                    {lang === 'zh'
                      ? '登入後自動進入專屬雲端空間，每次記分自動存檔；下次換手機免連結，登入就能繼續看所有紀錄！'
                      : 'Sign in to get your personal cloud space. Next time on any phone, just sign in—no link needed.'}
                  </p>

                  <form onSubmit={handleSubmit} className="space-y-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-500 block">
                        {lang === 'zh' ? '帳號名稱（英數字，至少 3 碼）' : 'Username (3+ chars)'}
                      </label>
                      <input
                        type="text"
                        required
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder={lang === 'zh' ? '例如：kakit01' : 'e.g. kakit01'}
                        className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:bg-white focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-500 block">
                        {lang === 'zh' ? '密碼（至少 4 碼）' : 'Password (4+ chars)'}
                      </label>
                      <input
                        type="password"
                        required
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••"
                        className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:bg-white focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    {errorMsg && (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                        <AlertCircle size={15} className="flex-shrink-0 mt-0.5" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full py-3 bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white rounded-xl font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {isLoading ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : mode === 'login' ? (
                        <LogIn size={16} />
                      ) : (
                        <UserPlus size={16} />
                      )}
                      {mode === 'login'
                        ? lang === 'zh' ? '登入並載入雲端紀錄' : 'Sign In & Sync'
                        : lang === 'zh' ? '立即註冊並建立雲端空間' : 'Create Account'}
                    </button>
                  </form>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
