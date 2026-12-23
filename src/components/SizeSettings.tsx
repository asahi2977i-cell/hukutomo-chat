"use client";

import { FormEvent, useState } from "react";
import {
  BODY_TYPES,
  FOCUS_PREFERENCES,
  MAX_HEIGHT_CM,
  MIN_HEIGHT_CM,
  parseUserProfile,
  type UserProfile,
} from "@/lib/userProfile";

function sizeText(profile: UserProfile | null): string {
  return [profile?.heightCm && `${profile.heightCm}cm`, profile?.bodyType].filter(Boolean).join("・");
}

/** 読み上げ用のラベル */
export function sizeLabel(profile: UserProfile | null): string {
  if (!profile) return "マイサイズ設定（身長・体型・相談のツボ）";
  return `マイサイズ：${[sizeText(profile), ...profile.focusPreferences].filter(Boolean).join("・")}`;
}

/** ヘッダー用の短い表記 */
export function sizeShortLabel(profile: UserProfile | null): string {
  return `${sizeText(profile) || "マイサイズ"} ▽`;
}

/** マイサイズの入力欄。開くたびにマウントして、保存済みの値から始める */
export function SizeForm({
  profile,
  onSave,
}: {
  profile: UserProfile | null;
  onSave: (profile: UserProfile | null) => void;
}) {
  const [height, setHeight] = useState(profile?.heightCm ? String(profile.heightCm) : "");
  const [bodyType, setBodyType] = useState(profile?.bodyType ?? null);
  const [focus, setFocus] = useState(profile?.focusPreferences ?? []);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSave(parseUserProfile({ heightCm: height ? Number(height) : null, bodyType, focusPreferences: focus }));
  }

  return (
    <form
      id="size-form"
      onSubmit={handleSubmit}
      className="mb-3 flex flex-col gap-3 rounded-2xl border border-line bg-white p-3.5 text-sm"
    >
      <label className="flex items-center gap-3">
        <span className="w-8 shrink-0 text-muted">身長</span>
        <span className="flex items-center gap-1 rounded-lg border border-line bg-card px-2 focus-within:border-accent">
          <input
            type="number"
            inputMode="numeric"
            min={MIN_HEIGHT_CM}
            max={MAX_HEIGHT_CM}
            value={height}
            onChange={(e) => setHeight(e.target.value)}
            placeholder="未設定"
            aria-label="身長（cm）"
            className="w-20 bg-transparent py-1.5 text-base outline-none placeholder:text-sm placeholder:text-muted"
          />
          <span className="text-xs text-muted">cm</span>
        </span>
      </label>
      <div className="flex items-center gap-3">
        <span className="w-8 shrink-0 text-muted">体型</span>
        <div className="flex gap-1.5" role="group" aria-label="体型">
          {BODY_TYPES.map((t) => {
            const selected = bodyType === t;
            return (
              <button
                key={t}
                type="button"
                aria-pressed={selected}
                onClick={() => setBodyType(selected ? null : t)}
                className={`rounded-full border px-3 py-1.5 ${
                  selected ? "border-accent bg-card font-medium text-accent" : "border-line bg-card"
                }`}
              >
                {t}
              </button>
            );
          })}
        </div>
      </div>
      <div className="border-t border-line pt-3">
        <p id="focus-label" className="font-bold">
          よく聞きたいこと<span className="ml-1.5 text-xs font-normal text-muted">相談のツボ・いくつでも</span>
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-labelledby="focus-label">
          {FOCUS_PREFERENCES.map((f) => {
            const selected = focus.includes(f);
            return (
              <button
                key={f}
                type="button"
                aria-pressed={selected}
                onClick={() => setFocus(selected ? focus.filter((x) => x !== f) : [...focus, f])}
                className={`rounded-full border px-3 py-1.5 text-[13px] ${
                  selected ? "border-accent font-medium text-accent" : "border-line"
                }`}
              >
                {f}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted">ぜんぶ任意。答え方の参考にするよ</p>
        <div className="flex shrink-0 gap-1">
          {profile && (
            <button type="button" onClick={() => onSave(null)} className="px-2 py-1.5 text-xs text-muted underline">
              設定を消す
            </button>
          )}
          <button type="submit" className="rounded-full bg-ink px-4 py-1.5 font-bold text-card">
            保存
          </button>
        </div>
      </div>
    </form>
  );
}
