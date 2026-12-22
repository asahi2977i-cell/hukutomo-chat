import { VERDICT_STYLES } from "@/components/NoteSheet";
import type { ChatCard } from "@/lib/chatResponse";

export type SaveState = { status: "saving" } | { status: "saved"; noteId: string };

/** 判定＆ルーツのミニカード。服の下げ札のような見た目にしている */
export function MiniCard({
  card,
  saveState,
  onSave,
}: {
  card: ChatCard;
  saveState?: SaveState;
  onSave: () => void;
}) {
  return (
    <div className="w-full max-w-[88%] rounded-md border border-line bg-card text-sm shadow-[0_2px_0_var(--color-line)]">
      <div className="flex items-start gap-3 px-4 pb-3 pt-3.5">
        <span
          aria-hidden
          className="mt-1 h-3 w-3 shrink-0 rounded-full border-2 border-line bg-paper"
        />
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <span
            className={`rounded-sm px-2 py-0.5 text-xs font-bold ring-1 ring-inset ${VERDICT_STYLES[card.verdict]}`}
          >
            {card.verdict}
          </span>
          <p className="text-[15px] font-bold leading-snug">{card.headline}</p>
        </div>
      </div>
      <dl className="mx-4 flex flex-col gap-2.5 border-t border-dashed border-seam py-3 leading-relaxed">
        <div>
          <dt className="text-xs font-bold text-denim">ルーツ・元ネタ</dt>
          <dd className="mt-0.5">{card.story}</dd>
        </div>
        <div className="text-[13px] text-muted">
          <dt className="text-xs font-bold">サイズ・ひとこと</dt>
          <dd className="mt-0.5">{card.fitNote}</dd>
        </div>
      </dl>
      <button
        type="button"
        onClick={onSave}
        disabled={!!saveState}
        className="w-full rounded-b-md border-t border-line py-2.5 text-[13px] font-bold text-ink transition-colors active:bg-paper disabled:font-normal disabled:text-muted"
      >
        {saveState?.status === "saved" ? "保存済み ✓" : saveState?.status === "saving" ? "保存中…" : "ノートに保存"}
      </button>
    </div>
  );
}
