"use client";

import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { NoteSheet, VERDICT_STYLES } from "@/components/NoteSheet";
import type { ChatCard, ChatResponse } from "@/lib/chatResponse";
import {
  compressImage,
  ImageCompressError,
  makeThumbnail,
  type CompressedImage,
} from "@/lib/imageCompress";
import type { FashionNote } from "@/lib/notes";

// Phase 3: テキスト会話 + ミニカード + 写真1枚の解析 + 服ノート（Supabase 保存）。

type Message = {
  id: number;
  role: "user" | "assistant";
  text: string;
  image?: string; // 圧縮後の data URL（表示用。APIへは送信したターンだけ渡す）
  card?: ChatCard;
  sourceImage?: string; // カードを出したターンにユーザーが送った写真（ノートのサムネ用）
  // AIに履歴として渡さないメッセージ（あいさつ・エラー・写真の案内など）
  local?: boolean;
  isError?: boolean;
};

const BODY_TYPES = ["細身", "標準", "がっちり", "ゆったり"] as const;
type BodyType = (typeof BODY_TYPES)[number];

const DEFAULT_CHIPS = [
  "サイズ感を深掘り",
  "作りの背景ある？",
  "合わせるなら何色？",
  "今回は見送る理由",
];

type SaveState = { status: "saving" } | { status: "saved"; noteId: string };

const CLIENT_ID_KEY = "fukutomo:clientId";

// 端末ごとの匿名ID。初回だけ作って localStorage に保持する
function getOrCreateClientId(): string {
  const saved = localStorage.getItem(CLIENT_ID_KEY);
  if (saved) return saved;
  const id =
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : // http で開いたとき（実機のLAN確認など）は randomUUID が使えないので自前で作る
        "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
          (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16),
        );
  localStorage.setItem(CLIENT_ID_KEY, id);
  return id;
}

