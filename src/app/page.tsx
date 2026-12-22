"use client";

import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { HeroBackdrop } from "@/components/HeroBackdrop";
import { MiniCard, type SaveState } from "@/components/MiniCard";
import { NoteSheet } from "@/components/NoteSheet";
import { SizeForm, sizeLabel, sizeShortLabel } from "@/components/SizeSettings";
import { CameraIcon, StartScreen } from "@/components/StartScreen";
import type { ChatCard, ChatResponse } from "@/lib/chatResponse";
import {
  compressImage,
  ImageCompressError,
  makeThumbnail,
  type CompressedImage,
} from "@/lib/imageCompress";
import type { FashionNote } from "@/lib/notes";
import type { Sample } from "@/lib/samples";
import { saveUserProfile, useUserProfile } from "@/lib/useUserProfile";

// 会話0件のときは写真メインの初期画面、始まったらチャット（ミニカード・写真解析・服ノート）。

type Message = {
  id: number;
  role: "user" | "assistant";
  text: string;
  image?: string; // 圧縮後の data URL（表示用。APIへは送信したターンだけ渡す）。体験サンプルではSVGのパス
  sampleNote?: string; // 体験サンプルのときだけ。イラストの内容をAIに文字で伝える
  card?: ChatCard;
  sourceImage?: string; // カードを出したターンにユーザーが送った写真（ノートのサムネ用）
  // AIに履歴として渡さないメッセージ（エラーなど）
  local?: boolean;
  isError?: boolean;
};

const DEFAULT_CHIPS = [
  "サイズ感を深掘り",
  "作りの背景ある？",
  "合わせるなら何色？",
  "今回は見送る理由",
];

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

const MAX_HISTORY = 12;

// 写真だけ送ったときにAIへ渡す既定メッセージ
const PHOTO_ONLY_TEXT = "この服、どう思う？";

