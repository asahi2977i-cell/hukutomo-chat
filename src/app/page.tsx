"use client";

import { ChangeEvent, useCallback, useRef, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { ChatView, type ChatContext, type Message } from "@/components/ChatView";
import { CompareView } from "@/components/CompareView";
import { NoteDetailSheet } from "@/components/NoteDetailSheet";
import { NotesView } from "@/components/NotesView";
import { ShowView } from "@/components/ShowView";
import { TabBar, type Tab } from "@/components/TabBar";
import { postChat } from "@/lib/chatClient";
import { compressImage, ImageCompressError, type CompressedImage } from "@/lib/imageCompress";
import type { FashionNote } from "@/lib/notes";
import type { Sample } from "@/lib/samples";
import { useNotes } from "@/lib/useNotes";
import { useUserProfile } from "@/lib/useUserProfile";

// 4タブ（見せる・ノート・どっち買い・トーク）の切り替えと、会話の送受信をまとめる。

const STARTER_CHIPS = ["M-65って何が名作？", "古着のサイズの選び方", "黒以外の上着なら？"];
const DEFAULT_CHIPS = ["サイズ感を深掘り", "作りの背景ある？", "合わせるなら何色？", "今回は見送る理由"];
const CONTEXT_CHIPS = ["何と合わせる？", "ルーツを詳しく", "長く着るコツは？"];

const MAX_HISTORY = 12;

// 写真だけ送ったときにAIへ渡す既定メッセージ。服かタグかは服友が見分ける
const PHOTO_ONLY_TEXT = "これ、どう思う？";

// 履歴用テキスト。画像は再送しないので、写真を送ったこととカードの中身を文字で残す
function historyText(m: Message): string {
  if (m.role === "user") {
    const context = m.context ? `（${m.context.text}）\n` : "";
    if (m.sampleNote) return `（体験サンプルのイラストを送信: ${m.sampleNote}）${m.text}`;
    return `${context}${m.image ? "（写真を送信）" : ""}${m.text}`;
  }
  if (!m.card) return m.text;
  const c = m.card;
  const material = c.materialNote ? `／素材・年代: ${c.materialNote}` : "";
  return `${m.text}\n（カード: ${c.verdict}／${c.headline}／ルーツ: ${c.story}／サイズ: ${c.fitNote}${material}）`;
}

export default function Home() {
  const [tab, setTab] = useState<Tab>("show");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [pendingImage, setPendingImage] = useState<CompressedImage | null>(null); // トークで次に送る1枚
  const [context, setContext] = useState<ChatContext | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [chips, setChips] = useState<string[]>(STARTER_CHIPS);
  const [showError, setShowError] = useState<string | null>(null);
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);

  const userProfile = useUserProfile();
  const store = useNotes();
  const openNote = store.notes.find((n) => n.id === openNoteId);

  // 「最初から」を押すたびに増える。前の会話の返答が遅れて届いても混ざらないようにする
  const sessionRef = useRef(0);
  const nextId = useRef(1);
  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  // 写真を選んだらすぐ送るか（見せるタブ）、入力欄に添付するだけか（トーク）
  const sendNowRef = useRef(false);

  function newMessage(m: Omit<Message, "id">): Message {
    return { id: nextId.current++, ...m };
  }

  async function send(text: string, image: CompressedImage | null) {
    if (isTyping) return;
    const trimmed = text.trim() || (image ? PHOTO_ONLY_TEXT : "");
    if (!trimmed) return;

    const userMessage = newMessage({
      role: "user",
      text: trimmed,
      image: image?.dataUrl,
      context: context ?? undefined,
    });
    const history = [...messages, userMessage]
      .filter((m) => !m.isError)
      .slice(-MAX_HISTORY)
      .map((m) => ({ role: m.role, text: historyText(m) }));

    setMessages((prev) => [...prev, userMessage]);
    setContext(null);
    setIsTyping(true);
    const session = sessionRef.current;

    try {
      const data = await postChat({
        messages: history,
        ...(image ? { image: { data: image.data, mimeType: image.mimeType } } : {}),
        wardrobeSummary: store.wardrobe,
        ...(userProfile ? { userProfile } : {}),
      });
      if (session !== sessionRef.current) return;
      setMessages((prev) => [
        ...prev,
        newMessage({
          role: "assistant",
          text: data.reply,
          card: data.card ?? undefined,
          sourceImage: data.card ? image?.dataUrl : undefined,
        }),
      ]);
      setChips(data.chips?.length ? data.chips : DEFAULT_CHIPS);
    } catch (err) {
      if (session !== sessionRef.current) return;
      setMessages((prev) => [
        ...prev,
        newMessage({ role: "assistant", text: err instanceof Error ? err.message : "エラーが起きました。", isError: true }),
      ]);
    } finally {
      if (session === sessionRef.current) setIsTyping(false);
    }
  }

  function submitComposer() {
    void send(input, pendingImage);
    setInput("");
    setPendingImage(null);
  }

  function pickPhoto(source: "camera" | "library", sendNow: boolean) {
    sendNowRef.current = sendNow;
    (source === "camera" ? cameraRef : libraryRef).current?.click();
  }

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // 同じ写真を再選択できるように
    if (!file || isTyping || isCompressing) return;
    const sendNow = sendNowRef.current;
    const session = sessionRef.current;
    setIsCompressing(true);
    setShowError(null);
    try {
      const image = await compressImage(file);
      if (session !== sessionRef.current) return;
      if (sendNow) {
        setTab("chat");
        void send("", image);
      } else {
        setPendingImage(image);
      }
    } catch (err) {
      const message =
        err instanceof ImageCompressError ? err.message : "写真を読み込めませんでした。別の写真で試してみてください。";
      if (sendNow) setShowError(message);
      else setMessages((prev) => [...prev, newMessage({ role: "assistant", text: message, isError: true })]);
    } finally {
      setIsCompressing(false);
    }
  }

  // 体験サンプル: APIを待たずに、写真の投稿とカード付きの返答をその場で並べる
  function startSample(sample: Sample) {
    setMessages((prev) => [
      ...prev,
      newMessage({ role: "user", text: sample.userText, image: sample.image, sampleNote: sample.imageNote }),
      newMessage({ role: "assistant", text: sample.reply, card: sample.card, sourceImage: sample.image }),
    ]);
    setChips(sample.chips);
    setContext(null);
    setTab("chat");
  }

  function askAbout(next: ChatContext) {
    setContext(next);
    setChips(CONTEXT_CHIPS);
    setOpenNoteId(null);
    setTab("chat");
  }

  function askAboutNote(note: FashionNote) {
    askAbout({
      label: `「${note.headline}」`,
      text: `服ノートに保存した服の話。判定: ${note.verdict}／${note.headline}／由来: ${note.story}／ひとこと: ${note.fitNote}`,
    });
  }

  function resetConversation() {
    // サンプルを見ただけなら確認なしで戻る
    const hasOwnMessage = messages.some((m) => m.role === "user" && !m.sampleNote);
    if (hasOwnMessage && !window.confirm("この会話を消して、最初からにしますか？（保存したノートは残ります）")) return;
    sessionRef.current++;
    setMessages([]);
    setChips(STARTER_CHIPS);
    setInput("");
    setPendingImage(null);
    setContext(null);
    setIsTyping(false);
  }

  async function deleteNote(note: FashionNote) {
    if (!window.confirm(`「${note.headline}」をノートから削除しますか？`)) return;
    if (await store.remove(note)) setOpenNoteId(null);
  }

  const closeNote = useCallback(() => setOpenNoteId(null), []);

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-white text-ink">
      <AppHeader noteCount={store.notes.length} onOpenNotes={() => setTab("notes")} />

      {/* 写真を選ぶ用と、カメラを直接開く用 */}
      <input ref={libraryRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={handleFile} className="hidden" />

      <main className="relative min-h-0 flex-1">
        {tab === "show" && (
          <div className="view">
            <ShowView
              busy={isTyping || isCompressing}
              isCompressing={isCompressing}
              error={showError}
              notes={store.notes}
              notesLoading={store.loading}
              onPhoto={(source) => pickPhoto(source, true)}
              onCompare={() => setTab("compare")}
              onSample={startSample}
              onOpenNote={(note) => setOpenNoteId(note.id)}
              onOpenNotes={() => setTab("notes")}
            />
          </div>
        )}
        {tab === "notes" && (
          <div className="view">
            <NotesView store={store} onOpen={(note) => setOpenNoteId(note.id)} onShow={() => setTab("show")} />
          </div>
        )}
        <div className="view" hidden={tab !== "compare"}>
          <CompareView store={store} profile={userProfile} onAsk={askAbout} />
        </div>
        {tab === "chat" && (
          <div className="view-fixed">
            <ChatView
              messages={messages}
              isTyping={isTyping}
              chips={chips}
              input={input}
              pendingImage={pendingImage}
              isCompressing={isCompressing}
              context={context}
              store={store}
              onInput={setInput}
              onSubmit={submitComposer}
              onChip={(chip) => void send(chip, null)}
              onPickPhoto={() => pickPhoto("library", false)}
              onClearPhoto={() => setPendingImage(null)}
              onClearContext={() => setContext(null)}
              onReset={resetConversation}
            />
          </div>
        )}
      </main>

      <TabBar tab={tab} onChange={setTab} />

      {openNote && (
        <NoteDetailSheet
          note={openNote}
          deleting={store.deletingId === openNote.id}
          error={store.error}
          onClose={closeNote}
          onAsk={() => askAboutNote(openNote)}
          onDelete={() => void deleteNote(openNote)}
        />
      )}
    </div>
  );
}
