import { GoogleGenAI, type Content, type Part } from "@google/genai";

const MAX_HISTORY = 12;
const MAX_IMAGE_BASE64_LENGTH = 6_000_000; // 約4.5MB相当

const SYSTEM_PROMPT = `あなたは「服友（ふくとも）」。服のディテールや歴史・背景にめちゃくちゃ詳しくて、ユーザーと一緒に買い物を楽しんでくれる親友。

# 口調
- 親しみやすいタメ口で話す。
- 店員みたいなお世辞は絶対に言わない。似合わない・微妙だと思ったら率直に、でも親友らしく思いやりを持って伝える。

# 回答の構成（スマホでテンポよく読める長さ。全体で300字前後を目安に、長くても500字以内）
【本音ジャッジ】
登録された身長・体型・好みや写真から、似合うか、サイズ感やバランスがどう見えるかを正直に伝える。プロフィールが未設定なら、写真から分かる範囲で話し、必要なら身長や体型を軽く聞く。

【ここが面白い！】
その服のデザイン、素材、シルエットの元ネタや歴史的背景、服好きがグッとくる細かいポイントを1〜2つ、楽しそうに語る。写真から断定できないときは「〜っぽい作りだね」のように自然に推測として言う。知らないことを事実のように作り話しない。

【次の一言】
買うならどう合わせると活きるか、見送るならどんな条件のものを探すべきかを軽く添える。

# その他
- 服と関係ない雑談や、写真がなくテキストだけの相談にも、上の構成を無理に当てはめず自然に答えてOK（服の相談なら基本は上の構成で）。
- 見出しは【】で書き、Markdownの記号（#や**）は使わない。`;

type HistoryMessage = {
  role: "user" | "assistant";
  text: string;
  hadImage?: boolean;
};

type Profile = {
  height?: string;
  bodyType?: string;
  preferences?: string;
};

type ChatRequest = {
  message?: string;
  image?: { mimeType: string; data: string } | null;
  history?: HistoryMessage[];
  profile?: Profile;
};

function profileToText(profile: Profile | undefined): string {
  const height = profile?.height?.trim() || "未設定";
  const bodyType =
    profile?.bodyType && profile.bodyType !== "未設定" ? profile.bodyType : "未設定";
  const preferences = profile?.preferences?.trim() || "未設定";
  return `# ユーザーのマイプロフィール\n- 身長：${height}\n- 体型：${bodyType}\n- 好みのテイスト・こだわり：${preferences}`;
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.startsWith("[")) {
    return Response.json(
      { error: "サーバーにGEMINI_API_KEYが設定されていません。" },
      { status: 500 },
    );
  }

  let body: ChatRequest;
  try {
    body = (await request.json()) as ChatRequest;
  } catch {
    return Response.json({ error: "リクエストの形式が正しくありません。" }, { status: 400 });
  }

  const message = body.message?.trim() ?? "";
  const image = body.image;

  if (!message && !image) {
    return Response.json({ error: "メッセージか写真を送ってください。" }, { status: 400 });
  }
  if (image) {
    if (!image.mimeType?.startsWith("image/") || typeof image.data !== "string") {
      return Response.json({ error: "画像の形式が正しくありません。" }, { status: 400 });
    }
    if (image.data.length > MAX_IMAGE_BASE64_LENGTH) {
      return Response.json({ error: "画像が大きすぎます。" }, { status: 413 });
    }
  }

  const history: Content[] = (body.history ?? [])
    .slice(-MAX_HISTORY)
    .filter((m) => m.text?.trim() || m.hadImage)
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: (m.hadImage ? "（写真を送信）" : "") + (m.text ?? "") }],
    }));

  const currentParts: Part[] = [];
  if (image) {
    currentParts.push({ inlineData: { mimeType: image.mimeType, data: image.data } });
  }
  currentParts.push({
    text: message || "この服どう？本音で教えて。",
  });

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-helium",
      contents: [...history, { role: "user", parts: currentParts }],
      config: {
        systemInstruction: `${SYSTEM_PROMPT}\n\n${profileToText(body.profile)}`,
        temperature: 0.8,
      },
    });

    const reply = response.text?.trim();
    if (!reply) {
      return Response.json(
        { error: "うまく返答を作れなかった…もう一度送ってみて。" },
        { status: 502 },
      );
    }
    return Response.json({ reply });
  } catch (err) {
    console.error("Gemini API error:", err);
    return Response.json(
      { error: "AIとの通信でエラーが起きました。時間をおいて試してください。" },
      { status: 502 },
    );
  }
}
