// ブラウザ側で写真を縮小・JPEG圧縮して、/api/chat に送れる base64 にする。
// Vercel のリクエスト上限や iPhone の大きな写真でも送れるようにするための処理。

export type CompressedImage = {
  data: string; // base64（data: の接頭辞なし）
  mimeType: "image/jpeg";
  dataUrl: string; // 画面表示用
};

const MAX_LONG_SIDE = 1024;
const JPEG_QUALITY = 0.8;
// 元ファイルがこれより大きい場合は読み込まずにエラーにする（端末のメモリ対策）
const MAX_SOURCE_BYTES = 30 * 1024 * 1024;
// 圧縮後の上限（サーバー側の上限より少し小さめ）
const MAX_OUTPUT_BASE64_LENGTH = 1_400_000;

export class ImageCompressError extends Error {}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(
        new ImageCompressError(
          "この形式の写真は読み込めませんでした。JPEG か PNG の写真で試してみてください。",
        ),
      );
    };
    img.src = url;
  });
}

export async function compressImage(file: File): Promise<CompressedImage> {
  if (file.type && !file.type.startsWith("image/")) {
    throw new ImageCompressError("画像ファイルを選んでください。");
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new ImageCompressError(
      "写真のサイズが大きすぎます（30MBまで）。別の写真か、スクリーンショットで試してみてください。",
    );
  }

  const img = await loadImage(file);
  const { naturalWidth: w, naturalHeight: h } = img;
  if (!w || !h) throw new ImageCompressError("写真を読み込めませんでした。");

  const scale = Math.min(1, MAX_LONG_SIDE / Math.max(w, h));
  const width = Math.max(1, Math.round(w * scale));
  const height = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ImageCompressError("写真の圧縮に失敗しました。");
  // 透過PNGが黒くならないよう白で塗ってから描く
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
  const data = dataUrl.slice(dataUrl.indexOf(",") + 1);
  if (!data) throw new ImageCompressError("写真の圧縮に失敗しました。");
  if (data.length > MAX_OUTPUT_BASE64_LENGTH) {
    throw new ImageCompressError("圧縮しても写真が大きすぎました。別の写真で試してみてください。");
  }
  return { data, mimeType: "image/jpeg", dataUrl };
}

const THUMB_LONG_SIDE = 360;
const THUMB_QUALITY = 0.7;

/** 表示中の写真（data URL）から、ノート保存用の小さなサムネ（長辺360px・JPEG 0.7）を作る */
export function makeThumbnail(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;
      const scale = Math.min(1, THUMB_LONG_SIDE / Math.max(w, h));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new ImageCompressError("サムネイルを作れませんでした。"));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", THUMB_QUALITY));
    };
    img.onerror = () => reject(new ImageCompressError("サムネイルを作れませんでした。"));
    img.src = dataUrl;
  });
}
