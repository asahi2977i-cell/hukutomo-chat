import { SaveButton, VerdictBadge } from "@/components/ui";
import type { ChatCard } from "@/lib/chatResponse";
import type { SaveState } from "@/lib/useNotes";

function Row({ en, ja, children }: { en: string; ja: string; children: string }) {
  return (
    <div className="grid grid-cols-[76px_1fr] gap-3 border-t border-line py-3">
      <dt>
        <span aria-hidden className="meta block text-muted">
          {en}
        </span>
        <span className="mt-0.5 block text-[11px] text-muted">{ja}</span>
      </dt>
      <dd className="text-sm leading-relaxed">{children}</dd>
    </div>
  );
}

/** 判定・ルーツ・素材・サイズをまとめた鑑定カルテ */
export function DiagnosisCard({
  card,
  label,
  saveState,
  onSave,
}: {
  card: ChatCard;
  label: string;
  saveState?: SaveState;
  onSave: () => void;
}) {
  return (
    <article className="rise-in rounded-2xl border border-line bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <span aria-hidden className="meta text-muted">
          {label}
        </span>
        <VerdictBadge verdict={card.verdict} />
      </div>
      <h3 className="pb-4 pt-3 text-[19px] font-black leading-snug tracking-tight">{card.headline}</h3>
      <dl>
        <Row en="Roots" ja="ルーツ">
          {card.story}
        </Row>
        {card.materialNote && (
          <Row en="Material" ja="素材・年代">
            {card.materialNote}
          </Row>
        )}
        <Row en="Fit" ja="ひとこと">
          {card.fitNote}
        </Row>
      </dl>
      <SaveButton state={saveState} onSave={onSave} className="pt-1" />
    </article>
  );
}
