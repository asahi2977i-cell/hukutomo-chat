import { HeroBackdrop } from "@/components/HeroBackdrop";
import { CameraIcon, CompareIcon, FinderCorners, HangerIcon, SectionTitle, TagIcon, VerdictBadge } from "@/components/ui";
import type { ChatMode } from "@/lib/chatResponse";
import type { FashionNote } from "@/lib/notes";
import { SAMPLES, type Sample } from "@/lib/samples";

const RECENT_COUNT = 5;

type Props = {
  busy: boolean;
  isCompressing: boolean;
  error: string | null;
  notes: FashionNote[];
  notesLoading: boolean;
  /** camera: カメラを直接開く / library: 端末の選択メニューを開く */
  onScan: (mode: ChatMode, source: "camera" | "library") => void;
  onCompare: () => void;
  onSample: (sample: Sample) => void;
  onOpenNote: (note: FashionNote) => void;
  onOpenNotes: () => void;
};

/** スキャン（ホーム）タブ */
export function ScanView({
  busy,
  isCompressing,
  error,
  notes,
  notesLoading,
  onScan,
  onCompare,
  onSample,
  onOpenNote,
  onOpenNotes,
}: Props) {
  const utilities = [
    { Icon: CompareIcon, title: ["2着を比較", "どっち買い？"], en: "Versus", onClick: onCompare, disabled: false },
    { Icon: TagIcon, title: ["品質表示タグ", "年代解読"], en: "Care tag", onClick: () => onScan("care_tag", "library"), disabled: busy },
    { Icon: HangerIcon, title: ["手持ち服との", "相性診断"], en: "Match", onClick: () => onScan("wardrobe_match", "library"), disabled: busy || notesLoading },
  ];

  return (
    <div className="relative isolate min-h-full overflow-hidden">
      <div className="mx-auto max-w-3xl">
        <section className="relative flex min-h-[max(410px,min(54dvh,560px))] flex-col items-center px-6 pb-11 pt-12 text-center">
          <HeroBackdrop />
          <FinderCorners />

          <div className="flex flex-1 flex-col items-center justify-center pb-8">
            <h2 className="whitespace-nowrap text-[clamp(31px,10vw,64px)] font-black leading-[1.18] tracking-tight">
              その服・タグを、
              <br />
              スキャン。
            </h2>
            <p className="meta mt-5 leading-[1.8] text-zinc-700">
              <span className="inline-block">GARMENT ARCHIVIST</span>{" "}
              <span className="inline-block">&amp; CARE TAG DECODER</span>
            </p>
          </div>

          <div className="flex w-full flex-col items-center gap-3">
            {error && (
              <p role="alert" className="max-w-[320px] rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={() => onScan("standard", "camera")}
              disabled={busy}
              className="btn-primary flex h-14 w-full max-w-[300px] items-center justify-center gap-2.5 text-[15px] font-bold"
            >
              <CameraIcon />
              {isCompressing ? "写真を準備中…" : "服・タグを撮る（スキャン）"}
            </button>
            <button
              type="button"
              onClick={() => onScan("standard", "library")}
              disabled={busy}
              className="h-12 w-full max-w-[300px] rounded-full border border-ink/15 bg-white/70 text-sm font-medium backdrop-blur-sm"
            >
              写真ライブラリから選ぶ
            </button>
          </div>
        </section>

        <section className="px-4 pt-5">
          <SectionTitle en="Archive utilities" ja="機能メニュー" />
          <div className="grid grid-cols-3 gap-2">
            {utilities.map(({ Icon, title, en, onClick, disabled }) => (
              <button
                key={en}
                type="button"
                onClick={onClick}
                disabled={disabled}
                className="flex flex-col items-start rounded-2xl border border-line bg-white/80 p-2.5 text-left backdrop-blur-sm"
              >
                <Icon className="h-7 w-7 text-accent" />
                <span className="mt-3 whitespace-nowrap text-[clamp(11px,3.1vw,13px)] font-bold leading-snug tracking-tight">
                  {title[0]}
                  <br />
                  {title[1]}
                </span>
                <span aria-hidden className="meta mt-1.5 text-[9px]! text-muted">
                  {en}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="pb-6 pt-8">
          <div className="px-4">
            <SectionTitle
              en="My archive"
              ja={!notesLoading && !notes.length ? "まずはサンプルで体験" : "最近の服ノート"}
              aside={notesLoading ? undefined : `[${String(notes.length || SAMPLES.length).padStart(2, "0")}]`}
            />
          </div>
          {notesLoading ? (
            <p className="meta px-4 py-8 text-muted">Loading archive...</p>
          ) : notes.length > 0 ? (
            <div className="flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
              {notes.slice(0, RECENT_COUNT).map((note) => (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => onOpenNote(note)}
                  className="flex w-[264px] shrink-0 snap-start gap-3 rounded-2xl border border-line bg-white p-2.5 text-left"
                >
                  {note.thumbnailData ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={note.thumbnailData} alt="" className="h-24 w-[76px] shrink-0 rounded-lg border border-line object-cover" />
                  ) : (
                    <span aria-hidden className="meta flex h-24 w-[76px] shrink-0 items-end rounded-lg border border-line p-1.5 text-[8px]! text-muted">
                      No image
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <VerdictBadge verdict={note.verdict} />
                    <span className="mt-1.5 line-clamp-2 text-[13px] font-bold leading-snug tracking-tight">{note.headline}</span>
                    <span className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted">{note.story}</span>
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={onOpenNotes}
                className="w-24 shrink-0 snap-start rounded-2xl border border-line bg-white text-xs font-bold"
              >
                すべて見る
              </button>
            </div>
          ) : (
            <ol className="mx-4 border-b border-line">
              {SAMPLES.map((sample, i) => (
                <li key={sample.id} className="border-t border-line">
                  <button
                    type="button"
                    onClick={() => onSample(sample)}
                    disabled={busy}
                    className="flex w-full items-baseline gap-4 py-4 text-left"
                  >
                    <span aria-hidden className="meta text-accent">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="min-w-0 flex-1 text-[15px] font-bold leading-snug tracking-tight">{sample.title}</span>
                    <span aria-hidden className="meta text-muted">
                      →
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
