import React, { useState, useRef } from 'react';
import { Camera, Upload, Sparkles, X, AlertCircle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { Language, HkMaxFan } from '../utils/mahjong';

export interface AnalyzedPattern {
  nameZh: string;
  nameEn: string;
  fan: number;
  reason: string;
}

export interface HandAnalysisResult {
  isValidHand: boolean;
  tiles: {
    hand: string[];
    melds: string[];
    flowers: string[];
  };
  patterns: AnalyzedPattern[];
  totalFan: number;
  suggestedWinType: 'self-drawn' | 'discard';
  summary: string;
  confidence: 'high' | 'medium' | 'low';
  notes: string;
}

interface PhotoAnalyzerModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  maxFan: HkMaxFan;
  onApplyResult: (payload: {
    fan: number;
    winType: 'self-drawn' | 'discard';
    patternNote: string;
  }) => void;
}

async function compressImageToBase64(file: File, maxEdge = 1280, quality = 0.82): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Failed to load image.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxEdge || height > maxEdge) {
          if (width >= height) {
            height = Math.round((height * maxEdge) / width);
            width = maxEdge;
          } else {
            width = Math.round((width * maxEdge) / height);
            height = maxEdge;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
        resolve({ base64, mimeType: 'image/jpeg', previewUrl: dataUrl });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

const WINDS = [
  { value: 'auto', zh: '自動', en: 'Auto' },
  { value: 'east', zh: '東', en: 'E' },
  { value: 'south', zh: '南', en: 'S' },
  { value: 'west', zh: '西', en: 'W' },
  { value: 'north', zh: '北', en: 'N' },
] as const;

const EXTRA_OPTIONS = [
  { id: 'concealed', zh: '門前清', en: 'Concealed' },
  { id: 'kong-bloom', zh: '槓上開花', en: 'Kong Bloom' },
  { id: 'last-tile', zh: '海底撈月', en: 'Last Tile' },
  { id: 'robbing-kong', zh: '搶槓', en: 'Robbing Kong' },
  { id: 'no-flowers', zh: '無花', en: 'No Flowers' },
] as const;

export const PhotoAnalyzerModal: React.FC<PhotoAnalyzerModalProps> = ({
  isOpen,
  onClose,
  lang,
  maxFan,
  onApplyResult,
}) => {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');

  // Optional context fields
  const [winType, setWinType] = useState<'auto' | 'self-drawn' | 'discard'>('auto');
  const [roundWind, setRoundWind] = useState<'auto' | 'east' | 'south' | 'west' | 'north'>('auto');
  const [seatWind, setSeatWind] = useState<'auto' | 'east' | 'south' | 'west' | 'north'>('auto');
  const [extraConditions, setExtraConditions] = useState<string[]>([]);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<HandAnalysisResult | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setResult(null);
    try {
      const compressed = await compressImageToBase64(file);
      setPreviewUrl(compressed.previewUrl);
      setImageBase64(compressed.base64);
      setMimeType(compressed.mimeType);
    } catch {
      setErrorMsg(lang === 'zh' ? '無法讀取圖片，請重試。' : 'Could not read image. Please try again.');
    }
    e.target.value = '';
  };

  const toggleExtra = (id: string) => {
    setExtraConditions((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAnalyze = async () => {
    if (!imageBase64) return;
    setIsAnalyzing(true);
    setErrorMsg(null);
    setResult(null);

    try {
      const res = await fetch('/api/analyze-hand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          lang,
          context: {
            winType,
            roundWind,
            seatWind,
            extraConditions,
            maxFan,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data?.error === 'MISSING_API_KEY') {
          setErrorMsg(
            lang === 'zh'
              ? '伺服器尚未設定 GEMINI_API_KEY。請在 Vercel 專案後台（Settings → Environment Variables）加入 GEMINI_API_KEY 後重新部署。'
              : 'GEMINI_API_KEY is not configured on the server. Add it in Vercel Project Settings → Environment Variables and redeploy.'
          );
        } else {
          setErrorMsg(
            data?.message ||
              (lang === 'zh' ? 'AI 分析失敗，請稍後再試。' : 'AI analysis failed. Please try again.')
          );
        }
        return;
      }

      setResult(data as HandAnalysisResult);
    } catch {
      setErrorMsg(
        lang === 'zh'
          ? '無法連線至算番 API（若正在本地預覽，請確認後端 API 已啟動或部署至 Vercel）。'
          : 'Unable to reach /api/analyze-hand. Make sure the app is deployed on Vercel or running with Vercel dev.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleApply = () => {
    if (!result) return;
    const cappedFan = Math.min(Math.max(0, result.totalFan), maxFan);
    const chosenWinType: 'self-drawn' | 'discard' =
      winType === 'auto' ? result.suggestedWinType : winType;
    const patternNames = result.patterns
      .map((p) => (lang === 'zh' ? p.nameZh : p.nameEn))
      .slice(0, 4)
      .join('・');
    onApplyResult({
      fan: cappedFan,
      winType: chosenWinType,
      patternNote: patternNames,
    });
    onClose();
  };

  const handleResetPhoto = () => {
    setPreviewUrl(null);
    setImageBase64(null);
    setResult(null);
    setErrorMsg(null);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <div className="flex items-center gap-2.5 text-amber-600">
                <Sparkles size={22} />
                <h3 className="text-lg font-bold text-gray-900">
                  {lang === 'zh' ? 'AI 拍照算番（香港牌）' : 'AI Photo Fan Calculator (HK)'}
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

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-5">
              {/* Hidden file inputs */}
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />

              {/* Image Upload / Preview */}
              {!previewUrl ? (
                <div className="border-2 border-dashed border-amber-200 bg-amber-50/40 rounded-2xl p-6 text-center space-y-4">
                  <p className="text-sm text-gray-600">
                    {lang === 'zh'
                      ? '拍攝或上傳胡牌牌面照片，AI 會自動辨識牌型並計算香港牌番數。'
                      : 'Take or upload a photo of the winning hand. AI will recognize the tiles and calculate HK Mahjong fan.'}
                  </p>
                  <div className="flex gap-3 justify-center">
                    <button
                      onClick={() => cameraInputRef.current?.click()}
                      className="flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold text-sm shadow-sm transition-colors cursor-pointer"
                    >
                      <Camera size={18} />
                      {lang === 'zh' ? '開啟相機拍照' : 'Take Photo'}
                    </button>
                    <button
                      onClick={() => uploadInputRef.current?.click()}
                      className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-xl font-bold text-sm shadow-sm transition-colors cursor-pointer"
                    >
                      <Upload size={18} />
                      {lang === 'zh' ? '從相簿選擇' : 'Upload Photo'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="relative rounded-2xl overflow-hidden border border-gray-200 bg-gray-900">
                    <img
                      src={previewUrl}
                      alt="Mahjong Hand"
                      className="w-full max-h-56 object-contain mx-auto"
                    />
                    <button
                      onClick={handleResetPhoto}
                      className="absolute top-2 right-2 bg-black/60 hover:bg-black/80 text-white px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw size={12} />
                      {lang === 'zh' ? '重拍 / 更換' : 'Change'}
                    </button>
                  </div>
                </div>
              )}

              {/* Optional Context */}
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 space-y-3">
                <div className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                  {lang === 'zh' ? '選填補充條件（預設自動判斷）' : 'Optional Context (Auto by default)'}
                </div>

                {/* Win type */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-gray-600">
                    {lang === 'zh' ? '胡牌方式' : 'Win Type'}
                  </span>
                  <div className="flex gap-1">
                    {([
                      { id: 'auto', zh: '自動', en: 'Auto' },
                      { id: 'self-drawn', zh: '自摸', en: 'Self-Drawn' },
                      { id: 'discard', zh: '出銃', en: 'Discard' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => setWinType(opt.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          winType === opt.id
                            ? 'bg-amber-500 text-white border-amber-500'
                            : 'bg-white text-gray-600 border-gray-200 hover:border-amber-300'
                        }`}
                      >
                        {lang === 'zh' ? opt.zh : opt.en}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Round Wind & Seat Wind */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <span className="text-xs font-semibold text-gray-600 block">
                      {lang === 'zh' ? '圈風' : 'Round Wind'}
                    </span>
                    <div className="flex gap-1">
                      {WINDS.map((w) => (
                        <button
                          key={w.value}
                          onClick={() => setRoundWind(w.value)}
                          className={`flex-1 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                            roundWind === w.value
                              ? 'bg-amber-500 text-white border-amber-500'
                              : 'bg-white text-gray-600 border-gray-200 hover:border-amber-300'
                          }`}
                        >
                          {lang === 'zh' ? w.zh : w.en}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs font-semibold text-gray-600 block">
                      {lang === 'zh' ? '門風' : 'Seat Wind'}
                    </span>
                    <div className="flex gap-1">
                      {WINDS.map((w) => (
                        <button
                          key={w.value}
                          onClick={() => setSeatWind(w.value)}
                          className={`flex-1 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                            seatWind === w.value
                              ? 'bg-amber-500 text-white border-amber-500'
                              : 'bg-white text-gray-600 border-gray-200 hover:border-amber-300'
                          }`}
                        >
                          {lang === 'zh' ? w.zh : w.en}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Extra conditions */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {EXTRA_OPTIONS.map((opt) => {
                    const active = extraConditions.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        onClick={() => toggleExtra(opt.id)}
                        className={`px-2.5 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                          active
                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                            : 'bg-white text-gray-500 border-gray-200 hover:border-amber-200'
                        }`}
                      >
                        {active ? '✓ ' : ''}
                        {lang === 'zh' ? opt.zh : opt.en}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Analyze Button */}
              {previewUrl && (
                <button
                  onClick={handleAnalyze}
                  disabled={isAnalyzing}
                  className="w-full py-3 bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white rounded-xl font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      {lang === 'zh' ? 'AI 辨識牌面與算番中...' : 'Analyzing tiles & calculating fan...'}
                    </>
                  ) : (
                    <>
                      <Sparkles size={18} />
                      {result
                        ? lang === 'zh' ? '重新分析' : 'Re-analyze'
                        : lang === 'zh' ? '開始 AI 算番' : 'Calculate Fan with AI'}
                    </>
                  )}
                </button>
              )}

              {/* Error Message */}
              {errorMsg && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
                  <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Analysis Result */}
              {result && (
                <div className="space-y-4 border border-amber-200 bg-amber-50/40 rounded-2xl p-4">
                  {!result.isValidHand ? (
                    <div className="text-sm text-rose-700 space-y-1">
                      <div className="font-bold">
                        {lang === 'zh' ? '未能清楚辨識麻雀牌面' : 'Could not clearly recognize a Mahjong hand'}
                      </div>
                      <p className="text-xs text-rose-600">{result.notes || result.summary}</p>
                    </div>
                  ) : (
                    <>
                      {/* Summary & Total Fan */}
                      <div className="flex items-center justify-between gap-3 pb-3 border-b border-amber-200/70">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-amber-700">
                              {lang === 'zh' ? '胡牌結果' : 'Winning Hand'}
                            </span>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                                result.confidence === 'high'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : result.confidence === 'medium'
                                  ? 'bg-amber-100 text-amber-700'
                                  : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {lang === 'zh'
                                ? result.confidence === 'high'
                                  ? '高信心'
                                  : result.confidence === 'medium'
                                  ? '中信心'
                                  : '低信心'
                                : `${result.confidence} confidence`}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-gray-800 mt-1">{result.summary}</p>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <div className="text-2xl font-black text-amber-600">
                            {result.totalFan} {lang === 'zh' ? '番' : 'Fan'}
                          </div>
                          {result.totalFan > maxFan && (
                            <div className="text-[10px] font-bold text-rose-600">
                              {lang === 'zh' ? `封頂計 ${maxFan} 番` : `Capped at ${maxFan}`}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Patterns Breakdown (吃的什麼) */}
                      <div className="space-y-2">
                        <div className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                          {lang === 'zh' ? '吃的牌型與番數明細' : 'Scoring Patterns Breakdown'}
                        </div>
                        {result.patterns.length === 0 ? (
                          <div className="text-xs text-gray-500 bg-white p-3 rounded-xl border border-gray-100">
                            {lang === 'zh' ? '雞胡（0 番）' : 'Chicken Hand (0 Fan)'}
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            {result.patterns.map((p, idx) => (
                              <div
                                key={idx}
                                className="flex items-start justify-between gap-2 bg-white p-2.5 rounded-xl border border-amber-100"
                              >
                                <div>
                                  <div className="text-xs font-bold text-gray-800">
                                    {lang === 'zh' ? p.nameZh : `${p.nameEn} (${p.nameZh})`}
                                  </div>
                                  {p.reason && (
                                    <div className="text-[11px] text-gray-500 mt-0.5">{p.reason}</div>
                                  )}
                                </div>
                                <span className="text-xs font-black text-amber-600 whitespace-nowrap bg-amber-50 px-2 py-0.5 rounded-lg">
                                  +{p.fan} {lang === 'zh' ? '番' : 'F'}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Recognized Tiles */}
                      <div className="space-y-1.5 text-xs">
                        <div className="font-bold text-gray-500 uppercase tracking-wider">
                          {lang === 'zh' ? '辨識出的牌面（請核對）' : 'Recognized Tiles (Verify)'}
                        </div>
                        <div className="bg-white p-3 rounded-xl border border-gray-100 space-y-1.5 text-[11px] text-gray-700">
                          {result.tiles.hand.length > 0 && (
                            <div>
                              <span className="font-bold text-gray-400 mr-1.5">
                                {lang === 'zh' ? '手牌:' : 'Hand:'}
                              </span>
                              {result.tiles.hand.join('、')}
                            </div>
                          )}
                          {result.tiles.melds.length > 0 && (
                            <div>
                              <span className="font-bold text-gray-400 mr-1.5">
                                {lang === 'zh' ? '副露:' : 'Melds:'}
                              </span>
                              {result.tiles.melds.join(' / ')}
                            </div>
                          )}
                          {result.tiles.flowers.length > 0 && (
                            <div>
                              <span className="font-bold text-gray-400 mr-1.5">
                                {lang === 'zh' ? '花牌:' : 'Flowers:'}
                              </span>
                              {result.tiles.flowers.join('、')}
                            </div>
                          )}
                        </div>
                      </div>

                      {result.notes && (
                        <p className="text-[11px] text-gray-500 leading-relaxed">
                          <strong className="text-gray-600">{lang === 'zh' ? '備註：' : 'Notes: '}</strong>
                          {result.notes}
                        </p>
                      )}

                      {/* Apply Button */}
                      <button
                        onClick={handleApply}
                        className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-sm shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <CheckCircle2 size={18} />
                        {lang === 'zh'
                          ? `一鍵套用 ${Math.min(result.totalFan, maxFan)} 番到計分板`
                          : `Apply ${Math.min(result.totalFan, maxFan)} Fan to Scoreboard`}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
