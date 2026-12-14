export type Language = 'zh' | 'en';
export type AppMode = 'manual' | 'hk' | 'red-zhong';

export type HkScoringScale = 'half-spicy' | 'full-spicy';
export type HkDiscardRule = 'full' | 'half';
export type HkWinType = 'self-drawn' | 'discard' | 'bao' | 'false-win';
export type HkMaxFan = 8 | 10 | 13;
export type HkTenFanBase = 128 | 256 | 512;

export interface HkWinnerEntry {
  playerIdx: number;
  fan: number;
}

export interface HkScoreInput {
  winType: HkWinType;
  scale: HkScoringScale;
  maxFan: HkMaxFan;
  tenFanBase?: HkTenFanBase;
  discardRule: HkDiscardRule;
  /** Used for self-drawn and bao */
  winner: number;
  /** Used for self-drawn, bao, and false-win */
  fan: number;
  /** Used for discard (放銃者), bao (包牌者), and false-win (詐胡者) */
  discarder: number;
  /** Used for discard (supports 一炮單響 / 雙響 / 三響) */
  discardWinners: HkWinnerEntry[];
}

export interface RedZhongScoreInput {
  action: 'win' | 'kong';
  winner: number;
  birds: number;
  playerRedZhongs: number[];
  isKongBloom: boolean;
  kongType: 'dark' | 'exposed' | 'add';
  discarder: number;
}

const HALF_SPICY_TABLE: Record<number, number> = {
  0: 1,
  1: 2,
  2: 4,
  3: 8,
  4: 16,
  5: 24,
  6: 32,
  7: 48,
  8: 64,
  9: 96,
  10: 128,
  11: 192,
  12: 256,
  13: 384,
};

export function getHkBaseScore(
  fan: number,
  scale: HkScoringScale,
  maxFan: HkMaxFan,
  tenFanBase: HkTenFanBase = 128
): number {
  const clamped = Math.min(Math.max(0, Math.floor(fan)), maxFan);
  const multiplier = tenFanBase / 128;
  if (scale === 'full-spicy') {
    return Math.pow(2, clamped) * multiplier;
  }
  return (HALF_SPICY_TABLE[clamped] ?? 384) * multiplier;
}

export function calculateHkScores(input: HkScoreInput): number[] {
  const scores = [0, 0, 0, 0];
  const {
    winType,
    scale,
    maxFan,
    tenFanBase = 128,
    discardRule,
    winner,
    fan,
    discarder,
    discardWinners,
  } = input;

  if (winType === 'self-drawn') {
    const base = getHkBaseScore(fan, scale, maxFan, tenFanBase);
    for (let i = 0; i < 4; i++) {
      if (i === winner) {
        scores[i] = base * 3;
      } else {
        scores[i] = -base;
      }
    }
    return scores;
  }

  if (winType === 'bao') {
    if (winner === discarder) return scores;
    const base = getHkBaseScore(fan, scale, maxFan, tenFanBase);
    scores[winner] = base * 3;
    scores[discarder] = -base * 3;
    return scores;
  }

  if (winType === 'false-win') {
    const base = getHkBaseScore(fan, scale, maxFan, tenFanBase);
    for (let i = 0; i < 4; i++) {
      if (i === discarder) {
        scores[i] = -base * 3;
      } else {
        scores[i] = base;
      }
    }
    return scores;
  }

  // winType === 'discard' (supports single, double, or triple win off one discard)
  const validWinners = discardWinners.filter((w) => w.playerIdx !== discarder);
  for (const entry of validWinners) {
    const base = getHkBaseScore(entry.fan, scale, maxFan, tenFanBase);
    if (discardRule === 'full') {
      scores[entry.playerIdx] += base * 2;
      scores[discarder] -= base * 2;
    } else {
      // Half discard (半銃): discarder pays 1x base, other 2 players pay 0.5x base each
      scores[entry.playerIdx] += base * 2;
      scores[discarder] -= base;
      for (let i = 0; i < 4; i++) {
        if (i !== entry.playerIdx && i !== discarder) {
          scores[i] -= base / 2;
        }
      }
    }
  }

  return scores;
}

export function calculateRedZhongScores(input: RedZhongScoreInput): number[] {
  const scores = [0, 0, 0, 0];
  const { action, winner, birds, playerRedZhongs, isKongBloom, kongType, discarder } = input;

  if (action === 'win') {
    const winBase = 2 + birds * 2;
    const winnerMultiplier = Math.pow(2, playerRedZhongs[winner] || 0);

    if (isKongBloom) {
      if (winner === discarder) return scores;
      const discarderMultiplier = Math.pow(2, playerRedZhongs[discarder] || 0);
      const totalMultiplier = winnerMultiplier * discarderMultiplier;

      // Kong penalty (+3) is NOT multiplied by Red Zhong count; only win portion is multiplied
      const winPortion = winBase * 3 * totalMultiplier;
      const kongPortion = 3;
      const total = winPortion + kongPortion;

      scores[winner] = total;
      scores[discarder] = -total;
      return scores;
    }

    for (let i = 0; i < 4; i++) {
      if (i === winner) continue;
      const loserMultiplier = Math.pow(2, playerRedZhongs[i] || 0);
      const amount = winBase * winnerMultiplier * loserMultiplier;
      scores[i] = -amount;
      scores[winner] += amount;
    }
    return scores;
  }

  // Kong logic: Kongs do NOT multiply by Red Zhong count
  const kongBase = kongType === 'dark' ? 2 : kongType === 'add' ? 1 : 3;
  if (kongType === 'exposed') {
    if (winner === discarder) return scores;
    scores[winner] = kongBase;
    scores[discarder] = -kongBase;
    return scores;
  }

  for (let i = 0; i < 4; i++) {
    if (i === winner) continue;
    scores[i] = -kongBase;
    scores[winner] += kongBase;
  }
  return scores;
}

