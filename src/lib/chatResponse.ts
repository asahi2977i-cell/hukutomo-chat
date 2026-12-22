// /api/chat の返答の型と、AIの出力(JSON)を安全に取り出す処理。

export const VERDICTS = ["アリ", "一晩考えよう", "今回は見送り"] as const;
export type Verdict = (typeof VERDICTS)[number];

export type ChatCard = {
  verdict: Verdict;
  headline: string;
  story: string;
  fitNote: string;
  materialNote?: string | null; // 素材・年代の手がかり。読み取れないときは無し
};

export const CHAT_MODES = ["standard", "care_tag", "wardrobe_match", "compare"] as const;
export type ChatMode = (typeof CHAT_MODES)[number];

/** 相性診断で渡す、手持ちの服ノート1件の要約 */
export type WardrobeItem = { headline: string; roots: string; verdict: Verdict };
export const MAX_WARDROBE_ITEMS = 10;

export type CompareSide = {
  name: string;
  pros: string;
  cons: string;
  roots: string;
};

export type Comparison = {
  winner: "A" | "B" | "depends";
  a: CompareSide;
  b: CompareSide;
};

export type ChatResponse = {
  reply: string;
  card: ChatCard | null;
  comparison?: Comparison | null; // compare モードのときだけ
  chips: string[] | null; // null のときは画面側で既定のチップを使う
};

const MAX_CHIP_LENGTH = 12;
const MAX_CHIPS = 3;
const MIN_CHIPS = 2;

// AI に渡す JSON スキーマ（responseJsonSchema 用）
export const CHAT_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    card: {
      anyOf: [
        { type: "null" },
        {
          type: "object",
          properties: {
            verdict: { type: "string", enum: [...VERDICTS] },
            headline: { type: "string" },
            story: { type: "string" },
            fitNote: { type: "string" },
            materialNote: { type: "string" },
          },
          required: ["verdict", "headline", "story", "fitNote", "materialNote"],
        },
      ],
    },
    chips: { type: "array", items: { type: "string" } },
  },
  required: ["reply", "card", "chips"],
} as const;

const COMPARE_SIDE_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string" },
    pros: { type: "string" },
    cons: { type: "string" },
    roots: { type: "string" },
  },
  required: ["name", "pros", "cons", "roots"],
} as const;

export const COMPARE_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    comparison: {
      anyOf: [
        { type: "null" },
        {
          type: "object",
          properties: {
            winner: { type: "string", enum: ["A", "B", "depends"] },
            a: COMPARE_SIDE_SCHEMA,
            b: COMPARE_SIDE_SCHEMA,
          },
          required: ["winner", "a", "b"],
        },
      ],
    },
    chips: { type: "array", items: { type: "string" } },
  },
  required: ["reply", "comparison", "chips"],
} as const;

function charLength(s: string): number {
  return Array.from(s).length;
}

function cleanString(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (!s) return null;
  return Array.from(s).slice(0, maxLength).join("");
}

function parseCard(value: unknown): ChatCard | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const verdict = VERDICTS.find((x) => x === v.verdict);
  const headline = cleanString(v.headline, 40);
  const story = cleanString(v.story, 160);
  const fitNote = cleanString(v.fitNote, 160);
  if (!verdict || !headline || !story || !fitNote) return null;
  return { verdict, headline, story, fitNote, materialNote: cleanString(v.materialNote, 120) };
}

function parseChips(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const chips: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const chip = item.trim();
    if (!chip || charLength(chip) > MAX_CHIP_LENGTH || chips.includes(chip)) continue;
    chips.push(chip);
    if (chips.length === MAX_CHIPS) break;
  }
  return chips.length >= MIN_CHIPS ? chips : null;
}

// コードフェンスや前後の余計な文字を取り除き、最初の { から最後の } までを取り出す
function extractJson(raw: string): string {
  const unfenced = raw.replace(/```(?:json)?/gi, "").trim();
  const start = unfenced.indexOf("{");
  const end = unfenced.lastIndexOf("}");
  return start !== -1 && end > start ? unfenced.slice(start, end + 1) : unfenced;
}

/**
 * AI の生出力を ChatResponse に変換する。
 * パース失敗・型不一致のときは、生テキストを reply にして card / chips を null で返す。
 */
export function parseModelOutput(raw: string): ChatResponse {
  const fallback: ChatResponse = { reply: raw.trim(), card: null, chips: null };
  let data: unknown;
  try {
    data = JSON.parse(extractJson(raw));
  } catch {
    return fallback;
  }
  if (!data || typeof data !== "object") return fallback;
  const obj = data as Record<string, unknown>;
  const reply = cleanString(obj.reply, 400);
  if (!reply) return fallback;
  return { reply, card: parseCard(obj.card), chips: parseChips(obj.chips) };
}

function parseSide(value: unknown): CompareSide | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const name = cleanString(v.name, 40);
  const pros = cleanString(v.pros, 100);
  const cons = cleanString(v.cons, 100);
  const roots = cleanString(v.roots, 160);
  return name && pros && cons && roots ? { name, pros, cons, roots } : null;
}

function parseComparison(value: unknown): Comparison | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const a = parseSide(v.a);
  const b = parseSide(v.b);
  if (!a || !b) return null;
  return { winner: v.winner === "A" || v.winner === "B" ? v.winner : "depends", a, b };
}

/**
 * compare モードの生出力を変換する。
 * 比較データが崩れていても、reply だけは通常テキストとして表示できる形で返す。
 */
export function parseCompareOutput(raw: string): ChatResponse {
  const base = parseModelOutput(raw);
  try {
    const obj = JSON.parse(extractJson(raw)) as Record<string, unknown> | null;
    return { ...base, card: null, comparison: parseComparison(obj?.comparison) };
  } catch {
    // 途中で切れたJSONなどは、そのまま見せずに reply の部分だけを拾う
    const partial = /"reply"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(raw)?.[1];
    let reply = base.reply;
    if (partial) {
      try {
        reply = JSON.parse(`"${partial}"`) as string;
      } catch {
        reply = partial;
      }
    } else if (reply.includes("{")) {
      reply = "うまく比較をまとめられなかったかも。もう一度試してみて。";
    }
    return { reply, card: null, chips: null, comparison: null };
  }
}