// 履歴用テキスト。画像は再送しないので、写真を送ったこととカードの中身を文字で残す
function historyText(m: Message): string {
  if (m.sampleNote) return `（体験サンプルのイラストを送信: ${m.sampleNote}）${m.text}`;
  if (m.role === "user") return m.image ? `（写真を送信）${m.text}` : m.text;
  if (!m.card) return m.text;
  const c = m.card;
  return `${m.text}\n（カード: ${c.verdict}／${c.headline}／ルーツ: ${c.story}／サイズ: ${c.fitNote}）`;
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const userProfile = useUserProfile();
  const [sizeOpen, setSizeOpen] = useState(false);
  const [startError, setStartError] = useState<string | null>(null); // 初期画面に出す写真エラー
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

  // 「最初から」を押すたびに増える。前の会話の返答が遅れて届いても混ざらないようにする
  const sessionRef = useRef(0);
  const nextId = useRef(1);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const hasConversation = messages.length > 0;

  useEffect(() => {
    // 体験サンプルを開いた直後は、写真の吹き出しから順に読めるよう上端のままにする
    if (messages.length === 2 && messages[0].sampleNote) return;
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
    const session = sessionRef.current;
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
      if (session !== sessionRef.current) return;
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
    setStartError(null);
    const session = sessionRef.current;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history,
          image: image ? { data: image.data, mimeType: image.mimeType } : null,
          ...(userProfile ? { userProfile } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<ChatResponse> & {
        error?: string;
      };
      if (session !== sessionRef.current) return;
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
      if (session !== sessionRef.current) return;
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
      if (session === sessionRef.current) setIsTyping(false);
    }
  }

  // 体験サンプル: APIを待たずに、写真の投稿とカード付きの返答をその場で並べる
  function startSample(sample: Sample) {
    setPendingImage(null);
    setStartError(null);
    setMessages([
      newMessage({ role: "user", text: sample.userText, image: sample.image, sampleNote: sample.imageNote }),
      newMessage({ role: "assistant", text: sample.reply, card: sample.card, sourceImage: sample.image }),
    ]);
    setChips(sample.chips);
  }

  function resetConversation() {
    // サンプルを見ただけなら確認なしで戻る
    const hasOwnMessage = messages.some((m) => m.role === "user" && !m.sampleNote);
    if (hasOwnMessage && !window.confirm("この会話を消して、最初の画面に戻りますか？（保存したノートは残ります）")) return;
    sessionRef.current++;
    setMessages([]);
    setChips(DEFAULT_CHIPS);
    setInput("");
    setPhoto(null);
    setPendingImage(null);
    setSaveStates({});
    setStartError(null);
    setIsTyping(false);
    setIsCompressing(false);
  }

  function submitInput() {
    if (!canSend) return;
    void sendText(input);
    setInput("");
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    submitInput();
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // 同じ写真を再選択できるように
    if (!file || isTyping || isCompressing) return;
    const session = sessionRef.current;
    setIsCompressing(true);
    setStartError(null);
    try {
      const compressed = await compressImage(file);
      if (session === sessionRef.current) setPendingImage(compressed);
    } catch (err) {
      if (session !== sessionRef.current) return;
      const message =
        err instanceof ImageCompressError ? err.message : "写真を読み込めませんでした。別の写真で試してみてください。";
      if (!hasConversation) {
        setStartError(message);
        return;
      }
      setMessages((prev) => [
        ...prev,
        newMessage({ role: "assistant", text: message, isError: true, local: true }),
      ]);
    } finally {
      if (session === sessionRef.current) setIsCompressing(false);
    }
  }

  const canSend = (input.trim() !== "" || pendingImage !== null) && !isTyping && !isCompressing;

  return (
    <div className="relative isolate flex h-dvh flex-col bg-grid text-ink">
      {!hasConversation && <HeroBackdrop />}

      {/* ヘッダー */}
      <header className="shrink-0 border-b border-zinc-200/80 bg-white/50 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-xl px-4 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="shrink-0">
              <h1 className="origin-left scale-x-115 text-xl font-extrabold leading-none tracking-[0.1em]">服友</h1>
              <p className="mt-1.5 whitespace-nowrap text-[8px] font-medium leading-none tracking-[0.2em] text-zinc-500">
                ARCHIVE &amp; ROOTS
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {hasConversation && (
                <button
                  type="button"
                  onClick={resetConversation}
                  className="rounded-full px-2 py-2 text-xs text-muted transition-colors active:bg-sub"
                >
                  最初から
                </button>
              )}
              <button
                type="button"
                onClick={() => setSizeOpen((open) => !open)}
                aria-expanded={sizeOpen}
                aria-label={sizeLabel(userProfile)}
                className={`rounded-full border px-3 py-2 text-xs font-medium backdrop-blur-md transition-colors active:bg-sub ${
                  sizeOpen ? "border-accent bg-white/75 text-accent" : "border-zinc-200/80 bg-white/75"
                }`}
              >
                {sizeShortLabel(userProfile)}
              </button>
              <button
                type="button"
                onClick={() => setNotesOpen(true)}
                aria-label={`服ノートを開く（${notes.length}件）`}
                className="relative rounded-full border border-zinc-200/80 bg-white/75 backdrop-blur-md px-3 py-2 text-xs font-medium transition-colors active:bg-sub"
              >
                ノート
                {notes.length > 0 && (
                  <span className="absolute -right-1 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] text-card">
                    {notes.length >= 50 ? "50+" : notes.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {sizeOpen && (
            <SizeForm
              profile={userProfile}
              onSave={(profile) => {
                saveUserProfile(profile);
                setSizeOpen(false);
              }}
            />
          )}

          {/* 今見ている服のピン */}
          {photo && (
            <div className="mt-2.5 flex items-center gap-2.5">
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo} alt="今見ている服" className="h-11 w-11 rounded-lg border border-line object-cover" />
                <button
                  type="button"
                  onClick={() => setPhoto(null)}
                  aria-label="写真のピンを外す"
                  className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-[10px] text-card"
                >
                  ×
                </button>
              </div>
              <span className="text-[11px] text-muted">今見ている服</span>
            </div>
          )}
        </div>
      </header>

      {/* 会話0件なら初期画面、始まったら会話欄（key を分けてスクロール位置を引き継がない） */}
      <main
        key={hasConversation ? "chat" : "start"}
        className="flex-1 overflow-y-auto overscroll-contain px-4 py-4"
      >
        {!hasConversation ? (
          <StartScreen
            pendingPhoto={pendingImage?.dataUrl ?? null}
            isCompressing={isCompressing}
            error={startError}
            onTakePhoto={() => cameraInputRef.current?.click()}
            onPickPhoto={() => fileInputRef.current?.click()}
            onSendPhoto={submitInput}
            onSample={startSample}
          />
        ) : (
          <div className="mx-auto flex max-w-xl flex-col gap-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col gap-2 ${m.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`flex max-w-[88%] flex-col gap-2 whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed ${
                    m.role === "user"
                      ? "rounded-br-sm bg-ink text-card"
                      : m.isError
                        ? "rounded-bl-sm border border-red-200 bg-red-50 text-red-700"
                        : "rounded-bl-sm border border-zinc-200/80 bg-white/85"
                  }`}
                >
                  {m.image && (
                    <div className="relative self-start">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={m.image}
                        alt={m.sampleNote ? `体験サンプルのイラスト: ${m.sampleNote}` : "送信した服の写真"}
                        className={`block h-auto w-auto max-w-full rounded-lg object-contain ${m.sampleNote ? "max-h-44" : "max-h-64"}`}
                      />
                      {m.sampleNote && (
                        <span className="absolute left-1.5 top-1.5 rounded-lg bg-card px-1.5 py-0.5 text-[11px] font-bold leading-normal text-ink">
                          サンプル
                        </span>
                      )}
                    </div>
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
                <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-zinc-200/80 bg-white/85 px-4 py-2.5 text-sm text-muted">
                  <span className="flex gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted [animation-delay:-0.3s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted [animation-delay:-0.15s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted" />
                  </span>
                  考え中...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </main>

      {/* 下部固定: 返信チップ + 入力欄。初期画面では入力欄だけを控えめに出す */}
      <footer
        className={`shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 ${
          hasConversation ? "border-t border-zinc-200/80 bg-white/50" : ""
        }`}
      >
        <div className="mx-auto max-w-xl">
          {hasConversation && (
            <div className="flex gap-2 overflow-x-auto px-4 pb-2 pt-0.5 [scrollbar-width:none]">
              {chips.map((chip, i) => (
                <button
                  key={`${i}-${chip}`}
                  type="button"
                  onClick={() => sendText(chip)}
                  disabled={isTyping || isCompressing}
                  className="shrink-0 rounded-full border border-zinc-200/80 bg-white/75 px-3 py-1.5 text-sm transition-colors active:bg-sub disabled:opacity-40"
                >
                  {chip}
                </button>
              ))}
            </div>
          )}

          {hasConversation && (pendingImage || isCompressing) && (
            <div className="flex items-center gap-2 px-4 pb-2 pt-1 text-xs text-muted">
              {pendingImage ? (
                <>
                  <div className="relative shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={pendingImage.dataUrl}
                      alt="送信する写真"
                      className="h-12 w-12 rounded-lg border border-line object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPendingImage(null)}
                      aria-label="送信する写真を取り消す"
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-[10px] text-card"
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

          {/* 写真を選ぶ用と、カメラを直接開く用 */}
          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />
          <form onSubmit={handleSubmit} className="mx-4 flex min-h-12 items-center gap-1 rounded-full border border-zinc-200 bg-white/85 p-1 shadow-sm backdrop-blur-md focus-within:border-accent">
            {hasConversation && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isTyping || isCompressing}
                aria-label="写真を選ぶ"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors active:bg-sub disabled:opacity-40"
              >
                <CameraIcon />
              </button>
            )}
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                pendingImage
                  ? "ひとこと添える（空欄でもOK）"
                  : hasConversation
                    ? "気になる服について話す…"
                    : "ブランド名や迷ってることだけ聞いてもOK"
              }
              aria-label="メッセージ"
              enterKeyHint="send"
              className={`min-w-0 flex-1 bg-transparent py-2 pr-2 text-base outline-none placeholder:text-[13px] placeholder:text-muted ${
                hasConversation ? "pl-1" : "pl-4"
              }`}
            />
            {/* 初期画面では、送れるものがあるときだけ送信ボタンを出す */}
            {(hasConversation || canSend) && (
              <button
                type="submit"
                disabled={!canSend}
                className="shrink-0 rounded-full bg-ink px-4 py-2.5 text-sm font-bold text-card transition-opacity disabled:opacity-35"
              >
                送信
              </button>
            )}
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
