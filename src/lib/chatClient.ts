import type { ChatMode, ChatResponse, WardrobeItem } from "@/lib/chatResponse";
import type { UserProfile } from "@/lib/userProfile";

// ブラウザから /api/chat を呼ぶ共通処理。

export type ChatPayload = {
  messages: { role: "user" | "assistant"; text: string }[];
  mode?: ChatMode;
  image?: { data: string; mimeType: string };
  images?: string[];
  wardrobeSummary?: WardrobeItem[];
  userProfile?: UserProfile;
};

/** 失敗したときは、そのまま画面に出せるメッセージの Error を投げる */
export async function postChat(payload: ChatPayload): Promise<ChatResponse> {
  let res: Response;
  try {
    res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error("通信できませんでした。電波の状態を確認してください。");
  }
  const data = (await res.json().catch(() => ({}))) as Partial<ChatResponse> & { error?: string };
  if (!res.ok || !data.reply) {
    throw new Error(data.error || `返答を受け取れませんでした（${res.status}）。`);
  }
  return { reply: data.reply, card: data.card ?? null, comparison: data.comparison ?? null, chips: data.chips ?? null };
}
