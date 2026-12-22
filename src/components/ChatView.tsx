"use client";

import { FormEvent, useEffect, useRef } from "react";
import { DiagnosisCard } from "@/components/DiagnosisCard";
import { CameraIcon, FinderCorners, ScanLine, ScanStatus, SectionTitle, type ScanKind } from "@/components/ui";
import type { ChatCard, ChatMode } from "@/lib/chatResponse";
import type { CompressedImage } from "@/lib/imageCompress";
import type { NotesStore } from "@/lib/useNotes";

/** 服ノートや比較結果から引き継ぐ話題。label は画面用、text はAIに渡す内容 */
export type ChatContext = { label: string; text: string };

export type Message = {
  id: number;
  role: "user" | "assistant";
  text: string;
  mode?: ChatMode;
  image?: string; // 圧縮後の data URL（表示用。APIへは送信したターンだけ渡す）。体験サンプルではSVGのパス
  sampleNote?: string; // 体験サンプルのときだけ。イラストの内容をAIに文字で伝える
  context?: ChatContext;
  card?: ChatCard;
  sourceImage?: string; // カードの元になった写真（ノートのサムネ用）
  isError?: boolean; // エラーはAIに履歴として渡さない
};

const SHEET_LABEL: Record<ChatMode, string> = {
  standard: "Diagnosis sheet",
  care_tag: "Care tag sheet",
  wardrobe_match: "Wardrobe match",
  compare: "Versus sheet",
};

function scanKind(message: Message | undefined): ScanKind {
  if (message?.mode === "care_tag") return "care_tag";
  if (message?.mode === "wardrobe_match") return "wardrobe";
  return message?.image ? "garment" : "text";
}

type Props = {
  messages: Message[];
  isTyping: boolean;
  chips: string[];
  input: string;
  pendingImage: CompressedImage | null;
  isCompressing: boolean;
  context: ChatContext | null;
  store: NotesStore;
  onInput: (value: string) => void;
  onSubmit: () => void;
  onChip: (chip: string) => void;
  onPickPhoto: () => void;
  onClearPhoto: () => void;
  onClearContext: () => void;
  onReset: () => void;
};

