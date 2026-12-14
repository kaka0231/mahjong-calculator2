import { GoogleGenAI } from '@google/genai';

interface AnalyzeHandContext {
  winType?: 'auto' | 'self-drawn' | 'discard';
  roundWind?: 'auto' | 'east' | 'south' | 'west' | 'north';
  seatWind?: 'auto' | 'east' | 'south' | 'west' | 'north';
  extraConditions?: string[];
  maxFan?: number;
}

interface AnalyzeHandRequest {
  imageBase64?: string;
  mimeType?: string;
  lang?: 'zh' | 'en';
  context?: AnalyzeHandContext;
}

const WIND_LABELS: Record<string, string> = {
  east: '東 (East)',
  south: '南 (South)',
  west: '西 (West)',
  north: '北 (North)',
};

const EXTRA_CONDITION_LABELS: Record<string, string> = {
  concealed: '門前清 (Concealed Hand / 門清)',
  'kong-bloom': '槓上開花 (Win on Kong Replacement)',
  'last-tile': '海底撈月 (Last Tile Win)',
  'robbing-kong': '搶槓 (Robbing a Kong)',
  'no-flowers': '無花 (No Flowers)',
};

export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error('[analyze-hand] GEMINI_API_KEY is not configured');
    return Response.json(
      {
        error: 'MISSING_API_KEY',
        message: 'GEMINI_API_KEY is not configured on the server.',
      },
      { status: 500 }
    );
  }

  let body: AnalyzeHandRequest;
  try {
    body = (await request.json()) as AnalyzeHandRequest;
  } catch {
    return Response.json(
      { error: 'INVALID_JSON', message: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  const rawBase64 = body.imageBase64?.trim();
  if (!rawBase64) {
    return Response.json(
      { error: 'MISSING_IMAGE', message: 'imageBase64 is required.' },
      { status: 400 }
    );
  }

  // Strip optional data URL prefix if sent by client
  const cleanedBase64 = rawBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
  const mimeType = body.mimeType && body.mimeType.startsWith('image/')
    ? body.mimeType
    : 'image/jpeg';
  const lang = body.lang === 'en' ? 'en' : 'zh';
  const ctx = body.context || {};

  const conditionLines: string[] = [];
  if (ctx.winType && ctx.winType !== 'auto') {
    conditionLines.push(`Win type: ${ctx.winType === 'self-drawn' ? '自摸 (Self-Drawn)' : '出銃/食糊 (Win by Discard)'}`);
  } else {
    conditionLines.push('Win type: Auto-detect from image if possible (default to discard if unclear).');
  }

  if (ctx.roundWind && ctx.roundWind !== 'auto') {
    conditionLines.push(`Round Wind (圈風): ${WIND_LABELS[ctx.roundWind] || ctx.roundWind}`);
  }
  if (ctx.seatWind && ctx.seatWind !== 'auto') {
    conditionLines.push(`Seat Wind (門風): ${WIND_LABELS[ctx.seatWind] || ctx.seatWind}`);
  }
  if (ctx.extraConditions && ctx.extraConditions.length > 0) {
    const labels = ctx.extraConditions.map((c) => EXTRA_CONDITION_LABELS[c] || c);
    conditionLines.push(`Extra declared conditions: ${labels.join(', ')}`);
  }
  if (typeof ctx.maxFan === 'number' && ctx.maxFan > 0) {
    conditionLines.push(`Table cap (封頂): ${ctx.maxFan} fan (still calculate true totalFan, and mention if capped).`);
  }

  const prompt = `You are an expert Hong Kong (Cantonese) Mahjong (香港麻雀 / 廣東牌) referee and hand evaluator.
Analyze the uploaded photo of a winning Mahjong hand and calculate its Hong Kong Mahjong fan (番數) accurately.

User-provided context:
${conditionLines.join('\n')}

Standard Hong Kong Mahjong Fan Reference:
- 平胡 (All Chows / Ping Wu): 1 fan
- 門前清 (Concealed Hand): 1 fan (only if fully concealed, no exposed melds)
- 自摸 (Self-Drawn): 1 fan
- 無花 (No Flowers): 1 fan (only if no flower tiles and table rules apply; note in caveats if unsure)
- 正花 (Seat Flower): 1 fan each; 一台花 (Full Flower Set of 4): 2 fan; 七搶一/八仙過海: 8 fan
- 番子刻子 (Dragon Pung: 中/發/白): 1 fan each; 圈風刻 / 門風刻: 1 fan each (2 fan if both)
- 碰碰胡 (All Pungs / 對對胡): 3 fan
- 混一色 (Half Flush): 3 fan
- 清一色 (Full Flush): 7 fan
- 花么九 (Mixed Terminals): 4 fan (with 碰碰胡 usually counted together or 4 fan total — be consistent and clear)
- 小三元 (Little Three Dragons): 5 fan; 大三元 (Big Three Dragons): 8 fan
- 小四喜 (Little Four Winds): 6 fan; 大四喜 (Big Four Winds): 13 fan
- 字一色 (All Honors): 10 fan
- 清么九 (All Terminals): 10 fan
- 十三么 (Thirteen Orphans): 13 fan
- 九蓮寶燈 (Nine Gates): 10 fan
- 坎坎胡 (Four Concealed Pungs): 8 fan
- 十八羅漢 (Four Kongs): 13 fan
- 槓上開花 / 海底撈月 / 搶槓: +1 fan each
- 雞胡 (Chicken Hand): 0 fan if no other patterns apply

Instructions:
1. Carefully inspect every visible Mahjong tile in the photo. Separate concealed hand tiles, exposed melds (吃/碰/槓), and flower tiles (花牌).
2. Use Traditional Chinese tile names (e.g. 一萬, 五筒, 九索, 東, 南, 西, 北, 紅中, 發財, 白板, 春, 夏, 梅, 蘭) when lang is 'zh', or concise English names with Chinese in parentheses when lang is 'en'.
3. Identify every valid Hong Kong Mahjong scoring pattern (番型) without double-counting mutually exclusive patterns (e.g., 清一色 does not also add 混一色; 大三元 does not also add individual dragon pungs).
4. Compute totalFan as the exact sum of the patterns listed.
5. Write 'summary', 'reason', and 'notes' in ${lang === 'zh' ? 'Traditional Chinese (繁體中文 / 粵語常用麻雀術語)' : 'English'}.
6. If the image does not show Mahjong tiles or is too blurry to identify, set isValidHand to false and explain why in notes.`;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      input: [
        { type: 'text', text: prompt },
        { type: 'image', data: cleanedBase64, mime_type: mimeType },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            isValidHand: {
              type: 'boolean',
              description: 'Whether a Mahjong hand was recognizable in the photo.',
            },
            tiles: {
              type: 'object',
              properties: {
                hand: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'List of main hand tiles recognized.',
                },
                melds: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'List of exposed melds (chows/pungs/kongs) recognized, e.g. "碰 紅中".',
                },
                flowers: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'List of flower/season tiles recognized, if any.',
                },
              },
              required: ['hand', 'melds', 'flowers'],
            },
            patterns: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  nameZh: { type: 'string', description: 'Traditional Chinese pattern name, e.g. 混一色' },
                  nameEn: { type: 'string', description: 'English pattern name, e.g. Half Flush' },
                  fan: { type: 'integer', description: 'Fan value for this pattern' },
                  reason: { type: 'string', description: 'Brief reason why this pattern applies' },
                },
                required: ['nameZh', 'nameEn', 'fan', 'reason'],
              },
            },
            totalFan: {
              type: 'integer',
              description: 'Total fan count equal to the sum of all pattern fan values.',
            },
            suggestedWinType: {
              type: 'string',
              enum: ['self-drawn', 'discard'],
              description: 'Whether the hand appears to be self-drawn or discard.',
            },
            summary: {
              type: 'string',
              description: 'Short 1-sentence summary of what the winning hand is.',
            },
            confidence: {
              type: 'string',
              enum: ['high', 'medium', 'low'],
              description: 'Confidence level of tile recognition.',
            },
            notes: {
              type: 'string',
              description: 'Any caveats, assumptions (e.g. seat wind / flowers), or unclear tiles.',
            },
          },
          required: [
            'isValidHand',
            'tiles',
            'patterns',
            'totalFan',
            'suggestedWinType',
            'summary',
            'confidence',
            'notes',
          ],
        },
      },
    });

    const outputText = interaction.output_text;
    if (!outputText) {
      console.error('[analyze-hand] Empty output_text from Gemini');
      return Response.json(
        { error: 'EMPTY_RESPONSE', message: 'Model returned an empty response.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(outputText);
    return Response.json(parsed, { status: 200 });
  } catch (err) {
    console.error('[analyze-hand] Gemini analysis failed:', err);
    return Response.json(
      {
        error: 'ANALYSIS_FAILED',
        message: err instanceof Error ? err.message : 'Failed to analyze image.',
      },
      { status: 500 }
    );
  }
}
