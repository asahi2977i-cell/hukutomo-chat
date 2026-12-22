"use client";

import { ChangeEvent, FormEvent, useRef, useState } from "react";
import { CameraIcon, FinderCorners, SaveButton, ScanLine, ScanStatus, SectionTitle } from "@/components/ui";
import { postChat } from "@/lib/chatClient";
import type { ChatCard, CompareSide, Comparison } from "@/lib/chatResponse";
import { compressImage, ImageCompressError } from "@/lib/imageCompress";
import type { NotesStore } from "@/lib/useNotes";
import type { UserProfile } from "@/lib/userProfile";

type SlotId = "A" | "B";
const SLOTS: SlotId[] = ["A", "B"];
const POINTS = ["値段差", "着回し", "長く着られるか", "サイズ感", "手持ちと被る"];

type Result = {
  run: number; // 保存ボタンの識別に使う
  reply: string;
  comparison: Comparison | null;
  photos: Record<SlotId, string>;
};

const WINNER_LABEL = { A: "ITEM A 推し", B: "ITEM B 推し", depends: "用途しだい" } as const;

function toCard(side: CompareSide, isWinner: boolean): ChatCard {
  return {
    verdict: isWinner ? "アリ" : "一晩考えよう",
    headline: side.name,
    story: side.roots,
    fitNote: Array.from(`推し: ${side.pros} / 気になる点: ${side.cons}`).slice(0, 160).join(""),
  };
}

/** 相談AIに引き継ぐ、比較結果の要約 */
function summarize({ reply, comparison }: Result): string {
  if (!comparison) return `2着を比較した結果: ${reply}`;
  const side = (id: SlotId, s: CompareSide) => `ITEM ${id}「${s.name}」推し: ${s.pros} 気になる点: ${s.cons} ルーツ: ${s.roots}`;
  return `2着を比較した結果: ${WINNER_LABEL[comparison.winner]}。${reply}\n${side("A", comparison.a)}\n${side("B", comparison.b)}`;
}

