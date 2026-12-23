import { SaveButton, VerdictBadge } from "@/components/ui";
import type { ChatCard } from "@/lib/chatResponse";
import type { SaveState } from "@/lib/useNotes";

function Row({ label, children }: { label: string; children: string }) {
  return (
    <div className="border-t border-line py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-sm leading-relaxed">{children}</dd>
    </div>
  );
}

/** 判定・ルーツ・素材・サイズをまとめた、服友からのメモ */
export function DiagnosisCard({
  card,
  saveState,
  onSave,
}: {
  card: ChatCard;
  saveState?: SaveState;
  onSave: () => void;
}) {
  return (
    <article className="rise-in rounded-2xl border border-line bg-white p-4">
      <VerdictBadge verdict={card.verdict} />
      <h3 className="pb-4 pt-2.5 text-[19px] font-black leading-snug tracking-tight">{card.headline}</h3>
      <dl>
        <Row label="由来・元ネタ">
          {card.story}
        </Row>
        {card.materialNote && (
          <Row label="素材・年代">
            {card.materialNote}
          </Row>
        )}
        <Row label="サイズ・着こなし">
          {card.fitNote}
        </Row>
      </dl>
      <SaveButton state={saveState} onSave={onSave} className="pt-1" />
    </article>
  );
}
