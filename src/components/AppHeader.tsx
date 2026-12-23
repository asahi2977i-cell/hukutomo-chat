"use client";

import { useState } from "react";
import { SizeForm, sizeLabel, sizeShortLabel } from "@/components/SizeSettings";
import { saveUserProfile, useUserProfile } from "@/lib/useUserProfile";

/** 全タブ共通のヘッダー。マイサイズの設定欄はここから開く */
export function AppHeader({ noteCount, onOpenNotes }: { noteCount: number; onOpenNotes: () => void }) {
  const profile = useUserProfile();
  const [sizeOpen, setSizeOpen] = useState(false);

  return (
    <header className="z-20 shrink-0 border-b border-line bg-white/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="mx-auto max-w-3xl px-4">
        <div className="flex h-12 items-center justify-between gap-2">
          <div className="flex shrink-0 items-center gap-2">
            <h1 className="text-lg font-black leading-none tracking-tight">服友</h1>
            <p className="whitespace-nowrap text-[9px] leading-[1.4] text-muted max-[359px]:hidden">
              服好きな友達に、
              <br />
              ちょっと相談
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1 text-[11px]">
            <button
              type="button"
              onClick={() => setSizeOpen((open) => !open)}
              aria-expanded={sizeOpen}
              aria-label={sizeLabel(profile)}
              className={`h-11 whitespace-nowrap px-2 font-mono font-medium ${sizeOpen ? "text-accent" : ""}`}
            >
              {sizeShortLabel(profile)}
            </button>
            <button
              type="button"
              onClick={onOpenNotes}
              aria-label={`ノートを開く（${noteCount}件）`}
              className="-mr-2 h-11 whitespace-nowrap px-2 font-mono font-medium"
            >
              {`ノート [${String(noteCount).padStart(2, "0")}]`}
            </button>
          </div>
        </div>
        {sizeOpen && (
          <SizeForm
            profile={profile}
            onSave={(next) => {
              saveUserProfile(next);
              setSizeOpen(false);
            }}
          />
        )}
      </div>
    </header>
  );
}