/** 相談AIタブ。スキャン・サンプル・タグ解読・相性診断の結果もここに出る */
export function ChatView({
  messages,
  isTyping,
  chips,
  input,
  pendingImage,
  isCompressing,
  context,
  store,
  onInput,
  onSubmit,
  onChip,
  onPickPhoto,
  onClearPhoto,
  onClearContext,
  onReset,
}: Props) {
  const latestRef = useRef<HTMLDivElement>(null);
  const lastUserId = messages.findLast((m) => m.role === "user")?.id;
  const canSend = (input.trim() !== "" || pendingImage !== null) && !isTyping && !isCompressing;

  // いちばん新しい自分の発言を上端にそろえて、写真 → 返答 → カルテの順に読めるようにする
  useEffect(() => {
    latestRef.current?.scrollIntoView({ block: "start" });
  }, [messages.length, isTyping]);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (canSend) onSubmit();
  }

  return (
    <div className="flex h-full flex-col pb-[var(--tabbar)]">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5">
        <div className="mx-auto flex max-w-xl flex-col gap-4">
          {messages.length === 0 ? (
            <div className="pt-1">
              <SectionTitle en="Consult" ja="相談AI" />
              <h2 className="text-[28px] font-black leading-tight tracking-tight">気になる服の話、しよう。</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                ブランド名や、迷ってることだけでもOK。
                <br />
                写真を付けると、もっと具体的に話せるよ。
              </p>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <span className="meta text-muted">Consult {"//"} 相談中</span>
              <button type="button" onClick={onReset} className="-my-3 h-11 text-xs text-muted">
                最初から
              </button>
            </div>
          )}

          {messages.map((m, i) => {
            if (m.role === "user") {
              const scanning = isTyping && m.id === lastUserId;
              return (
                <div key={m.id} ref={m.id === lastUserId ? latestRef : undefined} className="rise-in flex scroll-mt-4 flex-col items-end gap-2">
                  {m.image && (
                    <div className="relative max-w-[78%] rounded-2xl border border-line bg-white">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={m.image}
                        alt={m.sampleNote ? `体験サンプルのイラスト: ${m.sampleNote}` : "送信した写真"}
                        className={`block w-auto max-w-full rounded-[15px] object-contain ${m.sampleNote ? "h-44" : "h-auto max-h-72"}`}
                      />
                      {m.sampleNote && (
                        <span className="absolute left-2.5 top-2.5 rounded-full border border-line bg-white px-2 py-0.5 text-[11px] font-bold">サンプル</span>
                      )}
                      {scanning && (
                        <>
                          <ScanLine />
                          <FinderCorners className="inset-2.5 text-accent" />
                        </>
                      )}
                    </div>
                  )}
                  <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-[20px] rounded-br-md bg-ink px-4 py-2.5 text-[15px] leading-relaxed text-white">
                    {m.context && <span className="mb-1 block text-[11px] text-zinc-400">{m.context.label}</span>}
                    {m.text}
                  </div>
                </div>
              );
            }
            return (
              <div key={m.id} className="rise-in flex flex-col gap-3">
                <p
                  role={m.isError ? "alert" : undefined}
                  className={`whitespace-pre-wrap break-words text-[15px] leading-[1.8] ${
                    m.isError ? "rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-red-700" : "max-w-[94%]"
                  }`}
                >
                  {m.text}
                </p>
                {m.card && (
                  <DiagnosisCard
                    card={m.card}
                    label={messages[i - 1]?.sampleNote ? "Sample sheet" : SHEET_LABEL[m.mode ?? "standard"]}
                    saveState={store.saveStates[`chat-${m.id}`]}
                    onSave={() => m.card && void store.save(`chat-${m.id}`, m.card, m.sourceImage)}
                  />
                )}
              </div>
            );
          })}

          {isTyping && <ScanStatus kind={scanKind(messages.findLast((m) => m.role === "user"))} />}
        </div>
      </div>

      <div className="shrink-0 bg-white pb-2.5 pt-1.5">
        <div className="mx-auto max-w-xl">
          <div className="flex gap-1.5 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
            {chips.map((chip, i) => (
              <button
                key={`${i}-${chip}`}
                type="button"
                onClick={() => onChip(chip)}
                disabled={isTyping || isCompressing}
                className="h-9 shrink-0 rounded-full border border-line bg-white px-3.5 text-[13px]"
              >
                {chip}
              </button>
            ))}
          </div>

          {context && (
            <div className="mx-4 mb-2 flex items-center gap-2 rounded-xl border border-accent/25 pl-3 text-xs">
              <span className="min-w-0 flex-1 truncate text-accent">{context.label} について話す</span>
              <button type="button" onClick={onClearContext} aria-label="引き継いだ話題を外す" className="h-10 w-10 shrink-0 text-muted">
                ×
              </button>
            </div>
          )}

          {(pendingImage || isCompressing) && (
            <div className="mx-4 mb-2 flex items-center gap-3 text-xs text-muted">
              {pendingImage ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={pendingImage.dataUrl} alt="送信する写真" className="h-12 w-12 shrink-0 rounded-lg border border-line object-cover" />
                  <span className="min-w-0 flex-1">この写真を送ります。ひとこと添えてもOK</span>
                  <button type="button" onClick={onClearPhoto} aria-label="送信する写真を取り消す" className="h-11 w-10 shrink-0">
                    ×
                  </button>
                </>
              ) : (
                <span>写真を準備中…</span>
              )}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="mx-4 flex min-h-12 items-center rounded-full border border-ink/10 bg-white p-1 shadow-[0_4px_20px_rgb(9_9_11/0.07)] focus-within:border-accent"
          >
            <button
              type="button"
              onClick={onPickPhoto}
              disabled={isTyping || isCompressing}
              aria-label="写真を付ける"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
            >
              <CameraIcon />
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => onInput(e.target.value)}
              placeholder={pendingImage ? "ひとこと添える（空欄でもOK）" : "気になる服について話す…"}
              aria-label="メッセージ"
              enterKeyHint="send"
              className="min-w-0 flex-1 bg-transparent px-1.5 py-2 text-base outline-none placeholder:text-[13px] placeholder:text-muted"
            />
            <button type="submit" disabled={!canSend} className="h-10 shrink-0 rounded-full bg-ink px-4 text-sm font-bold text-white">
              送信
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
