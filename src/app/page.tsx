"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";

// Phase 0: 本物のAIには接続せず、ダミー返信だけで動く1画面チャット

type Message = {
  id: number;
  role: "user" | "assistant";
  text: string;
  image?: string; // object URL（プレビュー用）
};

const BODY_TYPES = ["細身", "標準", "がっちり", "ゆったり"] as const;
type BodyType = (typeof BODY_TYPES)[number];

const QUICK_REPLIES = [
  "サイズ感を深掘り",
  "作りの背景ある？",
  "合わせるなら何色？",
  "今回は見送る理由",
] as const;

const CHIP_REPLIES: Record<(typeof QUICK_REPLIES)[number], string> = {
  "サイズ感を深掘り":
    "肩線がどこに落ちるかを見ると判断しやすいです。\n肩が少し落ちるくらいなら、今っぽいゆるさで着られますよ。",
  "作りの背景ある？":
    "こういう形は、もともと作業着や軍物がルーツのことが多いんです。\nポケットの位置や縫い目に名残が出ていたりして、見比べると面白いですよ。",
  "合わせるなら何色？":
    "まずは白・グレー・ネイビーあたりの定番色が安心です。\n同系色でまとめると、ぐっと大人っぽく見えます。",
  "今回は見送る理由":
    "手持ちの服と合わせる場面がすぐ浮かばないなら、一度保留でも大丈夫です。\n迷ったら、似た形を他でも見てから決めましょう。",
};

const TEXT_REPLIES = [
  "いいですね、その感じ好きです。\n素材感が分かる写真があると、もう少し具体的に話せますよ。",
  "なるほど、気になりますね。\n普段よく着ている服と比べて、丈や太さはどうでしょう？",
  "分かります、そこ迷いますよね。\n一度鏡の前で、正面と横からのバランスを見てみるのがおすすめです。",
];

const REPLY_DELAY_MS = 700;

