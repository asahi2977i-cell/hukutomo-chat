import { HeroBackdrop } from "@/components/HeroBackdrop";
import { SAMPLES, type Sample } from "@/lib/samples";

type Props = {
  /** 選んだあと、まだ送っていない写真（data URL） */
  pendingPhoto: string | null;
  isCompressing: boolean;
  error: string | null;
  onTakePhoto: () => void;
  onPickPhoto: () => void;
  onSendPhoto: () => void;
  onSample: (sample: Sample) => void;
};

export function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round">
      <path d="M3 8h4l1.8-3h6.4L17 8h4v11H3z" />
      <circle cx="12" cy="13" r="3.6" />
    </svg>
  );
}

/** ファインダー風の四隅のL字枠 */
function FinderCorners() {
  const corner = "absolute h-3.5 w-3.5 border-zinc-950";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-4">
      <span className={`${corner} left-0 top-0 border-l border-t`} />
      <span className={`${corner} right-0 top-0 border-r border-t`} />
      <span className={`${corner} bottom-0 left-0 border-b border-l`} />
      <span className={`${corner} bottom-0 right-0 border-b border-r`} />
    </div>
  );
}

const PRIMARY_BUTTON =
  "btn-primary flex h-14 w-full max-w-[280px] items-center justify-center gap-2.5 text-[15px] font-bold disabled:opacity-50";

/** 会話が0件のときの画面。写真を撮る・選ぶステージが主役で、下に体験サンプルの索引を置く */
export function StartScreen({
  pendingPhoto,
  isCompressing,
  error,
  onTakePhoto,
  onPickPhoto,
  onSendPhoto,
  onSample,
}: Props) {
  return (
    <div className="relative isolate min-h-full overflow-hidden">
      <div className="mx-auto max-w-3xl">
        <section className="relative flex min-h-[max(400px,min(56dvh,560px))] flex-col items-center px-6 pb-11 pt-12 text-center">
          <HeroBackdrop />
          <FinderCorners />

          <div className="flex flex-1 flex-col items-center justify-center pb-8">
            {pendingPhoto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={pendingPhoto}
                alt="選んだ服の写真"
                className="max-h-60 w-auto max-w-full border border-zinc-950/10 object-contain"
              />
            ) : (
              <>
                <h2 className="whitespace-nowrap text-[clamp(28px,8.8vw,64px)] font-black leading-none tracking-tight">
                  その服、解析する。
                </h2>
                <p className="meta mt-5 leading-[1.8] text-zinc-700">
                  <span className="inline-block">GARMENT / CARE TAG / ROOTS</span>{" "}
                  <span className="inline-block">{"// 服友 ARCHIVE ENGINE"}</span>
                </p>
              </>
            )}
          </div>

          <div className="flex w-full flex-col items-center gap-3">
            {error && (
              <p role="alert" className="border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}
            {pendingPhoto ? (
              <button type="button" onClick={onSendPhoto} disabled={isCompressing} className={PRIMARY_BUTTON}>
                この写真で聞いてみる
              </button>
            ) : (
              <button type="button" onClick={onTakePhoto} disabled={isCompressing} className={PRIMARY_BUTTON}>
                <CameraIcon />
                {isCompressing ? "写真を準備中…" : "服・タグを撮る"}
              </button>
            )}
            <button
              type="button"
              onClick={onPickPhoto}
              disabled={isCompressing}
              className="h-12 w-full max-w-[280px] rounded-full border border-zinc-900/15 bg-white/70 text-sm font-medium backdrop-blur-sm transition-colors duration-300 hover:border-zinc-900/50 active:bg-white disabled:opacity-50"
            >
              {!pendingPhoto ? "写真を選ぶ" : isCompressing ? "写真を準備中…" : "選び直す"}
            </button>
          </div>
        </section>

        <section className="px-4 pb-6 pt-5">
          <div className="flex items-baseline justify-between gap-3 pb-3">
            <h2 className="text-[13px] font-bold tracking-tight">手元に服がない方はこちらで体験</h2>
            <span aria-hidden className="meta shrink-0 text-zinc-500">
              Index [{String(SAMPLES.length).padStart(2, "0")}]
            </span>
          </div>
          <ol className="border-b border-zinc-900/10">
            {SAMPLES.map((sample, i) => (
              <li key={sample.id} className="border-t border-zinc-900/10">
                <button
                  type="button"
                  onClick={() => onSample(sample)}
                  disabled={isCompressing}
                  className="group flex w-full items-baseline gap-4 py-4 text-left disabled:opacity-40"
                >
                  <span aria-hidden className="meta text-zinc-500 transition-colors group-hover:text-accent group-active:text-accent">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0 flex-1 text-[15px] font-bold leading-snug tracking-tight transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1.5 group-active:translate-x-1.5">
                    {sample.title}
                  </span>
                  <span aria-hidden className="meta text-zinc-500 transition-colors group-hover:text-accent group-active:text-accent">
                    →
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
