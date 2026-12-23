"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_WARDROBE_ITEMS, type ChatCard, type WardrobeItem } from "@/lib/chatResponse";
import { makeThumbnail } from "@/lib/imageCompress";
import type { FashionNote } from "@/lib/notes";

// 服ノート（/api/notes）の読み込み・保存・削除。

export type SaveState =
  | { status: "saving" }
  | { status: "saved"; noteId: string }
  | { status: "error"; message: string };

const CLIENT_ID_KEY = "fukutomo:clientId";
const MAX_STORY_LENGTH = 160; // /api/notes の上限

// 端末ごとの匿名ID。初回だけ作って localStorage に保持する
function getOrCreateClientId(): string {
  const saved = localStorage.getItem(CLIENT_ID_KEY);
  if (saved) return saved;
  const id =
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : // http で開いたとき（実機のLAN確認など）は randomUUID が使えないので自前で作る
        "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
          (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16),
        );
  localStorage.setItem(CLIENT_ID_KEY, id);
  return id;
}

// 素材・年代メモの列はDBに無いので、上限に収まるときだけルーツの末尾に足して残す
function storyForNote(card: ChatCard): string {
  if (!card.materialNote) return card.story;
  const joined = `${card.story}\n素材・年代: ${card.materialNote}`;
  return Array.from(joined).length <= MAX_STORY_LENGTH ? joined : card.story;
}

function messageOf(err: unknown, fallback: string): string {
  // TypeError は fetch の通信エラー
  if (err instanceof TypeError) return `${fallback}電波の状態を確認してください。`;
  return err instanceof Error ? err.message : fallback;
}

export function useNotes() {
  const [notes, setNotes] = useState<FashionNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [saveStates, setSaveStates] = useState<Record<string, SaveState>>({});
  const clientIdRef = useRef<string | null>(null);

  const getClientId = useCallback(() => {
    clientIdRef.current ??= getOrCreateClientId();
    return clientIdRef.current;
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/notes?clientId=${encodeURIComponent(getClientId())}`);
        const data = (await res.json().catch(() => ({}))) as { notes?: FashionNote[]; error?: string };
        if (cancelled) return;
        if (!res.ok || !Array.isArray(data.notes)) throw new Error(data.error || "ノートを読み込めませんでした。");
        const loaded = data.notes;
        // 読み込み中に保存された分を消さない
        setNotes((prev) => [...prev.filter((n) => !loaded.some((l) => l.id === n.id)), ...loaded]);
      } catch (err) {
        if (!cancelled) setError(messageOf(err, "ノートを読み込めませんでした。"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getClientId]);

  /** key は保存ボタンごとの識別子。同じ key の二重保存を防ぐ */
  async function save(key: string, card: ChatCard, image?: string) {
    const current = saveStates[key];
    if (current && current.status !== "error") return;
    setSaveStates((prev) => ({ ...prev, [key]: { status: "saving" } }));
    try {
      // サムネ作成に失敗しても、カードの文字だけは保存する
      const thumbnailData = image ? await makeThumbnail(image).catch(() => null) : null;
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: getClientId(),
          verdict: card.verdict,
          headline: card.headline,
          story: storyForNote(card),
          fitNote: card.fitNote,
          thumbnailData,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { note?: FashionNote; error?: string };
      if (!res.ok || !data.note) throw new Error(data.error || "ノートに保存できませんでした。");
      const note = data.note;
      setNotes((prev) => [note, ...prev]);
      setSaveStates((prev) => ({ ...prev, [key]: { status: "saved", noteId: note.id } }));
    } catch (err) {
      const message = messageOf(err, "ノートに保存できませんでした。");
      setSaveStates((prev) => ({ ...prev, [key]: { status: "error", message } }));
    }
  }

  /** 削除できたら true */
  async function remove(note: FashionNote): Promise<boolean> {
    if (deletingId) return false;
    setDeletingId(note.id);
    try {
      const params = new URLSearchParams({ id: note.id, clientId: getClientId() });
      const res = await fetch(`/api/notes?${params}`, { method: "DELETE" });
      // 404 はすでに消えているので、一覧からは外す
      if (!res.ok && res.status !== 404) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "削除できませんでした。");
      }
      setNotes((prev) => prev.filter((n) => n.id !== note.id));
      // 元のカードを再び保存できるように戻す
      setSaveStates((prev) =>
        Object.fromEntries(
          Object.entries(prev).filter(([, s]) => !(s.status === "saved" && s.noteId === note.id)),
        ),
      );
      setError(null);
      return true;
    } catch (err) {
      setError(messageOf(err, "削除できませんでした。"));
      return false;
    } finally {
      setDeletingId(null);
    }
  }

  // 毎回の相談に添える要約。読み込めていないときは「0件」と区別するため undefined
  const wardrobe: WardrobeItem[] | undefined =
    loading || (error && !notes.length)
      ? undefined
      : notes.slice(0, MAX_WARDROBE_ITEMS).map((n) => ({ headline: n.headline, roots: n.story, verdict: n.verdict }));

  return { notes, wardrobe, loading, error, deletingId, saveStates, save, remove };
}

export type NotesStore = ReturnType<typeof useNotes>;
