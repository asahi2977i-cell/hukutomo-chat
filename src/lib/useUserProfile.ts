"use client";

import { useMemo, useSyncExternalStore } from "react";
import { parseUserProfile, type UserProfile } from "@/lib/userProfile";

// マイサイズを localStorage に保存する。保存できない環境では、開いている間だけ覚えておく。

const STORAGE_KEY = "fukutomo:userProfile";

let cached: string | null | undefined; // undefined = まだ読んでいない
const listeners = new Set<() => void>();

function getSnapshot(): string | null {
  if (cached === undefined) {
    try {
      cached = localStorage.getItem(STORAGE_KEY);
    } catch {
      cached = null;
    }
  }
  return cached;
}

function getServerSnapshot(): string | null {
  return null;
}

function subscribe(listener: () => void) {
  // 別タブでの変更も反映する
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY && e.key !== null) return;
    cached = undefined;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function saveUserProfile(profile: UserProfile | null) {
  cached = profile ? JSON.stringify(profile) : null;
  try {
    if (cached === null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, cached);
  } catch {
    // プライベートブラウズなどで保存できなくても、この画面では使えるようにする
  }
  listeners.forEach((listener) => listener());
}

/** 未設定なら null */
export function useUserProfile(): UserProfile | null {
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return useMemo(() => {
    if (!raw) return null;
    try {
      return parseUserProfile(JSON.parse(raw));
    } catch {
      return null;
    }
  }, [raw]);
}
