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

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M3 8h4l1.8-3h6.4L17 8h4v11H3z" />
      <circle cx="12" cy="13" r="3.6" />
    </svg>
  );
}

/** 会話が0件のときの画面。写真を撮る・選ぶのが主役で、下に体験サンプルを置く */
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
    <div className="mx-auto flex max-w-xl flex-col gap-7">
      <section className="rounded-lg border border-line bg-card p-1.5 shadow-[0_3px_0_var(--color-line)]">
        <div className="flex flex-col items-center gap-4 rounded-md border border-dashed border-seam px-4 py-7 text-center">
          {pendingPhoto ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pendingPhoto}
                alt="選んだ服の写真"
                className="max-h-56 w-auto max-w-full rounded-sm border border-line object-contain"
              />
              <button
                type="button"
                onClick={onSendPhoto}
                disabled={isCompressing}
                className="w-full max-w-xs rounded-md bg-ink py-4 text-base font-bold text-card transition-opacity active:opacity-80 disabled:opacity-40"
              >
                この写真で聞いてみる
              </button>
              <button
                type="button"
                onClick={onPickPhoto}
                disabled={isCompressing}
                className="px-3 py-1 text-sm text-muted underline underline-offset-4"
              >
                {isCompressing ? "写真を準備中…" : "選び直す"}
              </button>
            </>
          ) : (
            <>
              <div>
                <h2 className="text-[22px] font-bold leading-snug">その服、撮ってみて。</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  写真を撮るだけで、ルーツ・年代・サイズ感を
                  <br />
                  友達目線で解説するよ
                </p>
              </div>
              <button
                type="button"
                onClick={onTakePhoto}
                disabled={isCompressing}
                className="flex w-full max-w-xs items-center justify-center gap-2.5 rounded-md bg-ink py-5 text-lg font-bold text-card transition-opacity active:opacity-80 disabled:opacity-60"
              >
                <CameraIcon />
                {isCompressing ? "写真を準備中…" : "服・タグを撮る"}
              </button>
              <button
                type="button"
                onClick={onPickPhoto}
                disabled={isCompressing}
                className="w-full max-w-xs rounded-md border border-ink py-3 text-[15px] font-bold transition-colors active:bg-paper disabled:opacity-40"
              >
                写真を選ぶ
              </button>
            </>
          )}
          {error && (
            <p role="alert" className="rounded-sm border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
        </div>
      </section>

      <section>
        <h2 className="text-sm font-bold">手元に服がない方はこちらで体験</h2>
        <ul className="mt-2.5 flex flex-col gap-2">
          {SAMPLES.map((sample) => (
            <li key={sample.id}>
              <button
                type="button"
                onClick={() => onSample(sample)}
                disabled={isCompressing}
                className="flex w-full items-center gap-3 rounded-md border border-line bg-card p-2 pr-3 text-left transition-colors active:bg-paper disabled:opacity-40"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={sample.image} alt="" width={64} height={64} className="h-16 w-16 shrink-0 rounded-sm" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold leading-snug">{sample.title}</span>
                  <span className="mt-0.5 block text-xs text-muted">{sample.hint}</span>
                </span>
                <span aria-hidden className="text-lg text-muted">
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
