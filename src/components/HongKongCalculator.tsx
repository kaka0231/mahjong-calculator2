import React, { useState, useEffect, useMemo } from 'react';
import { Camera, BookOpen, Plus, ChevronDown, ChevronUp, Sparkles, Trophy, X } from 'lucide-react';
import {
  calculateHkScores,
  getHkBaseScore,
  HK_FAN_REFERENCE,
  type HkDiscardRule,
  type HkMaxFan,
  type HkScoringScale,
  type HkTenFanBase,
  type HkWinnerEntry,
  type HkWinType,
  type Language,
} from '../utils/mahjong';
import { PhotoAnalyzerModal } from './PhotoAnalyzerModal';

interface Player {
  name: string;
}

interface HongKongCalculatorProps {
  lang: Language;
  players: Player[];
  scale: HkScoringScale;
  onScaleChange: (scale: HkScoringScale) => void;
  maxFan: HkMaxFan;
  onMaxFanChange: (maxFan: HkMaxFan) => void;
  tenFanBase: HkTenFanBase;
  onTenFanBaseChange: (base: HkTenFanBase) => void;
  discardRule: HkDiscardRule;
  onDiscardRuleChange: (rule: HkDiscardRule) => void;
  onRecordRound: (scores: number[], note: string) => void;
}

