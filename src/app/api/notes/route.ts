import type { NextRequest } from "next/server";
import type { Verdict } from "@/lib/chatResponse";
import {
  MAX_NOTES,
  isValidClientId,
  isValidNoteId,
  parseNewNote,
  type FashionNote,
} from "@/lib/notes";
import { getSupabaseServer } from "@/lib/supabaseServer";

// Phase 3: 服ノート（保存図鑑）。端末ごとの匿名 client_id で public.fashion_notes を読み書きする。

const TABLE = "fashion_notes";
const COLUMNS = "id, verdict, headline, story, fit_note, thumbnail_data, created_at";
// サムネ込みのJSONでも十分に収まる上限（Vercel の 4.5MB 制限より小さく）
const MAX_BODY_BYTES = 300_000;

type NoteRow = {
  id: string | number;
  verdict: Verdict;
  headline: string;
  story: string;
  fit_note: string;
  thumbnail_data: string | null;
  created_at: string;
};

function toNote(row: NoteRow): FashionNote {
  return {
    id: String(row.id),
    verdict: row.verdict,
    headline: row.headline,
    story: row.story,
    fitNote: row.fit_note,
    thumbnailData: row.thumbnail_data,
    createdAt: row.created_at,
  };
}

function errorResponse(status: number, error: string) {
  return Response.json({ error }, { status });
}

function notConfigured() {
  return errorResponse(500, "ノートの保存先が設定されていません。");
}

// ログには操作名とSupabaseのエラーコードだけを残す（キーやノート内容は出さない）
function logDbError(op: string, error: { code?: string; message?: string }) {
  console.error(`[notes] ${op} failed: code=${error.code ?? "unknown"}`);
}

export async function GET(request: NextRequest) {
  const clientId = request.nextUrl.searchParams.get("clientId");
  if (!isValidClientId(clientId)) return errorResponse(400, "clientId が正しくありません。");
  const supabase = getSupabaseServer();
  if (!supabase) return notConfigured();

  const { data, error } = await supabase
    .from(TABLE)
    .select(COLUMNS)
    .eq("client_id", clientId)
    .order("created_at", { ascending: false })
    .limit(MAX_NOTES);
  if (error) {
    logDbError("select", error);
    return errorResponse(500, "ノートを読み込めませんでした。");
  }
  return Response.json({ notes: (data as NoteRow[]).map(toNote) });
}

export async function POST(request: NextRequest) {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) return errorResponse(400, "データが大きすぎます。");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "リクエストの形式が正しくありません。");
  }
  const input = parseNewNote(body);
  if (typeof input === "string") return errorResponse(400, input);

  const supabase = getSupabaseServer();
  if (!supabase) return notConfigured();

  const { data, error } = await supabase
    .from(TABLE)
    .insert({
      client_id: input.clientId,
      verdict: input.verdict,
      headline: input.headline,
      story: input.story,
      fit_note: input.fitNote,
      thumbnail_data: input.thumbnailData,
    })
    .select(COLUMNS)
    .single();
  if (error) {
    logDbError("insert", error);
    return errorResponse(500, "ノートに保存できませんでした。");
  }
  return Response.json({ note: toNote(data as NoteRow) }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const id = params.get("id");
  const clientId = params.get("clientId");
  if (!isValidNoteId(id) || !isValidClientId(clientId)) {
    return errorResponse(400, "id または clientId が正しくありません。");
  }
  const supabase = getSupabaseServer();
  if (!supabase) return notConfigured();

  // id と client_id の両方が一致するものだけ消す（他の端末のノートは消せない）
  const { data, error } = await supabase
    .from(TABLE)
    .delete()
    .eq("id", id)
    .eq("client_id", clientId)
    .select("id");
  if (error) {
    logDbError("delete", error);
    return errorResponse(500, "ノートを削除できませんでした。");
  }
  if (!data?.length) return errorResponse(404, "ノートが見つかりませんでした。");
  return Response.json({ deleted: String(data[0].id) });
}
