"use client";

import { useEffect, useRef } from "react";
import { formatNoteDate } from "@/components/NotesView";
import { VerdictBadge } from "@/components/ui";
import type { FashionNote } from "@/lib/notes";

/** 服ノート1件の詳細ボトムシート */
export function NoteDetailSheet({
  note,
  deleting,
  error,
  onClose,
  onAsk,
  onDelete,
}: {
  note: FashionNote;
  deleting: boolean;
  error: string | null;
  onClose: () => void;
  onAsk: () => void;
  onDelete: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={note.headline}>
      <div aria-hidden onClick={onClose} className="fade-in absolute inset-0 bg-zinc-950/40" />
      <div ref={panelRef} tabIndex={-1} className="sheet-in relative outline-none! flex max-h-[90dvh] w-full max-w-xl flex-col rounded-t-3xl bg-white">
        <div className="flex shrink-0 items-center justify-between py-1.5 pl-5 pr-3">
          <span className="text-xs text-muted">
            <span className="font-mono">{formatNoteDate(note.createdAt)}</span> にメモ
          </span>
          <button type="button" onClick={onClose} className="h-11 rounded-full px-3 text-sm font-medium">
            閉じる
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">
          {note.thumbnailData && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={note.thumbnailData}
              alt="保存した服の写真"
              className="mx-auto mb-5 max-h-[42dvh] w-full rounded-2xl border border-line object-contain"
            />
          )}
          <VerdictBadge verdict={note.verdict} />
          <h2 className="pb-4 pt-2.5 text-xl font-black leading-snug tracking-tight">{note.headline}</h2>
          <dl>
            <div className="border-t border-line py-3.5">
              <dt className="text-xs text-muted">由来・元ネタ</dt>
              <dd className="mt-1 whitespace-pre-line text-[15px] leading-relaxed">{note.story}</dd>
            </div>
            <div className="border-t border-line py-3.5">
              <dt className="text-xs text-muted">サイズ・着こなし</dt>
              <dd className="mt-1 text-[15px] leading-relaxed">{note.fitNote}</dd>
            </div>
          </dl>
          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2 border-t border-line px-5 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3">
          <button type="button" onClick={onDelete} disabled={deleting} className="h-12 shrink-0 px-3 text-sm text-muted">
            {deleting ? "削除中…" : "削除"}
          </button>
          <button type="button" onClick={onAsk} className="btn-primary h-12 flex-1 text-sm font-bold">
            この服についてもっと聞く
          </button>
        </div>
      </div>
    </div>
  );
}
