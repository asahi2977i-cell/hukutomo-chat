"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

type Message = {
  id: number;
  role: "user" | "assistant";
  text: string;
};

const DUMMY_REPLIES = [
  "いいですね！その服、どんなシーンで着る予定ですか？",
  "正直に言うと、手持ちの服と合わせやすいかが大事です。似た服は持っていませんか？",
  "値段に見合う回数、着られそうですか？迷ったら一度お店を出て考えるのもアリです。",
  "（ダミー返答）AI連携はこれから実装予定です。",
];

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 0,
      role: "assistant",
      text: "こんにちは、服友です。気になっている服について、なんでも本音で相談してください。",
    },
  ]);
  const [input, setInput] = useState("");
  const nextId = useRef(1);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;

    const userMessage: Message = { id: nextId.current++, role: "user", text };
    const reply: Message = {
      id: nextId.current++,
      role: "assistant",
      text: DUMMY_REPLIES[Math.floor(Math.random() * DUMMY_REPLIES.length)],
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setTimeout(() => setMessages((prev) => [...prev, reply]), 500);
  }

  return (
    <div className="flex h-dvh flex-col bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white px-4 py-3 text-center">
        <h1 className="text-2xl font-bold tracking-wide">服友</h1>
        <p className="text-sm text-zinc-500">買い物中の本音アドバイザー</p>
      </header>

      <main className="flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex max-w-2xl flex-col gap-3">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm leading-relaxed ${
                  m.role === "user"
                    ? "rounded-br-sm bg-zinc-900 text-white"
                    : "rounded-bl-sm border border-zinc-200 bg-white"
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      </main>

      <footer className="border-t border-zinc-200 bg-white px-4 py-3">
        <form onSubmit={handleSubmit} className="mx-auto flex max-w-2xl gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="気になる服について相談する…"
            aria-label="メッセージ"
            className="flex-1 rounded-full border border-zinc-300 px-4 py-2 text-base outline-none focus:border-zinc-900"
          />
          <button
            type="submit"
            disabled={!input.trim()}
            className="rounded-full bg-zinc-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:cursor-not-allowed disabled:bg-zinc-300"
          >
            送信
          </button>
        </form>
      </footer>
    </div>
  );
}
