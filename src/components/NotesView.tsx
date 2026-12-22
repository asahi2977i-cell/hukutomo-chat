"use client";

import { useState } from "react";
import { SectionTitle, VerdictBadge } from "@/components/ui";
import type { Verdict } from "@/lib/chatResponse";
import type { FashionNote } from "@/lib/notes";
import type { NotesStore } from "@/lib/useNotes";

const FILTERS: { label: string; verdict: Verdict | null }[] = [
  { label: "すべて", verdict: null },
  { label: "アリ", verdict: "アリ" },
  { label: "一晩考えよう", verdict: "一晩考えよう" },
  { label: "見送り", verdict: "今回は見送り" },
];

/** 2026.12.23 の形。日付が壊れていたら空文字 */
export function formatNoteDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

/** 服ノート（ビジュアル図鑑）タブ */
export function NotesView({
  store,
  onOpen,
  onScan,
}: {
  store: NotesStore;
  onOpen: (note: FashionNote) => void;
  onScan: () => void;
}) {
  const [filter, setFilter] = useState<Verdict | null>(null);
  const { notes, loading, error } = store;
  const shown = filter ? notes.filter((n) => n.verdict === filter) : notes;

  return (
    <div className="mx-auto max-w-3xl px-4 pb-6 pt-6">
      <SectionTitle en="My archive" ja="自分の服図鑑" aside={`${shown.length} / ${notes.length} 件`} />
      <div role="group" aria-label="判定で絞り込む" className="flex flex-wrap gap-1.5 pb-5">
        {FILTERS.map(({ label, verdict }) => {
          const active = filter === verdict;
          return (
            <button
              key={label}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(verdict)}
              className={`h-9 whitespace-nowrap rounded-full border px-3 text-xs font-medium ${
                active ? "border-ink bg-ink text-white" : "border-line bg-white"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {loading && !notes.length ? (
        <p className="meta py-20 text-center text-muted">Loading archive...</p>
      ) : !notes.length ? (
        !error && (
          <div className="flex flex-col items-center gap-6 border-t border-line py-20 text-center">
            <p className="text-sm leading-relaxed text-muted">
              気になる服のカルテを保存すると、
              <br />
              ここに図鑑みたいに溜まっていくよ。
            </p>
            <button type="button" onClick={onScan} className="btn-primary h-12 px-8 text-sm font-bold">
              最初の1着をスキャン
            </button>
          </div>
        )
      ) : !shown.length ? (
        <p className="border-t border-line py-20 text-center text-sm text-muted">この判定の服は、まだないみたい。</p>
      ) : (
        <ul key={filter ?? "all"} className="rise-in grid grid-cols-2 gap-x-2.5 gap-y-6 sm:grid-cols-3">
          {shown.map((note) => (
            <li key={note.id} className="min-w-0">
              <button type="button" onClick={() => onOpen(note)} className="block w-full text-left">
                {note.thumbnailData ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={note.thumbnailData} alt="" className="aspect-[4/5] w-full rounded-2xl border border-line object-cover" />
                ) : (
                  <span className="flex aspect-[4/5] w-full flex-col justify-between overflow-hidden rounded-2xl border border-line p-3">
                    <span aria-hidden className="meta text-muted">
                      Text only
                    </span>
                    <span className="line-clamp-5 font-mono text-lg font-bold leading-snug tracking-tight">{note.headline}</span>
                  </span>
                )}
                <span className="mt-2.5 flex items-center justify-between gap-1">
                  <VerdictBadge verdict={note.verdict} />
                  <span className="font-mono text-[10px] text-muted">{formatNoteDate(note.createdAt)}</span>
                </span>
                {note.thumbnailData && (
                  <span className="mt-1.5 line-clamp-2 text-[13px] font-bold leading-snug tracking-tight">{note.headline}</span>
                )}
                <span className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted">{note.story}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