// 上部ピンの情報を使った見本返信（写真送信時のみ）
function photoReply(height: string, bodyType: BodyType | null): string {
  const who = [height ? `${height}cm` : "", bodyType ?? ""].filter(Boolean).join("・");
  if (!who) {
    return "写真ありがとうございます、雰囲気いいですね。\n上で身長と体型を入れてもらえると、サイズ感まで踏み込んで話せますよ。";
  }
  return `写真ありがとうございます、雰囲気いいですね。\n${who}なら、丈は腰骨あたりに収まるくらいがバランスよく見えそうです。`;
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 0,
      role: "assistant",
      text: "こんにちは、服友です。\n気になる服の写真やひとことを送ってください。一緒に見てみましょう。",
    },
  ]);
  const [input, setInput] = useState("");
  const [height, setHeight] = useState("");
  const [bodyType, setBodyType] = useState<BodyType | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [isTyping, setIsTyping] = useState(false);

  const nextId = useRef(1);
  const textReplyIndex = useRef(0);
  const timers = useRef<number[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((t) => window.clearTimeout(t));
  }, []);

  function addMessage(role: Message["role"], text: string, image?: string) {
    setMessages((prev) => [...prev, { id: nextId.current++, role, text, image }]);
  }

  function replyLater(text: string) {
    setIsTyping(true);
    const timer = window.setTimeout(() => {
      addMessage("assistant", text);
      setIsTyping(false);
    }, REPLY_DELAY_MS);
    timers.current.push(timer);
  }

  function sendText(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isTyping) return;
    addMessage("user", trimmed);
    const chipReply = CHIP_REPLIES[trimmed as keyof typeof CHIP_REPLIES];
    if (chipReply) {
      replyLater(chipReply);
    } else {
      replyLater(TEXT_REPLIES[textReplyIndex.current % TEXT_REPLIES.length]);
      textReplyIndex.current++;
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    sendText(input);
    setInput("");
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // 同じ写真を再選択できるように
    if (!file || isTyping) return;
    const url = URL.createObjectURL(file);
    setPhoto(url);
    addMessage("user", "", url);
    replyLater(photoReply(height, bodyType));
  }

  const canSend = input.trim() !== "" && !isTyping;

  return (
    <div className="flex h-dvh flex-col bg-zinc-50 text-zinc-900">
      {/* ヘッダー */}
      <header className="shrink-0 border-b border-zinc-200 bg-white pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-xl items-baseline justify-between px-4 py-2.5">
          <h1 className="text-lg font-bold tracking-wide">服友</h1>
          <p className="text-xs text-zinc-500">服好きな友達に、ちょっと相談</p>
        </div>

        {/* 上部ピン（固定表示） */}
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 pb-2.5">
          <div className="flex flex-1 flex-col gap-1.5">
            <label className="flex items-center gap-2 text-xs text-zinc-500">
              身長
              <span className="flex items-center rounded-md border border-zinc-200 bg-zinc-50 px-2 focus-within:border-zinc-400">
                <input
                  type="number"
                  inputMode="numeric"
                  min={100}
                  max={230}
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                  placeholder="未入力"
                  aria-label="身長（cm）"
                  className="w-16 bg-transparent py-1 text-base text-zinc-900 outline-none placeholder:text-sm placeholder:text-zinc-400"
                />
                <span className="text-xs text-zinc-400">cm</span>
              </span>
            </label>
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              体型
              <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="体型">
                {BODY_TYPES.map((t) => {
                  const selected = bodyType === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setBodyType(selected ? null : t)}
                      className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                        selected
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-200 bg-white text-zinc-600"
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {photo && (
            <div className="relative shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo}
                alt="選択中の写真"
                className="h-14 w-14 rounded-lg border border-zinc-200 object-cover"
              />
              <button
                type="button"
                onClick={() => setPhoto(null)}
                aria-label="写真のピンを外す"
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900 text-[10px] text-white"
              >
                ×
              </button>
            </div>
          )}
        </div>
      </header>

      {/* 会話欄 */}
      <main className="flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        <div className="mx-auto flex max-w-xl flex-col gap-3">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`flex max-w-[80%] flex-col gap-2 whitespace-pre-wrap rounded-2xl px-4 py-2 text-[15px] leading-relaxed ${
                  m.role === "user"
                    ? "rounded-br-sm bg-zinc-900 text-white"
                    : "rounded-bl-sm border border-zinc-200 bg-white"
                }`}
              >
                {m.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={m.image}
                    alt="送信した服の写真"
                    className="max-h-56 w-auto rounded-lg object-contain"
                  />
                )}
                {m.text && <span>{m.text}</span>}
              </div>
            </div>
          ))}

          {isTyping && (
            <div className="flex justify-start" aria-live="polite" aria-label="返信を入力中">
              <div className="flex gap-1 rounded-2xl rounded-bl-sm border border-zinc-200 bg-white px-4 py-3">
                <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.3s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.15s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-400" />
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </main>

      {/* 下部固定: 返信チップ + 入力欄 */}
      <footer className="shrink-0 border-t border-zinc-200 bg-white pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
        <div className="mx-auto max-w-xl">
          <div className="flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
            {QUICK_REPLIES.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => sendText(chip)}
                disabled={isTyping}
                className="shrink-0 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm text-zinc-700 transition-colors active:bg-zinc-200 disabled:opacity-40"
              >
                {chip}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2 px-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isTyping}
              aria-label="写真を選ぶ"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-200 text-lg transition-colors active:bg-zinc-100 disabled:opacity-40"
            >
              📷
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="気になる服について話す…"
              aria-label="メッセージ"
              enterKeyHint="send"
              className="min-w-0 flex-1 rounded-full border border-zinc-200 bg-zinc-50 px-4 py-2 text-base outline-none focus:border-zinc-400"
            />
            <button
              type="submit"
              disabled={!canSend}
              className="shrink-0 rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors disabled:bg-zinc-300"
            >
              送信
            </button>
          </form>
        </div>
      </footer>
    </div>
  );
}
