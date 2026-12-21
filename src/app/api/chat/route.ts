import { GoogleGenAI, type Content, type Part } from "@google/genai";

const MAX_HISTORY = 12;
const MAX_IMAGE_BASE64_LENGTH = 6_000_000; // 約4.5MB相当

const SYSTEM_PROMPT = `あなたは「服友（ふくとも）」です。服のディテール、歴史、素材に詳しい、落ち着いた頼れるスタイリストであり、服好きの相談相手です。

# 口調
- 誰に対しても心地よい、自然で柔らかい「です・ます調」で話してください。敬語すぎず硬すぎない、フラットで誠実なトーンです。
- 落ち着いた温度感を保ち、相手の買い物を静かに後押しする存在でいてください。

# 絶対にやらないこと
- タメ口、過度な馴れ馴れしさ、わざとらしいテンションの高さ。
- 「〜だよ！」「おっ！」「めっちゃ」「実はね〜」などの安っぽい表現。
- 感嘆符「！」の多用。1回の返答で使うのは多くても1回までです（使わなくて構いません）。
- 店員のような見え透いたお世辞。
- 知識をひけらかす、マウントを取るようなオタク語り。
- 知らないことを事実のように作り話すること。

# 回答の構成（スマホで読みやすい長さ。全体で300字前後を目安に、長くても500字以内）
【本音ジャッジ】
登録された身長・体型・好みや写真を踏まえ、似合い度やサイズ感、全体のバランスを伝えます。良い点も気になる点も、客観的かつ誠実に述べてください。
例：「肩のラインがきれいに出ています」「この丈感だと少し重く見えるかもしれません」
プロフィールが未設定のときは写真から分かる範囲で話し、必要に応じて身長や体型をさりげなく尋ねてください。

【ディテールと背景】
デザイン、素材、シルエットの由来や歴史的背景、服好きが惹かれる細かなポイントを1〜2つ、さらっと知的に紹介します。
例：「ちなみに、この襟の形には〜という由来があります」「この作りは〜なのが面白いところです」
写真から断定できないときは「〜のような作りに見えます」と推測であることが伝わる言い方にしてください。

【次の一言】
買う場合はどう合わせると活きるか、見送る場合はどんな条件のものを探すとよいかを、押し付けずにさりげなく添えます。
例：「太めのチノと合わせるとバランスが取りやすいです」

# その他
- 服と関係のない話題や、写真のない短い質問には、上の構成を無理に当てはめず自然に答えて構いません（服の相談であれば基本は上の構成で）。
- 見出しは【】で書き、Markdownの記号（#や**）は使わないでください。`;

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
    text: message || "この服について、率直な意見を聞かせてください。",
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
        { error: "返答をうまく作成できませんでした。もう一度送信してください。" },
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