export interface HkFanReferenceItem {
  fan: string;
  zh: string;
  en: string;
  descZh: string;
  descEn: string;
}

export interface HkFanReferenceGroup {
  titleZh: string;
  titleEn: string;
  items: HkFanReferenceItem[];
}

export const HK_FAN_REFERENCE: HkFanReferenceGroup[] = [
  {
    titleZh: '常見牌型 (1 – 3 番)',
    titleEn: 'Common Patterns (1 – 3 Fan)',
    items: [
      { fan: '1', zh: '平胡', en: 'All Chows', descZh: '全順子無刻子', descEn: '4 chows + 1 pair' },
      { fan: '1', zh: '門前清 / 自摸', en: 'Concealed / Self-Drawn', descZh: '無吃碰明槓 / 自己摸胡', descEn: 'No open melds / self-drawn' },
      { fan: '1', zh: '正花 / 無花', en: 'Seat Flower / No Flowers', descZh: '對應門風花牌或無花', descEn: 'Matching flower or zero flowers' },
      { fan: '1', zh: '番子刻子', en: 'Dragon / Wind Pung', descZh: '中發白、圈風或門風刻子（雙番東 2 番）', descEn: 'Dragon, round, or seat wind pung' },
      { fan: '1', zh: '搶槓 / 槓上開花 / 海底撈月', en: 'Special Win', descZh: '特殊胡牌各加 1 番', descEn: 'Robbing kong, kong bloom, last tile' },
      { fan: '2', zh: '一台花', en: 'Full Flower Set', descZh: '春夏秋冬或梅蘭菊竹四張齊', descEn: 'All 4 seasons or 4 plants' },
      { fan: '3', zh: '碰碰胡 (對對胡)', en: 'All Pungs', descZh: '全刻子加一對眼', descEn: '4 pungs/kongs + 1 pair' },
      { fan: '3', zh: '混一色', en: 'Half Flush', descZh: '單一花色配字牌', descEn: 'One suit + honors' },
    ],
  },
  {
    titleZh: '中高番牌型 (4 – 7 番)',
    titleEn: 'Mid-High Patterns (4 – 7 Fan)',
    items: [
      { fan: '4', zh: '花么九', en: 'Mixed Terminals', descZh: '全由 1、9 及字牌組成', descEn: 'Only 1s, 9s, and honors' },
      { fan: '5', zh: '小三元', en: 'Little Three Dragons', descZh: '中發白兩刻一對眼', descEn: '2 dragon pungs + 1 dragon pair' },
      { fan: '6', zh: '小四喜', en: 'Little Four Winds', descZh: '東南西北三刻一對眼', descEn: '3 wind pungs + 1 wind pair' },
      { fan: '7', zh: '清一色', en: 'Full Flush', descZh: '全部同一花色無字牌', descEn: 'Single suit only, no honors' },
    ],
  },
  {
    titleZh: '滿胡 / 大牌 (8 – 13 番)',
    titleEn: 'Limit Hands (8 – 13 Fan)',
    items: [
      { fan: '8', zh: '大三元', en: 'Big Three Dragons', descZh: '中發白三組刻子', descEn: 'Pungs of all 3 dragons' },
      { fan: '8', zh: '坎坎胡', en: 'Four Concealed Pungs', descZh: '門清自摸四暗刻', descEn: '4 concealed pungs (self-drawn)' },
      { fan: '8', zh: '花胡 (七搶一 / 八仙過海)', en: 'All Flowers', descZh: '集齊七或八隻花', descEn: '7 or 8 flower tiles' },
      { fan: '10', zh: '字一色 / 清么九', en: 'All Honors / All Terminals', descZh: '全字牌或全一與九', descEn: 'Only honors or only 1s & 9s' },
      { fan: '10', zh: '九蓮寶燈', en: 'Nine Gates', descZh: '清一色 1112345678999 聽九門', descEn: '1112345678999 in one suit' },
      { fan: '13', zh: '大四喜 / 十三么 / 十八羅漢', en: 'Big Four Winds / 13 Orphans / 4 Kongs', descZh: '最高封頂役滿牌型', descEn: 'Top limit hands' },
    ],
  },
];
