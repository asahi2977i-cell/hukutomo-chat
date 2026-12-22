import { ApiError, GoogleGenAI, type Content } from "@google/genai";
import { CHAT_RESPONSE_SCHEMA, parseModelOutput } from "@/lib/chatResponse";
import { buildSystemPrompt } from "@/lib/fukutomoPrompt";

// Phase 2-B: テキスト会話 + ミニカード + チップ（JSON出力）+ 写真1枚の解析。

// 2026-12-22 にこのAPIキーのモデル一覧から実測で選定（画像入力 + JSON出力で安定して応答したもの）
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_FALLBACK_MODEL = "gemini-3.1-flash-lite";
const MAX_HISTORY = 12;
const MAX_TEXT_LENGTH = 1000;
// 1モデルあたりの待ち時間。メイン＋待機＋フォールバックでも45秒以内に収まるようにする
const REQUEST_TIMEOUT_MS = 20_000;
const RETRY_DELAY_MIN_MS = 1_000;
const RETRY_DELAY_JITTER_MS = 500;
// 混雑・一時的な過負荷・タイムアウトとみなしてフォールバックするステータス
// 429: 利用上限 / 503: 混雑 / 504: モデル側のタイムアウト（DEADLINE_EXCEEDED）またはこちら側のタイムアウト
const BUSY_STATUSES = new Set([429, 503, 504]);
// 画像は「今回送る1枚」だけ。base64 で約1.5MBまで（ブラウザ側で1024px・JPEGに圧縮済みの想定）
const MAX_IMAGE_BASE64_LENGTH = 2_000_000;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

type ChatMessage = { role: "user" | "assistant"; text: string };

type ChatImage = { data: string; mimeType: string };

type ChatRequest = {
  messages?: ChatMessage[];
  image?: ChatImage | null;
  heightCm?: number | null;
  bodyType?: string | null;
};

function errorResponse(status: number, error: string) {
  return Response.json({ error }, { status });
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// エラーをHTTPステータスに寄せる。こちら側のタイムアウト（中断）は 504 扱いにする
function errorStatus(err: unknown): number | null {
  if (err instanceof ApiError) return err.status;
  // SDK の httpOptions.timeout 超過は DOMException(AbortError) で投げられる
  const name = (err as { name?: unknown } | null)?.name;
  if (name === "AbortError" || name === "TimeoutError") return 504;
  return null;
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return errorResponse(500, "サーバーに GEMINI_API_KEY が設定されていません。");
  }

  let body: ChatRequest;
  try {
    body = (await request.json()) as ChatRequest;
  } catch {
    return errorResponse(400, "リクエストの形式が正しくありません。");
  }

  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .filter(
      (m): m is ChatMessage =>
        (m?.role === "user" || m?.role === "assistant") &&
        typeof m.text === "string" &&
        m.text.trim() !== "",
    )
    .slice(-MAX_HISTORY);

  // Gemini には user の発言から始まる履歴を渡す
  while (messages.length && messages[0].role !== "user") messages.shift();

  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return errorResponse(400, "メッセージを入力してください。");
  }

  let image: ChatImage | null = null;
  if (body.image != null) {
    const { data, mimeType } = body.image as Partial<ChatImage>;
    if (typeof data !== "string" || typeof mimeType !== "string" || !ALLOWED_IMAGE_TYPES.has(mimeType)) {
      return errorResponse(400, "写真の形式に対応していません。JPEG か PNG の写真で送ってください。");
    }
    if (data.length > MAX_IMAGE_BASE64_LENGTH) {
      return errorResponse(400, "写真のデータが大きすぎます。もう少し小さい写真で送ってください。");
    }
    if (!BASE64_PATTERN.test(data)) {
      return errorResponse(400, "写真のデータが正しくありません。もう一度選び直してください。");
    }
    image = { data, mimeType };
  }

  const contents: Content[] = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.text.slice(0, MAX_TEXT_LENGTH) }],
  }));
  // 画像は最新のユーザー発言にだけ添付する（過去の画像は再送しない）
  if (image) {
    contents[contents.length - 1].parts?.unshift({
      inlineData: { mimeType: image.mimeType, data: image.data },
    });
  }

  const heightCm =
    typeof body.heightCm === "number" && body.heightCm >= 100 && body.heightCm <= 230
      ? Math.round(body.heightCm)
      : null;
  const bodyType =
    typeof body.bodyType === "string" && body.bodyType.trim()
      ? body.bodyType.trim().slice(0, 20)
      : null;

  const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: REQUEST_TIMEOUT_MS } });
  const systemInstruction = buildSystemPrompt({ heightCm, bodyType });

  const generate = (model: string) =>
    ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        temperature: 0.8,
        responseMimeType: "application/json",
        responseJsonSchema: CHAT_RESPONSE_SCHEMA,
      },
    });

  const primaryModel = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || DEFAULT_FALLBACK_MODEL;

  // メイン → （1〜1.5秒待って）フォールバック の順に試す
  const models = fallbackModel === primaryModel ? [primaryModel] : [primaryModel, fallbackModel];
  let lastStatus: number | null = null;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    if (i > 0) await sleep(RETRY_DELAY_MIN_MS + Math.random() * RETRY_DELAY_JITTER_MS);
    const started = Date.now();
    try {
      const response = await generate(model);
      const raw = response.text?.trim();
      if (!raw) {
        console.warn(`[chat] model=${model} empty response (${Date.now() - started}ms)`);
        return errorResponse(500, "返答を作れませんでした。もう一度送ってみてください。");
      }
      if (i > 0) console.info(`[chat] fallback model=${model} ok (${Date.now() - started}ms)`);
      // JSONが崩れていても画面を落とさないよう、失敗時は生テキストを reply にして返す
      return Response.json(parseModelOutput(raw));
    } catch (err) {
      const status = errorStatus(err);
      // ログにはモデル名・ステータス・所要時間だけを残す（会話内容やキーは出さない）
      console.warn(
        `[chat] model=${model} status=${status ?? "unknown"} (${Date.now() - started}ms)` +
          (i + 1 < models.length && status !== null && BUSY_STATUSES.has(status)
            ? " -> retry with fallback"
            : ""),
      );
      if (status === null || !BUSY_STATUSES.has(status)) {
        return errorResponse(500, "AIとの通信でエラーが起きました。時間をおいて試してください。");
      }
      lastStatus = status;
    }
  }

  if (lastStatus === 429) {
    return errorResponse(
      429,
      "いまAIの利用上限に達しています。数分おいてから、もう一度送ってみてください。",
    );
  }
  return errorResponse(503, "AIが混み合っています。少し時間をおいて送ってみてください。");
}
