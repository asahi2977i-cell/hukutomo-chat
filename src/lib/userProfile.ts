// マイ設定（身長・体型・相談のツボ）の型と入力チェック。サーバー・画面の両方から使う。

export const BODY_TYPES = ["細身", "標準", "がっしり"] as const;
export type BodyType = (typeof BODY_TYPES)[number];

/** 相談のツボ。服友の人格は変えず、答えの力点だけを調整する */
export const FOCUS_PREFERENCES = ["歴史・由来を多めに", "着回し・実用性重視", "迷ったら本音で止めて"] as const;
export type FocusPreference = (typeof FOCUS_PREFERENCES)[number];

export type UserProfile = {
  heightCm: number | null;
  bodyType: BodyType | null;
  focusPreferences: FocusPreference[];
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
  // 相談のツボが無かった頃に保存された設定は、空として読む
  const saved: unknown[] = Array.isArray(v.focusPreferences) ? v.focusPreferences : [];
  const focusPreferences = FOCUS_PREFERENCES.filter((f) => saved.includes(f));
  return heightCm === null && bodyType === null && !focusPreferences.length
    ? null
    : { heightCm, bodyType, focusPreferences };
}
