"use client";

import {
  ChangeEvent,
  FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

type Message = {
  id: number;
  role: "user" | "assistant";
  text: string;
  image?: string; // data URL（プレビュー用）
  isError?: boolean;
};

type Profile = {
  height: string;
  bodyType: string;
  preferences: string;
};

type PendingImage = {
  dataUrl: string;
  mimeType: string;
  base64: string;
};

const BODY_TYPES = ["未設定", "細身", "普通", "がっしり", "ぽっちゃり"] as const;
const PROFILE_KEY = "fukutomo:profile";
const EMPTY_PROFILE: Profile = { height: "", bodyType: "未設定", preferences: "" };
const MAX_IMAGE_SIDE = 1280;
const JPEG_QUALITY = 0.8;

// ---- localStorage と同期するプロフィールストア ----
const profileListeners = new Set<() => void>();

function subscribeProfile(callback: () => void) {
  profileListeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    profileListeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

function getProfileSnapshot(): string | null {
  try {
    return localStorage.getItem(PROFILE_KEY);
  } catch {
    return null;
  }
}

function saveProfile(profile: Profile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // 保存できない環境（プライベートモード等）は無視
  }
  profileListeners.forEach((l) => l());
}

function parseProfile(raw: string | null): Profile {
  if (!raw) return EMPTY_PROFILE;
  try {
    return { ...EMPTY_PROFILE, ...(JSON.parse(raw) as Partial<Profile>) };
  } catch {
    return EMPTY_PROFILE;
  }
}

// ---- 画像を長辺1280px以下のJPEGに縮小 ----
async function resizeImage(file: File): Promise<PendingImage> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("画像を読み込めませんでした"));
      el.src = url;
    });
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.round(img.naturalWidth * scale);
    const height = Math.round(img.naturalHeight * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("画像を処理できませんでした");
    ctx.fillStyle = "#fff"; // 透過PNG対策
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
    return { dataUrl, mimeType: "image/jpeg", base64: dataUrl.split(",")[1] };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 0,
      role: "assistant",
      text: "こんにちは、服友です。気になっている服があれば、写真を送ってください。似合い度やバランスを率直にお伝えしつつ、その服ならではのディテールや背景もご紹介します。\n\n上の「マイプロフィール」に身長や体型を入れておくと、より具体的にアドバイスできます。",
    },
  ]);
  const [input, setInput] = useState("");
  const [pendingImage, setPendingImage] = useState<PendingImage | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const rawProfile = useSyncExternalStore(subscribeProfile, getProfileSnapshot, () => null);
  const profile = useMemo(() => parseProfile(rawProfile), [rawProfile]);
  const profileSummary = [
    profile.height.trim(),
    profile.bodyType !== "未設定" ? profile.bodyType : "",
  ]
    .filter(Boolean)
    .join("・");

  const nextId = useRef(1);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  function updateProfile(patch: Partial<Profile>) {
    saveProfile({ ...profile, ...patch });
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // 同じ写真を再選択できるように
    if (!file) return;
    setIsProcessingImage(true);
    try {
      setPendingImage(await resizeImage(file));
    } catch {
      alert("写真を読み込めませんでした。別の写真でお試しください。");
    } finally {
      setIsProcessingImage(false);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = input.trim();
    if ((!text && !pendingImage) || isLoading) return;

    const history = messages
      .filter((m) => m.id !== 0 && !m.isError)
      .map((m) => ({ role: m.role, text: m.text, hadImage: Boolean(m.image) }));

    const userMessage: Message = {
      id: nextId.current++,
      role: "user",
      text,
      image: pendingImage?.dataUrl,
    };
    const imageToSend = pendingImage;

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setPendingImage(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          image: imageToSend
            ? { mimeType: imageToSend.mimeType, data: imageToSend.base64 }
            : null,
          history,
          profile,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || "返答を受け取れませんでした。");
      }
      setMessages((prev) => [
        ...prev,
        { id: nextId.current++, role: "assistant", text: data.reply! },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: nextId.current++,
          role: "assistant",
          text: err instanceof Error ? err.message : "エラーが起きました。",
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  const canSend = (input.trim() !== "" || pendingImage !== null) && !isLoading;

  return (
    <div className="flex h-dvh flex-col bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <div className="px-4 py-3 text-center">
          <h1 className="text-2xl font-bold tracking-wide">服友</h1>
          <p className="text-sm text-zinc-500">買い物中の本音アドバイザー</p>
        </div>

        <div className="mx-auto max-w-2xl px-4 pb-2">
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            aria-expanded={profileOpen}
            className="flex w-full items-center justify-between rounded-lg bg-zinc-100 px-3 py-2 text-sm"
          >
            <span className="font-medium">
              マイプロフィール
              {profileSummary && (
                <span className="ml-2 font-normal text-zinc-500">{profileSummary}</span>
              )}
            </span>
            <span className="text-zinc-500">{profileOpen ? "▲ 閉じる" : "▼ 開く"}</span>
          </button>

          {profileOpen && (
            <div className="mt-2 flex flex-col gap-3 rounded-lg border border-zinc-200 p-3 text-sm">
              <label className="flex flex-col gap-1">
                <span className="text-zinc-600">身長</span>
                <input
                  type="text"
                  value={profile.height}
                  onChange={(e) => updateProfile({ height: e.target.value })}
                  placeholder="例：170cm"
                  className="rounded-md border border-zinc-300 px-3 py-2 text-base outline-none focus:border-zinc-900"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-zinc-600">体型</span>
                <select
                  value={profile.bodyType}
                  onChange={(e) => updateProfile({ bodyType: e.target.value })}
                  className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-base outline-none focus:border-zinc-900"
                >
                  {BODY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-zinc-600">好みのテイストやこだわり</span>
                <textarea
                  value={profile.preferences}
                  onChange={(e) => updateProfile({ preferences: e.target.value })}
                  placeholder="例：アメカジ好き、ゆったり着たい"
                  rows={2}
                  className="resize-none rounded-md border border-zinc-300 px-3 py-2 text-base outline-none focus:border-zinc-900"
                />
              </label>
              <p className="text-xs text-zinc-400">入力内容はこの端末に自動保存されます。</p>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex max-w-2xl flex-col gap-3">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`flex max-w-[80%] flex-col gap-2 whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm leading-relaxed ${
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
                    className="max-h-64 w-auto rounded-lg object-contain"
                  />
                )}
                {m.text && <span>{m.text}</span>}
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex justify-start" aria-live="polite">
              <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-500">
                <span className="flex gap-1">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.3s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.15s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-400" />
                </span>
                服友が確認しています…
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </main>

      <footer className="border-t border-zinc-200 bg-white px-4 py-3">
        <div className="mx-auto max-w-2xl">
          {(pendingImage || isProcessingImage) && (
            <div className="mb-2 flex items-center gap-2">
              {pendingImage ? (
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={pendingImage.dataUrl}
                    alt="添付する写真"
                    className="h-16 w-16 rounded-lg border border-zinc-200 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setPendingImage(null)}
                    aria-label="写真を外す"
                    className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-zinc-900 text-xs text-white"
                  >
                    ×
                  </button>
                </div>
              ) : (
                <span className="text-xs text-zinc-500">写真を準備中…</span>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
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
              disabled={isLoading || isProcessingImage}
              aria-label="写真を添付"
              title="写真を添付"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-300 text-lg transition-colors hover:bg-zinc-100 disabled:opacity-40"
            >
              📷
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={pendingImage ? "ひとこと添える（任意）" : "気になる服について相談する…"}
              aria-label="メッセージ"
              className="min-w-0 flex-1 rounded-full border border-zinc-300 px-4 py-2 text-base outline-none focus:border-zinc-900"
            />
            <button
              type="submit"
              disabled={!canSend}
              className="shrink-0 rounded-full bg-zinc-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:cursor-not-allowed disabled:bg-zinc-300"
            >
              送信
            </button>
          </form>
        </div>
      </footer>
    </div>
  );
}
