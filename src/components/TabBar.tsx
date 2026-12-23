import { ArchiveIcon, CameraIcon, ChatIcon, CompareIcon } from "@/components/ui";

export type Tab = "show" | "notes" | "compare" | "chat";

const TABS = [
  { id: "show", label: "見せる", Icon: CameraIcon },
  { id: "notes", label: "ノート", Icon: ArchiveIcon },
  { id: "compare", label: "どっち買い", Icon: CompareIcon },
  { id: "chat", label: "トーク", Icon: ChatIcon },
] as const;

/** 画面下に重ねるタブバー。高さは globals.css の --tabbar と合わせている */
export function TabBar({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  return (
    <nav
      aria-label="メインメニュー"
      className="absolute inset-x-0 bottom-0 z-30 border-t border-zinc-900/10 bg-white/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
    >
      <div className="mx-auto grid h-14 max-w-xl grid-cols-4">
        {TABS.map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${active ? "text-ink" : "text-muted"}`}
            >
              <span
                aria-hidden
                className={`absolute top-0 h-0.5 w-6 rounded-full bg-accent transition-[scale,opacity] duration-300 ${active ? "" : "scale-x-0 opacity-0"}`}
              />
              <Icon className="h-[22px] w-[22px]" />
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
