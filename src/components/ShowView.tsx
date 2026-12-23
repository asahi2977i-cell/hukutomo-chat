import { HeroBackdrop } from "@/components/HeroBackdrop";
import { CameraIcon, CompareIcon, SectionTitle, VerdictBadge } from "@/components/ui";
import type { FashionNote } from "@/lib/notes";
import { SAMPLES, type Sample } from "@/lib/samples";

const RECENT_COUNT = 5;
const GREETING_TITLE_LENGTH = 24;

/** 服友のひとこと。いちばん新しいノートを覚えている体で話しかける */
function greeting(latest: FashionNote | undefined): string {
  if (!latest) return "やあ、服友だよ。\n気になった服があったら見せてよ。";
  const chars = Array.from(latest.headline);
  const title = chars.length > GREETING_TITLE_LENGTH ? `${chars.slice(0, GREETING_TITLE_LENGTH).join("")}…` : latest.headline;
  if (latest.verdict === "一晩考えよう") return `「${title}」、一晩考えてみてどう？\n今日もいい服あったら見せてよ。`;
  if (latest.verdict === "今回は見送り") return `こないだの「${title}」は見送りだったね。\n今日はいい服あった？`;
  return `こないだの「${title}」、どうだった？\n今日もいい服あったら見せてよ。`;
}

type Props = {
  busy: boolean;
  isCompressing: boolean;
  error: string | null;
  notes: FashionNote[];
  notesLoading: boolean;
  /** camera: カメラを直接開く / library: 端末の選択メニューを開く */
  onPhoto: (source: "camera" | "library") => void;
  onCompare: () => void;
  onSample: (sample: Sample) => void;
  onOpenNote: (note: FashionNote) => void;
  onOpenNotes: () => void;
};

/** 見せるタブ（ホーム） */
export function ShowView({
  busy,
  isCompressing,
  error,
  notes,
  notesLoading,
  onPhoto,
  onCompare,
  onSample,
  onOpenNote,
  onOpenNotes,
}: Props) {
  return (
    <div className="relative isolate min-h-full overflow-hidden">
      <div className="mx-auto max-w-3xl">
        <section className="relative flex min-h-[max(400px,min(56dvh,560px))] flex-col items-center px-6 pb-10 pt-8 text-center">
          <HeroBackdrop />

          {/* 読み込み中は場所だけ確保して、ひとことが途中で変わって見えないようにする */}
          <p className="flex min-h-[3.4em] items-center whitespace-pre-line text-balance text-sm leading-[1.7] text-zinc-700">
            {!notesLoading && <span className="rise-in">{greeting(notes[0])}</span>}
          </p>

          <div className="flex flex-1 items-center py-8">
            <h2 className="whitespace-nowrap text-[clamp(32px,10.6vw,64px)] font-black leading-[1.18] tracking-tight">
              気になる服、
              <br />
              見せてよ。
            </h2>
          </div>

          <div className="flex w-full flex-col items-center gap-3">
            {error && (
              <p role="alert" className="max-w-[320px] rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={() => onPhoto("camera")}
              disabled={busy}
              className="btn-primary flex h-14 w-full max-w-[300px] items-center justify-center gap-2.5 text-[15px] font-bold"
            >
              <CameraIcon />
              {isCompressing ? "ちょっと待ってね…" : "服やタグを見せて相談する"}
            </button>
            <button
              type="button"
              onClick={() => onPhoto("library")}
              disabled={busy}
              className="h-12 w-full max-w-[300px] rounded-full border border-ink/15 bg-white/70 text-sm font-medium backdrop-blur-sm"
            >
              写真ライブラリから選ぶ
            </button>
          </div>
        </section>

        <section className="px-4 pt-2">
          <button
            type="button"
            onClick={onCompare}
            className="flex w-full items-center gap-4 rounded-2xl border border-line bg-white/80 px-4 py-4 text-left backdrop-blur-sm"
          >
            <CompareIcon className="h-8 w-8 text-accent" />
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-black leading-snug tracking-tight">どっち買い？</span>
              <span className="mt-0.5 block text-[13px] text-muted">2着並べて一緒に迷う</span>
            </span>
            <span aria-hidden className="text-muted">
              →
            </span>
          </button>
        </section>

        <section className="pb-6 pt-8">
          {notesLoading ? (
            <p className="px-4 py-6 text-sm text-muted">ノートを開いてるよ…</p>
          ) : notes.length > 0 ? (
            <>
              <div className="px-4">
                <SectionTitle>最近メモした服</SectionTitle>
              </div>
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
                      <span aria-hidden className="flex h-24 w-[76px] shrink-0 items-end rounded-lg border border-line p-1.5 text-[10px] text-muted">
                        写真なし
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
            </>
          ) : (
            <div className="px-4">
              <SectionTitle>手元に服がなくても試せるよ</SectionTitle>
              <ol className="border-b border-line">
                {SAMPLES.map((sample, i) => (
                  <li key={sample.id} className="border-t border-line">
                    <button
                      type="button"
                      onClick={() => onSample(sample)}
                      disabled={busy}
                      className="flex w-full items-baseline gap-4 py-4 text-left"
                    >
                      <span aria-hidden className="font-mono text-[11px] text-accent">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="min-w-0 flex-1 text-[15px] font-bold leading-snug tracking-tight">{sample.title}</span>
                      <span aria-hidden className="text-muted">
                        →
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
