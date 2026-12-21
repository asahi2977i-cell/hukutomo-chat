// /api/chat の返答の型と、AIの出力(JSON)を安全に取り出す処理。

export const VERDICTS = ["アリ", "一晩考えよう", "今回は見送り"] as const;
export type Verdict = (typeof VERDICTS)[number];

export type ChatCard = {
  verdict: Verdict;
  headline: string;
  story: string;
  fitNote: string;
};

export type ChatResponse = {
  reply: string;
  card: ChatCard | null;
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
          },
          required: ["verdict", "headline", "story", "fitNote"],
        },
      ],
    },
    chips: { type: "array", items: { type: "string" } },
  },
  required: ["reply", "card", "chips"],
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
  return { verdict, headline, story, fitNote };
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