function MiniCard({
  card,
  saveState,
  onSave,
}: {
  card: ChatCard;
  saveState?: SaveState;
  onSave: () => void;
}) {
  return (
    <div className="w-full max-w-[80%] rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-sm shadow-sm">
      <div className="flex items-center gap-2">
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${VERDICT_STYLES[card.verdict]}`}
        >
          {card.verdict}
        </span>
        <p className="font-medium leading-snug">{card.headline}</p>
      </div>
      <dl className="mt-2.5 flex flex-col gap-2 border-t border-zinc-100 pt-2.5 leading-relaxed">
        <div>
          <dt className="text-[11px] font-medium text-zinc-500">ルーツ・元ネタ</dt>
          <dd className="text-zinc-800">{card.story}</dd>
        </div>
        <div className="text-xs">
          <dt className="text-[11px] text-zinc-400">サイズ・ひとこと</dt>
          <dd className="text-zinc-500">{card.fitNote}</dd>
        </div>
      </dl>
      <div className="mt-1.5 flex justify-end">
        <button
          type="button"
          onClick={onSave}
          disabled={!!saveState}
          className="rounded-full px-2.5 py-1 text-[11px] text-zinc-500 ring-1 ring-inset ring-zinc-200 transition-colors active:bg-zinc-100 disabled:text-zinc-400 disabled:ring-zinc-100"
        >
          {saveState?.status === "saved" ? "保存済み ✓" : saveState?.status === "saving" ? "保存中…" : "ノートに保存"}
        </button>
      </div>
    </div>
  );
}

const MAX_HISTORY = 12;

// 写真だけ送ったときにAIへ渡す既定メッセージ
const PHOTO_ONLY_TEXT = "この服、どう思う？";

// 履歴用テキスト。画像は再送しないので、写真を送ったこととカードの中身を文字で残す
function historyText(m: Message): string {
  if (m.role === "user") return m.image ? `（写真を送信）${m.text}` : m.text;
  if (!m.card) return m.text;
  const c = m.card;
  return `${m.text}\n（カード: ${c.verdict}／${c.headline}／ルーツ: ${c.story}／サイズ: ${c.fitNote}）`;
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 0,
      role: "assistant",
      text: "やあ、服友だよ。\n気になってる服のこと、気軽に話しかけてね。",
      local: true,
    },
  ]);
  const [input, setInput] = useState("");
  const [height, setHeight] = useState("");
  const [bodyType, setBodyType] = useState<BodyType | null>(null);
  const [photo, setPhoto] = useState<string | null>(null); // 上部ピンの「今見ている服」
  const [pendingImage, setPendingImage] = useState<CompressedImage | null>(null); // 次に送る1枚
  const [isCompressing, setIsCompressing] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [chips, setChips] = useState<string[]>(DEFAULT_CHIPS);
  // 服ノート
  const [notes, setNotes] = useState<FashionNote[]>([]);
  const [notesLoading, setNotesLoading] = useState(true);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [saveStates, setSaveStates] = useState<Record<number, SaveState>>({});
  const clientIdRef = useRef<string | null>(null);

  const nextId = useRef(1);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  function getClientId(): string {
    clientIdRef.current ??= getOrCreateClientId();
    return clientIdRef.current;
  }

  // 起動時にノート一覧を読み込む（ヘッダーの件数バッジ用）
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        clientIdRef.current ??= getOrCreateClientId();
        const res = await fetch(`/api/notes?clientId=${encodeURIComponent(clientIdRef.current)}`);
        const data = (await res.json().catch(() => ({}))) as { notes?: FashionNote[]; error?: string };
        if (cancelled) return;
        if (!res.ok || !Array.isArray(data.notes)) {
          setNotesError(data.error || "ノートを読み込めませんでした。");
        } else {
          setNotes(data.notes);
          setNotesError(null);
        }
      } catch {
        if (!cancelled) setNotesError("ノートを読み込めませんでした。電波の状態を確認してください。");
      } finally {
        if (!cancelled) setNotesLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveCard(message: Message) {
    const card = message.card;
    if (!card || saveStates[message.id]) return;
    setSaveStates((prev) => ({ ...prev, [message.id]: { status: "saving" } }));
    try {
      let thumbnailData: string | null = null;
      if (message.sourceImage) {
        // サムネ作成に失敗しても、カードの文字だけは保存する
        thumbnailData = await makeThumbnail(message.sourceImage).catch(() => null);
      }
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: getClientId(), ...card, thumbnailData }),
      });
      const data = (await res.json().catch(() => ({}))) as { note?: FashionNote; error?: string };
      if (!res.ok || !data.note) throw new Error(data.error || "ノートに保存できませんでした。");
      const note = data.note;
      setNotes((prev) => [note, ...prev]);
      setSaveStates((prev) => ({ ...prev, [message.id]: { status: "saved", noteId: note.id } }));
    } catch (err) {
      setSaveStates((prev) => {
        const next = { ...prev };
        delete next[message.id];
        return next;
      });
      setMessages((prev) => [
        ...prev,
        newMessage({
          role: "assistant",
          text: err instanceof Error && !(err instanceof TypeError) ? err.message : "ノートに保存できませんでした。電波の状態を確認してください。",
          isError: true,
          local: true,
        }),
      ]);
    }
  }

  async function deleteNote(note: FashionNote) {
    if (deletingId) return;
    if (!window.confirm(`「${note.headline}」をノートから削除しますか？`)) return;
    setDeletingId(note.id);
    try {
      const params = new URLSearchParams({ id: note.id, clientId: getClientId() });
      const res = await fetch(`/api/notes?${params}`, { method: "DELETE" });
      // 404 はすでに消えているので、一覧からは外す
      if (!res.ok && res.status !== 404) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "削除できませんでした。");
      }
      setNotes((prev) => prev.filter((n) => n.id !== note.id));
      // 会話中のカードを再び保存できるように戻す
      setSaveStates((prev) => {
        const next = { ...prev };
        for (const [key, state] of Object.entries(next)) {
          if (state.status === "saved" && state.noteId === note.id) delete next[Number(key)];
        }
        return next;
      });
      setNotesError(null);
    } catch (err) {
      setNotesError(err instanceof Error && !(err instanceof TypeError) ? err.message : "削除できませんでした。電波の状態を確認してください。");
    } finally {
      setDeletingId(null);
    }
  }

  const closeNotes = useCallback(() => setNotesOpen(false), []);

  function newMessage(m: Omit<Message, "id">): Message {
    return { id: nextId.current++, ...m };
  }

  async function sendText(text: string) {
    const image = pendingImage;
    const trimmed = text.trim() || (image ? PHOTO_ONLY_TEXT : "");
    if (!trimmed || isTyping || isCompressing) return;

    const userMessage = newMessage({ role: "user", text: trimmed, image: image?.dataUrl });
    const history = [...messages, userMessage]
      .filter((m) => !m.local && !m.isError && m.text)
      .slice(-MAX_HISTORY)
      .map((m) => ({ role: m.role, text: historyText(m) }));

    setMessages((prev) => [...prev, userMessage]);
    if (image) {
      setPhoto(image.dataUrl);
      setPendingImage(null);
    }
    setIsTyping(true);

    const heightNum = Number(height);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history,
          image: image ? { data: image.data, mimeType: image.mimeType } : null,
          heightCm: height && Number.isFinite(heightNum) ? heightNum : null,
          bodyType,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<ChatResponse> & {
        error?: string;
      };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || `返答を受け取れませんでした（${res.status}）。`);
      }
      const reply = data.reply;
      setMessages((prev) => [
        ...prev,
        newMessage({
          role: "assistant",
          text: reply,
          card: data.card ?? undefined,
          sourceImage: data.card ? image?.dataUrl : undefined,
        }),
      ]);
      // 有効なチップが返ってきたときだけ更新（無いときは今のチップを維持）
      if (Array.isArray(data.chips) && data.chips.length > 0) setChips(data.chips);
    } catch (err) {
      const message =
        err instanceof TypeError
          ? "通信できませんでした。電波の状態を確認してください。"
          : err instanceof Error
            ? err.message
            : "エラーが起きました。";
      setMessages((prev) => [
        ...prev,
        newMessage({ role: "assistant", text: message, isError: true, local: true }),
      ]);
    } finally {
      setIsTyping(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isTyping) return;
    void sendText(input);
    setInput("");
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // 同じ写真を再選択できるように
    if (!file || isTyping || isCompressing) return;
    setIsCompressing(true);
    try {
      setPendingImage(await compressImage(file));
    } catch (err) {
      const message =
        err instanceof ImageCompressError ? err.message : "写真を読み込めませんでした。別の写真で試してみてください。";
      setMessages((prev) => [
        ...prev,
        newMessage({ role: "assistant", text: message, isError: true, local: true }),
      ]);
    } finally {
      setIsCompressing(false);
    }
  }

  const canSend = (input.trim() !== "" || pendingImage !== null) && !isTyping && !isCompressing;

  return (
    <div className="flex h-dvh flex-col bg-zinc-50 text-zinc-900">
      {/* ヘッダー */}
      <header className="shrink-0 border-b border-zinc-200 bg-white pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-4 py-2">
          <div className="flex min-w-0 items-baseline gap-2">
            <h1 className="text-lg font-bold tracking-wide">服友</h1>
            <p className="truncate text-xs text-zinc-500">服好きな友達に、ちょっと相談</p>
          </div>
          <button
            type="button"
            onClick={() => setNotesOpen(true)}
            aria-label={`服ノートを開く（${notes.length}件）`}
            className="relative shrink-0 rounded-full border border-zinc-200 px-3 py-1 text-xs text-zinc-600 transition-colors active:bg-zinc-100"
          >
            ノート
            {notes.length > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-zinc-900 px-1 text-[10px] font-medium text-white">
                {notes.length >= 50 ? "50+" : notes.length}
              </span>
            )}
          </button>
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
            <div className="relative flex shrink-0 flex-col items-center gap-0.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo}
                alt="今見ている服"
                className="h-14 w-14 rounded-lg border border-zinc-200 object-cover"
              />
              <span className="text-[10px] text-zinc-400">今見ている服</span>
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
              className={`flex flex-col gap-1.5 ${m.role === "user" ? "items-end" : "items-start"}`}
            >
              <div
                className={`flex max-w-[80%] flex-col gap-2 whitespace-pre-wrap rounded-2xl px-4 py-2 text-[15px] leading-relaxed ${
                  m.role === "user"
                    ? "rounded-br-sm bg-zinc-900 text-white"
                    : m.isError
                      ? "rounded-bl-sm border border-red-200 bg-red-50 text-red-700"
                      : "rounded-bl-sm border border-zinc-200 bg-white"
                }`}
              >
                {m.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={m.image}
                    alt="送信した服の写真"
                    className="block h-auto max-h-64 w-auto max-w-full self-start rounded-lg object-contain"
                  />
                )}
                {m.text && <span>{m.text}</span>}
              </div>
              {m.card && (
                <MiniCard card={m.card} saveState={saveStates[m.id]} onSave={() => void saveCard(m)} />
              )}
            </div>
          ))}

          {isTyping && (
            <div className="flex justify-start" aria-live="polite">
              <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-zinc-200 bg-white px-4 py-2.5 text-sm text-zinc-500">
                <span className="flex gap-1">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.3s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.15s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400" />
                </span>
                考え中...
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
            {chips.map((chip, i) => (
              <button
                key={`${i}-${chip}`}
                type="button"
                onClick={() => sendText(chip)}
                disabled={isTyping}
                className="shrink-0 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm text-zinc-700 transition-colors active:bg-zinc-200 disabled:opacity-40"
              >
                {chip}
              </button>
            ))}
          </div>

          {(pendingImage || isCompressing) && (
            <div className="flex items-center gap-2 px-4 pb-2 text-xs text-zinc-500">
              {pendingImage ? (
                <>
                  <div className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={pendingImage.dataUrl}
                      alt="送信する写真"
                      className="h-12 w-12 rounded-lg border border-zinc-200 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPendingImage(null)}
                      aria-label="送信する写真を取り消す"
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900 text-[10px] text-white"
                    >
                      ×
                    </button>
                  </div>
                  <span>この写真を送ります。ひとこと添えても、そのまま送信してもOK</span>
                </>
              ) : (
                <span>写真を準備中…</span>
              )}
            </div>
          )}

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
              disabled={isTyping || isCompressing}
              aria-label="写真を選ぶ"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-200 text-lg transition-colors active:bg-zinc-100 disabled:opacity-40"
            >
              📷
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={pendingImage ? "ひとこと添える（空欄でもOK）" : "気になる服について話す…"}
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

      <NoteSheet
        open={notesOpen}
        notes={notes}
        loading={notesLoading}
        error={notesError}
        deletingId={deletingId}
        onClose={closeNotes}
        onDelete={(note) => void deleteNote(note)}
      />
    </div>
  );
}
