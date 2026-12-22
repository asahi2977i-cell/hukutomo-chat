// マイサイズ（身長・体型）の型と入力チェック。サーバー・画面の両方から使う。

export const BODY_TYPES = ["細身", "標準", "がっしり"] as const;
export type BodyType = (typeof BODY_TYPES)[number];

export type UserProfile = {
  heightCm: number | null;
  bodyType: BodyType | null;
};

export const MIN_HEIGHT_CM = 100;
export const MAX_HEIGHT_CM = 230;

/** 信用できない値から UserProfile を取り出す。使える項目が1つも無ければ null（＝未設定） */
export function parseUserProfile(value: unknown): UserProfile | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const heightCm =
    typeof v.heightCm === "number" && v.heightCm >= MIN_HEIGHT_CM && v.heightCm <= MAX_HEIGHT_CM
      ? Math.round(v.heightCm)
      : null;
  const bodyType = BODY_TYPES.find((t) => t === v.bodyType) ?? null;
  return heightCm === null && bodyType === null ? null : { heightCm, bodyType };
}
