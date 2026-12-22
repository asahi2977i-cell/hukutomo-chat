"use client";

import { useEffect } from "react";
import type { Verdict } from "@/lib/chatResponse";
import type { FashionNote } from "@/lib/notes";

export const VERDICT_STYLES: Record<Verdict, string> = {
  アリ: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  一晩考えよう: "bg-amber-50 text-amber-700 ring-amber-200",
  今回は見送り: "bg-zinc-100 text-zinc-600 ring-zinc-200",
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("ja-JP", { year: "numeric", month: "numeric", day: "numeric" });
}

type Props = {
  open: boolean;
  notes: FashionNote[];
  loading: boolean;
  error: string | null;
  deletingId: string | null;
  onClose: () => void;
  onDelete: (note: FashionNote) => void;
};

/** 服ノート（保存図鑑）のボトムシート */
export function NoteSheet({ open, notes, loading, error, deletingId, onClose, onDelete }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label="服ノート">
      <button
        type="button"
        aria-label="服ノートを閉じる"
        onClick={onClose}
        className="absolute inset-0 bg-black/30"
      />
      <div className="relative flex max-h-[85dvh] w-full max-w-xl flex-col rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
          <h2 className="text-base font-bold">
            服ノート
            <span className="ml-2 text-xs font-normal text-zinc-400">{notes.length}件</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-3 py-1 text-sm text-zinc-500 active:bg-zinc-100"
          >
            閉じる
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3">
          {error && (
            <p className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          {loading && notes.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-400">読み込み中…</p>
          ) : notes.length === 0 ? (
            <p className="py-10 text-center text-sm leading-relaxed text-zinc-500">
              気になる服のカードを保存すると、
              <br />
              ここに図鑑みたいに溜まっていくよ。
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {notes.map((note) => (
                <li
                  key={note.id}
                  className="flex gap-3 rounded-xl border border-zinc-200 bg-white p-3 text-sm"
                >
                  {note.thumbnailData ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={note.thumbnailData}
                      alt=""
                      className="h-20 w-20 shrink-0 rounded-lg border border-zinc-100 object-cover"
                    />
                  ) : (
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-xs text-zinc-400">
                      写真なし
                    </div>
                  )}
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${VERDICT_STYLES[note.verdict]}`}
                      >
                        {note.verdict}
                      </span>
                      <p className="truncate font-medium">{note.headline}</p>
                    </div>
                    <p className="text-[13px] leading-relaxed text-zinc-700">{note.story}</p>
                    <div className="mt-auto flex items-center justify-between pt-1">
                      <span className="text-[11px] text-zinc-400">{formatDate(note.createdAt)}</span>
                      <button
                        type="button"
                        onClick={() => onDelete(note)}
                        disabled={deletingId === note.id}
                        className="rounded-full px-2 py-0.5 text-[11px] text-zinc-400 active:bg-zinc-100 disabled:opacity-40"
                      >
                        {deletingId === note.id ? "削除中…" : "削除"}
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