export const HongKongCalculator: React.FC<HongKongCalculatorProps> = ({
  lang,
  players,
  scale,
  onScaleChange,
  maxFan,
  onMaxFanChange,
  tenFanBase,
  onTenFanBaseChange,
  discardRule,
  onDiscardRuleChange,
  onRecordRound,
}) => {
  const [winType, setWinType] = useState<HkWinType>('self-drawn');
  const [winner, setWinner] = useState<number>(0);
  const [discarder, setDiscarder] = useState<number>(1);
  const [fan, setFan] = useState<number>(3);
  const [falseWinFan, setFalseWinFan] = useState<number>(maxFan);
  const [discardWinners, setDiscardWinners] = useState<HkWinnerEntry[]>([
    { playerIdx: 0, fan: 3 },
  ]);
  const [aiPatternNote, setAiPatternNote] = useState<string>('');
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [showFanRef, setShowFanRef] = useState(false);

  // Clamp fan values if maxFan shrinks
  useEffect(() => {
    setFan((prev) => Math.min(prev, maxFan));
    setFalseWinFan(maxFan);
    setDiscardWinners((prev) =>
      prev.map((w) => ({ ...w, fan: Math.min(w.fan, maxFan) }))
    );
  }, [maxFan]);

  // Keep discarder != winner for bao mode
  useEffect(() => {
    if (winType === 'bao' && winner === discarder) {
      setDiscarder((winner + 1) % 4);
    }
  }, [winType, winner, discarder]);

  // Keep discardWinners excluding discarder
  useEffect(() => {
    if (winType === 'discard') {
      setDiscardWinners((prev) => {
        const filtered = prev.filter((w) => w.playerIdx !== discarder);
        if (filtered.length > 0) return filtered;
        const fallback = (discarder + 1) % 4;
        return [{ playerIdx: fallback, fan: Math.min(3, maxFan) }];
      });
    }
  }, [winType, discarder, maxFan]);

  const fanRange = useMemo(
    () => Array.from({ length: maxFan + 1 }, (_, i) => i),
    [maxFan]
  );

  const previewScores = useMemo(
    () =>
      calculateHkScores({
        winType,
        scale,
        maxFan,
        tenFanBase,
        discardRule,
        winner,
        fan: winType === 'false-win' ? falseWinFan : fan,
        discarder,
        discardWinners,
      }),
    [winType, scale, maxFan, tenFanBase, discardRule, winner, fan, falseWinFan, discarder, discardWinners]
  );

  const canRecord = useMemo(() => {
    if (winType === 'discard') {
      return discardWinners.length > 0 && discardWinners.every((w) => w.playerIdx !== discarder);
    }
    if (winType === 'bao') {
      return winner !== discarder;
    }
    return true;
  }, [winType, discardWinners, discarder, winner]);

  const toggleDiscardWinner = (playerIdx: number) => {
    if (playerIdx === discarder) return;
    setDiscardWinners((prev) => {
      const exists = prev.some((w) => w.playerIdx === playerIdx);
      if (exists) {
        if (prev.length === 1) return prev; // Keep at least 1 winner
        return prev.filter((w) => w.playerIdx !== playerIdx);
      }
      return [...prev, { playerIdx, fan: Math.min(3, maxFan) }].sort(
        (a, b) => a.playerIdx - b.playerIdx
      );
    });
  };

  const updateDiscardWinnerFan = (playerIdx: number, nextFan: number) => {
    setDiscardWinners((prev) =>
      prev.map((w) => (w.playerIdx === playerIdx ? { ...w, fan: nextFan } : w))
    );
  };

  const buildRoundNote = (): string => {
    const suffix = aiPatternNote ? ` (${aiPatternNote})` : '';
    if (winType === 'self-drawn') {
      return lang === 'zh'
        ? `港牌 ${fan}番 自摸${suffix}`
        : `HK ${fan}F Self-Drawn${suffix}`;
    }
    if (winType === 'bao') {
      return lang === 'zh'
        ? `港牌 ${fan}番 包自摸${suffix}`
        : `HK ${fan}F Bao${suffix}`;
    }
    if (winType === 'false-win') {
      return lang === 'zh'
        ? `港牌 詐胡 (${falseWinFan}番)`
        : `HK False Win (${falseWinFan}F)`;
    }
    // discard
    if (discardWinners.length === 1) {
      const w = discardWinners[0];
      const ruleTag =
        discardRule === 'half'
          ? lang === 'zh'
            ? '半銃'
            : 'Half'
          : lang === 'zh'
          ? '出銃'
          : 'Discard';
      return lang === 'zh'
        ? `港牌 ${w.fan}番 ${ruleTag}${suffix}`
        : `HK ${w.fan}F ${ruleTag}${suffix}`;
    }
    const multiLabel =
      discardWinners.length === 2
        ? lang === 'zh'
          ? '一炮雙響'
          : 'Double Win'
        : lang === 'zh'
        ? '一炮三響'
        : 'Triple Win';
    const fansStr = discardWinners.map((w) => `${w.fan}${lang === 'zh' ? '番' : 'F'}`).join('/');
    return lang === 'zh' ? `港牌 ${multiLabel} (${fansStr})` : `HK ${multiLabel} (${fansStr})`;
  };

  const handleConfirm = () => {
    if (!canRecord) return;
    onRecordRound(previewScores, buildRoundNote());
    setAiPatternNote('');
  };

  const handleApplyPhotoResult = (payload: {
    fan: number;
    winType: 'self-drawn' | 'discard';
    patternNote: string;
  }) => {
    const appliedFan = Math.min(Math.max(0, payload.fan), maxFan);
    setWinType(payload.winType);
    if (payload.winType === 'self-drawn') {
      setFan(appliedFan);
    } else {
      // Apply to the first discard winner (or create one)
      setDiscardWinners((prev) => {
        if (prev.length > 0) {
          return [{ ...prev[0], fan: appliedFan }, ...prev.slice(1)];
        }
        return [{ playerIdx: (discarder + 1) % 4, fan: appliedFan }];
      });
    }
    setAiPatternNote(payload.patternNote);
  };

  const formatScore = (val: number) => {
    const num = Number.isInteger(val) ? val : Number(val.toFixed(1));
    return num > 0 ? `+${num}` : `${num}`;
  };

  return (
    <div className="space-y-6">
      {/* Header & Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Trophy className="text-amber-500" />
          {lang === 'zh' ? '香港牌模式' : 'Hong Kong Mahjong'}
        </h2>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowPhotoModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer"
          >
            <Camera size={15} />
            {lang === 'zh' ? 'AI 拍照算番' : 'AI Photo Fan'}
          </button>
          <button
            onClick={() => setShowFanRef(!showFanRef)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            <BookOpen size={15} />
            {lang === 'zh' ? '番數速查表' : 'Fan Guide'}
            {showFanRef ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      </div>

      {/* Collapsible Fan Reference Table */}
      {showFanRef && (
        <div className="bg-amber-50/50 border border-amber-100 rounded-2xl p-4 space-y-4">
          <div className="text-xs font-bold text-amber-800">
            {lang === 'zh' ? '常見香港牌番型速查表' : 'Common Hong Kong Mahjong Fan Reference'}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {HK_FAN_REFERENCE.map((group, gIdx) => (
              <div key={gIdx} className="bg-white rounded-xl p-3 border border-amber-100 space-y-2">
                <div className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">
                  {lang === 'zh' ? group.titleZh : group.titleEn}
                </div>
                <div className="space-y-1.5">
                  {group.items.map((item, iIdx) => (
                    <div key={iIdx} className="flex items-start justify-between gap-2 text-xs">
                      <div>
                        <span className="font-bold text-gray-800">
                          {lang === 'zh' ? item.zh : item.en}
                        </span>
                        <p className="text-[10px] text-gray-400">
                          {lang === 'zh' ? item.descZh : item.descEn}
                        </p>
                      </div>
                      <span className="font-black text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded text-[11px] whitespace-nowrap">
                        {item.fan}{lang === 'zh' ? '番' : 'F'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Table Rules Configuration Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-gray-50 p-3.5 rounded-xl border border-gray-100">
        {/* Scale */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">
            {lang === 'zh' ? '番數計法' : 'Payout Scale'}
          </label>
          <div className="flex gap-1">
            {([
              { id: 'half-spicy', zh: '半辣上', en: 'Half-Spicy' },
              { id: 'full-spicy', zh: '辣辣上', en: 'Full x2' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                onClick={() => onScaleChange(opt.id)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                  scale === opt.id
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-amber-200'
                }`}
              >
                {lang === 'zh' ? opt.zh : opt.en}
              </button>
            ))}
          </div>
        </div>

        {/* Max Fan Cap */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">
            {lang === 'zh' ? '封頂上限' : 'Max Fan Cap'}
          </label>
          <div className="flex gap-1">
            {([8, 10, 13] as const).map((cap) => (
              <button
                key={cap}
                onClick={() => onMaxFanChange(cap)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                  maxFan === cap
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-amber-200'
                }`}
              >
                {cap}{lang === 'zh' ? '番' : 'F'}
              </button>
            ))}
          </div>
        </div>

        {/* 10-Fan Base Tier (128 / 256 / 512) */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">
            {lang === 'zh' ? '10番檔位' : '10-Fan Base'}
          </label>
          <div className="flex gap-1">
            {([128, 256, 512] as const).map((tier) => (
              <button
                key={tier}
                onClick={() => onTenFanBaseChange(tier)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                  tenFanBase === tier
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-amber-200'
                }`}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>

        {/* Discard Rule */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">
            {lang === 'zh' ? '出銃規則' : 'Discard Rule'}
          </label>
          <div className="flex gap-1">
            {([
              { id: 'full', zh: '全銃', en: 'Full' },
              { id: 'half', zh: '半銃', en: 'Half' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                onClick={() => onDiscardRuleChange(opt.id)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                  discardRule === opt.id
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-amber-200'
                }`}
              >
                {lang === 'zh' ? opt.zh : opt.en}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* AI Applied Pattern Badge */}
      {aiPatternNote && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
          <div className="flex items-center gap-2">
            <Sparkles size={14} className="text-emerald-600 flex-shrink-0" />
            <span>
              <strong>{lang === 'zh' ? 'AI 辨識牌型：' : 'AI Detected: '}</strong>
              {aiPatternNote}
            </span>
          </div>
          <button
            onClick={() => setAiPatternNote('')}
            className="text-emerald-600 hover:text-emerald-800 p-0.5 cursor-pointer"
            aria-label="Clear AI note"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Win Type Selector */}
      <div className="space-y-2">
        <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">
          {lang === 'zh' ? '胡牌類型' : 'Win Type'}
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {([
            { id: 'self-drawn', zh: '自摸', en: 'Self-Drawn' },
            { id: 'discard', zh: '出銃 (含雙/三響)', en: 'Discard (Multi)' },
            { id: 'bao', zh: '包自摸', en: 'Bao (Pay All)' },
            { id: 'false-win', zh: '詐胡', en: 'False Win' },
          ] as const).map((opt) => (
            <button
              key={opt.id}
              onClick={() => setWinType(opt.id)}
              className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold transition-all border-2 cursor-pointer ${
                winType === opt.id
                  ? opt.id === 'false-win'
                    ? 'bg-rose-500 text-white border-rose-500'
                    : 'bg-amber-500 text-white border-amber-500'
                  : 'bg-white text-gray-600 border-gray-100 hover:border-amber-200'
              }`}
            >
              {lang === 'zh' ? opt.zh : opt.en}
            </button>
          ))}
        </div>
      </div>

      {/* Mode-specific Controls */}
      {winType === 'self-drawn' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">
              {lang === 'zh' ? '贏家' : 'Winner'}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {players.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => setWinner(idx)}
                  className={`py-3 rounded-xl font-bold text-sm transition-all border-2 truncate px-1 cursor-pointer ${
                    winner === idx
                      ? 'bg-amber-500 text-white border-amber-500'
                      : 'bg-white text-gray-600 border-gray-100 hover:border-amber-200'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">
                {lang === 'zh' ? '番數（3番起胡高亮）' : 'Fan (3+ highlighted)'}
              </label>
              <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full">
                {fan}{lang === 'zh' ? '番' : 'F'} • {lang === 'zh' ? '每家' : 'Each'} {getHkBaseScore(fan, scale, maxFan, tenFanBase)}
              </span>
            </div>
            <div className="grid grid-cols-5 sm:grid-cols-7 gap-1.5">
              {fanRange.map((f) => {
                const isSelected = fan === f;
                const isBelowMin = f < 3;
                return (
                  <button
                    key={f}
                    onClick={() => setFan(f)}
                    className={`py-2 rounded-xl text-xs font-bold border-2 transition-all flex flex-col items-center cursor-pointer ${
                      isSelected
                        ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                        : isBelowMin
                        ? 'bg-gray-50 text-gray-400 border-gray-100 hover:border-amber-200'
                        : 'bg-white text-gray-700 border-gray-100 hover:border-amber-300'
                    }`}
                  >
                    <span>{f}{lang === 'zh' ? '番' : 'F'}</span>
                    <span className={`text-[10px] ${isSelected ? 'text-amber-100' : 'text-gray-400'}`}>
                      {getHkBaseScore(f, scale, maxFan, tenFanBase)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {winType === 'discard' && (
        <div className="space-y-4">
          {/* Discarder */}
          <div className="space-y-2">
            <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">
              {lang === 'zh' ? '放銃者' : 'Discarder'}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {players.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => setDiscarder(idx)}
                  className={`py-3 rounded-xl font-bold text-sm transition-all border-2 truncate px-1 cursor-pointer ${
                    discarder === idx
                      ? 'bg-rose-500 text-white border-rose-500'
                      : 'bg-white text-gray-600 border-gray-100 hover:border-rose-200'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {/* Multi-Winner Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">
                {lang === 'zh' ? '贏家（可複選：一炮雙響 / 三響）' : 'Winner(s) (Multi-select supported)'}
              </label>
              {discardWinners.length > 1 && (
                <span className="text-xs font-bold text-amber-700 bg-amber-100 px-2.5 py-0.5 rounded-full">
                  {discardWinners.length === 2
                    ? lang === 'zh' ? '一炮雙響' : 'Double Win'
                    : lang === 'zh' ? '一炮三響' : 'Triple Win'}
                </span>
              )}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {players.map((p, idx) => {
                const isDiscarder = idx === discarder;
                const isWinner = discardWinners.some((w) => w.playerIdx === idx);
                return (
                  <button
                    key={idx}
                    disabled={isDiscarder}
                    onClick={() => toggleDiscardWinner(idx)}
                    className={`py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all border-2 truncate px-1 cursor-pointer ${
                      isWinner
                        ? 'bg-emerald-500 text-white border-emerald-500'
                        : 'bg-white text-gray-600 border-gray-100 hover:border-emerald-200 disabled:opacity-30 disabled:cursor-not-allowed'
                    }`}
                  >
                    {isWinner ? '✓ ' : ''}
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Per-winner Fan Selector */}
          <div className="space-y-3">
            {discardWinners.map((entry) => (
              <div
                key={entry.playerIdx}
                className="p-3.5 bg-gray-50 rounded-xl border border-gray-100 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-700">
                    {players[entry.playerIdx]?.name} — {lang === 'zh' ? '番數' : 'Fan'}
                  </span>
                  <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">
                    {entry.fan}{lang === 'zh' ? '番' : 'F'} • {lang === 'zh' ? '收' : 'Win'} +{getHkBaseScore(entry.fan, scale, maxFan, tenFanBase) * 2}
                  </span>
                </div>
                <div className="grid grid-cols-5 sm:grid-cols-7 gap-1.5">
                  {fanRange.map((f) => {
                    const isSelected = entry.fan === f;
                    const isBelowMin = f < 3;
                    return (
                      <button
                        key={f}
                        onClick={() => updateDiscardWinnerFan(entry.playerIdx, f)}
                        className={`py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-amber-500 text-white border-amber-500'
                            : isBelowMin
                            ? 'bg-gray-100 text-gray-400 border-gray-200 hover:border-amber-200'
                            : 'bg-white text-gray-700 border-gray-200 hover:border-amber-300'
                        }`}
                      >
                        {f}{lang === 'zh' ? '番' : 'F'}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {winType === 'bao' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">
                {lang === 'zh' ? '贏家' : 'Winner'}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {players.map((p, idx) => (
                  <button
                    key={idx}
                    onClick={() => setWinner(idx)}
                    className={`py-2.5 rounded-xl font-bold text-xs transition-all border-2 truncate px-1 cursor-pointer ${
                      winner === idx
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-white text-gray-600 border-gray-100 hover:border-amber-200'
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">
                {lang === 'zh' ? '包牌者（一人付三家）' : 'Bao Player (Pays 3x)'}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {players.map((p, idx) => (
                  <button
                    key={idx}
                    disabled={idx === winner}
                    onClick={() => setDiscarder(idx)}
                    className={`py-2.5 rounded-xl font-bold text-xs transition-all border-2 truncate px-1 cursor-pointer ${
                      discarder === idx
                        ? 'bg-rose-500 text-white border-rose-500'
                        : 'bg-white text-gray-600 border-gray-100 hover:border-rose-200 disabled:opacity-30 disabled:cursor-not-allowed'
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">
                {lang === 'zh' ? '番數' : 'Fan'}
              </label>
              <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full">
                {fan}{lang === 'zh' ? '番' : 'F'} • {lang === 'zh' ? '包賠' : 'Total'} {getHkBaseScore(fan, scale, maxFan, tenFanBase) * 3}
              </span>
            </div>
            <div className="grid grid-cols-5 sm:grid-cols-7 gap-1.5">
              {fanRange.map((f) => (
                <button
                  key={f}
                  onClick={() => setFan(f)}
                  className={`py-2 rounded-xl text-xs font-bold border-2 transition-all cursor-pointer ${
                    fan === f
                      ? 'bg-amber-500 text-white border-amber-500'
                      : f < 3
                      ? 'bg-gray-50 text-gray-400 border-gray-100'
                      : 'bg-white text-gray-700 border-gray-100 hover:border-amber-300'
                  }`}
                >
                  {f}{lang === 'zh' ? '番' : 'F'}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {winType === 'false-win' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">
              {lang === 'zh' ? '詐胡者（賠給其餘三家）' : 'False Winner (Pays 3 players)'}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {players.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => setDiscarder(idx)}
                  className={`py-3 rounded-xl font-bold text-sm transition-all border-2 truncate px-1 cursor-pointer ${
                    discarder === idx
                      ? 'bg-rose-500 text-white border-rose-500'
                      : 'bg-white text-gray-600 border-gray-100 hover:border-rose-200'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-gray-400 uppercase tracking-wider">
                {lang === 'zh' ? '賠償番數（預設滿胡，可調整）' : 'Penalty Fan (Defaults to Max)'}
              </label>
              <span className="text-xs font-bold text-rose-600 bg-rose-50 px-2.5 py-1 rounded-full">
                {falseWinFan}{lang === 'zh' ? '番' : 'F'} • {lang === 'zh' ? '每家收' : 'Each'} +{getHkBaseScore(falseWinFan, scale, maxFan, tenFanBase)}
              </span>
            </div>
            <div className="grid grid-cols-5 sm:grid-cols-7 gap-1.5">
              {fanRange.map((f) => (
                <button
                  key={f}
                  onClick={() => setFalseWinFan(f)}
                  className={`py-2 rounded-xl text-xs font-bold border-2 transition-all cursor-pointer ${
                    falseWinFan === f
                      ? 'bg-rose-500 text-white border-rose-500'
                      : 'bg-white text-gray-700 border-gray-100 hover:border-rose-200'
                  }`}
                >
                  {f}{lang === 'zh' ? '番' : 'F'}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Live Score Preview */}
      <div className="bg-amber-50/60 border border-amber-200/70 rounded-2xl p-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-amber-800 uppercase tracking-wider">
            {lang === 'zh' ? '本局分數預覽' : 'Round Score Preview'}
          </span>
          <span className="text-[11px] font-semibold text-amber-700">
            {buildRoundNote()}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-2 text-center">
          {players.map((p, idx) => {
            const val = previewScores[idx];
            return (
              <div key={idx} className="bg-white rounded-xl py-2 px-1 border border-amber-100">
                <div className="text-[11px] font-bold text-gray-400 truncate">{p.name}</div>
                <div
                  className={`text-base font-black ${
                    val > 0 ? 'text-emerald-600' : val < 0 ? 'text-rose-600' : 'text-gray-400'
                  }`}
                >
                  {formatScore(val)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Confirm Button */}
      <button
        onClick={handleConfirm}
        disabled={!canRecord}
        className="w-full py-4 bg-amber-500 text-white rounded-xl font-bold text-lg shadow-lg hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
      >
        <Plus size={24} />
        {lang === 'zh' ? '確認記錄' : 'Confirm'}
      </button>

      {/* AI Photo Fan Analyzer Modal */}
      <PhotoAnalyzerModal
        isOpen={showPhotoModal}
        onClose={() => setShowPhotoModal(false)}
        lang={lang}
        maxFan={maxFan}
        onApplyResult={handleApplyPhotoResult}
      />
    </div>
  );
};