/** 2着比較（どっち買い？）タブ。タブを切り替えても選んだ写真と結果を保つため、常にマウントしておく */
export function CompareView({
  store,
  profile,
  onAsk,
}: {
  store: NotesStore;
  profile: UserProfile | null;
  onAsk: (context: { label: string; text: string }) => void;
}) {
  const [photos, setPhotos] = useState<Partial<Record<SlotId, string>>>({});
  const [loadingSlot, setLoadingSlot] = useState<SlotId | null>(null);
  const [points, setPoints] = useState<string[]>([]);
  const [memo, setMemo] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<SlotId>("A");
  const runRef = useRef(0);

  const busy = analyzing || loadingSlot !== null;
  const ready = !!photos.A && !!photos.B;

  function pick(slot: SlotId, source: "camera" | "library") {
    targetRef.current = slot;
    (source === "camera" ? cameraRef : libraryRef).current?.click();
  }

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // 同じ写真を再選択できるように
    if (!file || busy) return;
    const slot = targetRef.current;
    setLoadingSlot(slot);
    setError(null);
    try {
      const { dataUrl } = await compressImage(file);
      setPhotos((prev) => ({ ...prev, [slot]: dataUrl }));
      setResult(null);
    } catch (err) {
      setError(err instanceof ImageCompressError ? err.message : "写真を読み込めませんでした。別の写真で試してみてください。");
    } finally {
      setLoadingSlot(null);
    }
  }

  async function analyze(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !photos.A || !photos.B) return;
    const pair = { A: photos.A, B: photos.B };
    const concerns = [...points, memo.trim()].filter(Boolean).join("、");
    setAnalyzing(true);
    setError(null);
    setResult(null);
    try {
      const data = await postChat({
        mode: "compare",
        messages: [{ role: "user", text: `この2着、どっち買い？${concerns ? `\n迷ってるポイント: ${concerns}` : ""}` }],
        images: [pair.A, pair.B],
        ...(profile ? { userProfile: profile } : {}),
      });
      setResult({ run: ++runRef.current, reply: data.reply, comparison: data.comparison ?? null, photos: pair });
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ block: "start" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "エラーが起きました。");
    } finally {
      setAnalyzing(false);
    }
  }

  function reset() {
    setPhotos({});
    setPoints([]);
    setMemo("");
    setResult(null);
    setError(null);
  }

  const comparison = result?.comparison;

  return (
    <div className="mx-auto max-w-xl px-4 pb-6 pt-6">
      <SectionTitle en="Versus" ja="2着比較" />
      <h2 className="text-[28px] font-black leading-tight tracking-tight">どっち買い？</h2>
      <p className="mt-1.5 text-sm text-muted">迷ってる2着を並べるだけ。友達目線で選ぶよ。</p>

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={handleFile} className="hidden" data-testid="compare-camera" />
      <input ref={libraryRef} type="file" accept="image/*" onChange={handleFile} className="hidden" data-testid="compare-library" />

      <form onSubmit={analyze}>
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          {SLOTS.map((id) => {
            const photo = photos[id];
            return (
              <div key={id} role="group" aria-label={`ITEM ${id}`} className="min-w-0">
                <div className="relative flex aspect-[3/4] flex-col items-center justify-center overflow-hidden rounded-2xl border border-line bg-white">
                  {photo ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photo} alt={`ITEM ${id} の写真`} className="absolute inset-0 h-full w-full object-cover" />
                      {analyzing && <ScanLine />}
                      <span className="meta absolute left-2.5 top-2.5 rounded-full bg-white/90 px-2 py-0.5 font-bold">Item {id}</span>
                    </>
                  ) : (
                    <>
                      <FinderCorners className="inset-2.5 text-zinc-400" />
                      <span className="meta">Item {id}</span>
                      <button
                        type="button"
                        onClick={() => pick(id, "camera")}
                        disabled={busy}
                        aria-label={`ITEM ${id} を撮る`}
                        className="mt-3 flex h-11 items-center gap-1.5 rounded-full bg-ink px-5 text-[13px] font-bold text-white"
                      >
                        <CameraIcon className="h-[18px] w-[18px]" />
                        {loadingSlot === id ? "準備中…" : "撮る"}
                      </button>
                      <button
                        type="button"
                        onClick={() => pick(id, "library")}
                        disabled={busy}
                        aria-label={`ITEM ${id} の写真を選ぶ`}
                        className="mt-1 h-11 px-4 text-[13px] font-medium"
                      >
                        写真を選ぶ
                      </button>
                    </>
                  )}
                </div>
                {photo && (
                  <button
                    type="button"
                    onClick={() => pick(id, "library")}
                    disabled={busy}
                    aria-label={`ITEM ${id} を差し替える`}
                    className="h-11 w-full text-xs text-muted"
                  >
                    {loadingSlot === id ? "準備中…" : "差し替える"}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <fieldset disabled={analyzing} className="mt-4 border-t border-line pt-4">
          <legend className="sr-only">迷ってるポイント（任意）</legend>
          <p aria-hidden className="pb-2.5 text-[13px] font-bold">
            迷ってるポイント<span className="ml-1.5 text-xs font-normal text-muted">任意</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {POINTS.map((point) => {
              const active = points.includes(point);
              return (
                <button
                  key={point}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPoints((prev) => (active ? prev.filter((p) => p !== point) : [...prev, point]))}
                  className={`h-9 rounded-full border px-3 text-xs font-medium ${active ? "border-accent text-accent" : "border-line bg-white"}`}
                >
                  {point}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            maxLength={80}
            placeholder="例: Bのほうが5,000円高い"
            aria-label="迷ってるポイントを自由に書く"
            className="mt-2.5 h-11 w-full rounded-full border border-line bg-white px-4 text-base outline-none placeholder:text-[13px] placeholder:text-muted focus:border-accent"
          />
        </fieldset>

        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        {analyzing ? (
          <div className="mt-5 flex h-14 items-center">
            <ScanStatus kind="compare" />
          </div>
        ) : (
          <button type="submit" disabled={busy || !ready} className="btn-primary mt-5 h-14 w-full text-[15px] font-bold">
            {ready ? "どっち買い？を解析する" : "2着の写真を入れてね"}
          </button>
        )}
      </form>

      {result && (
        <div ref={resultRef} className="rise-in scroll-mt-4 pt-8">
          <section className="rounded-2xl border border-line bg-white">
            <div className="p-4">
              <div className="flex items-center justify-between gap-3">
                <span aria-hidden className="meta text-muted">
                  Versus sheet
                </span>
                {comparison && (
                  <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-white">{WINNER_LABEL[comparison.winner]}</span>
                )}
              </div>
              <p className="whitespace-pre-line pt-3 text-[17px] font-bold leading-relaxed tracking-tight">{result.reply}</p>
            </div>
            {comparison && (
              <div className="grid grid-cols-2 border-t border-line">
                {SLOTS.map((id) => {
                  const side = id === "A" ? comparison.a : comparison.b;
                  const isWinner = comparison.winner === id;
                  const key = `compare-${result.run}-${id}`;
                  return (
                    <div key={id} className={`flex min-w-0 flex-col p-3 ${id === "B" ? "border-l border-line" : ""}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={result.photos[id]}
                        alt=""
                        className={`aspect-square w-full rounded-xl object-cover ${isWinner ? "outline-2 outline-offset-2 outline-accent" : ""}`}
                      />
                      <span className={`meta mt-3 ${isWinner ? "font-bold text-accent" : "text-muted"}`}>Item {id}</span>
                      <h3 className="mt-0.5 text-sm font-black leading-snug tracking-tight">{side.name}</h3>
                      <dl className="flex-1 pt-3 text-[13px] leading-relaxed">
                        {[
                          ["推しポイント", side.pros],
                          ["気になる点", side.cons],
                          ["ルーツ・特徴", side.roots],
                        ].map(([label, text]) => (
                          <div key={label} className="border-t border-line py-2.5">
                            <dt className="text-[11px] text-muted">{label}</dt>
                            <dd className="mt-0.5">{text}</dd>
                          </div>
                        ))}
                      </dl>
                      <SaveButton state={store.saveStates[key]} onSave={() => void store.save(key, toCard(side, isWinner), result.photos[id])} />
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          <button
            type="button"
            onClick={() => onAsk({ label: "2着比較の結果", text: summarize(result) })}
            className="btn-primary mt-3 h-12 w-full text-sm font-bold"
          >
            続けて相談する
          </button>
          <button type="button" onClick={reset} className="mt-1 h-11 w-full text-[13px] text-muted">
            別の2着を比べる
          </button>
        </div>
      )}
    </div>
  );
}
