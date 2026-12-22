// 服ノート（保存図鑑）の型と入力チェック。サーバー・画面の両方から使う。

import { VERDICTS, type Verdict } from "@/lib/chatResponse";

export type FashionNote = {
  id: string;
  verdict: Verdict;
  headline: string;
  story: string;
  fitNote: string;
  thumbnailData: string | null; // data:image/jpeg;base64,...
  createdAt: string;
};

export type NewNoteInput = {
  clientId: string;
  verdict: Verdict;
  headline: string;
  story: string;
  fitNote: string;
  thumbnailData: string | null;
};

// 長辺360px・JPEG 0.7 のサムネは通常 20〜60KB 程度。余裕を見て data URL で 200KB まで
export const MAX_THUMBNAIL_LENGTH = 200_000;
export const MAX_NOTES = 50;

const CLIENT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// fashion_notes.id は uuid 型（2026-12-22 の往復テストで確認）
const NOTE_ID_PATTERN = CLIENT_ID_PATTERN;
const THUMBNAIL_PATTERN = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export function isValidClientId(value: unknown): value is string {
  return typeof value === "string" && CLIENT_ID_PATTERN.test(value);
}

export function isValidNoteId(value: unknown): value is string {
  return typeof value === "string" && NOTE_ID_PATTERN.test(value);
}

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (!s || Array.from(s).length > maxLength) return null;
  return s;
}

/** POST /api/notes の本文を検証する。問題があればエラーメッセージを返す。 */
export function parseNewNote(body: unknown): NewNoteInput | string {
  if (!body || typeof body !== "object") return "リクエストの形式が正しくありません。";
  const b = body as Record<string, unknown>;
  if (!isValidClientId(b.clientId)) return "clientId が正しくありません。";
  const verdict = VERDICTS.find((v) => v === b.verdict);
  if (!verdict) return "verdict が正しくありません。";
  const headline = cleanText(b.headline, 40);
  const story = cleanText(b.story, 160);
  const fitNote = cleanText(b.fitNote, 160);
  if (!headline || !story || !fitNote) return "カードの内容が正しくありません。";

  let thumbnailData: string | null = null;
  if (b.thumbnailData != null) {
    if (typeof b.thumbnailData !== "string") return "サムネイルの形式が正しくありません。";
    if (b.thumbnailData.length > MAX_THUMBNAIL_LENGTH) return "サムネイルが大きすぎます。";
    if (!THUMBNAIL_PATTERN.test(b.thumbnailData)) return "サムネイルの形式が正しくありません。";
    thumbnailData = b.thumbnailData;
  }
  return { clientId: b.clientId, verdict, headline, story, fitNote, thumbnailData };
}
