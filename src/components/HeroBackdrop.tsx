"use client";

import { useEffect, useRef } from "react";

// 初期画面のステージ背景。方眼グリッド（中央だけ歪む）→ オーラ → 等高線 の順に重ねる。
// 親（ステージ）の中心に置き、はみ出した分は StartScreen 側で切り取る。操作の邪魔はしない。

const CELL = 22; // globals.css の bg-grid と同じ間隔
const LENS_CELLS = 22; // 歪みメッシュの一辺（マス数）
const LENS_SIZE = CELL * LENS_CELLS;
const LENS_RADIUS = LENS_SIZE / 2;
const LENS_STRENGTH = 0.3;

// 中心ほど内側へ引き寄せる。端では0になり、周りの平らな方眼とつながる
function warp(x: number, y: number): string {
  const t = Math.max(0, 1 - (x * x + y * y) / (LENS_RADIUS * LENS_RADIUS));
  const k = 1 - LENS_STRENGTH * t * t;
  return `${(x * k + LENS_RADIUS).toFixed(1)} ${(y * k + LENS_RADIUS).toFixed(1)}`;
}

const MESH = Array.from({ length: LENS_CELLS }, (_, i) => {
  const a = i * CELL - LENS_RADIUS;
  const steps = Array.from({ length: LENS_CELLS + 1 }, (_, j) => j * CELL - LENS_RADIUS);
  return `M${steps.map((b) => warp(a, b)).join("L")}M${steps.map((b) => warp(b, a)).join("L")}`;
}).join("");

const CONTOURS = [
  "M237,205C239 210 241 218 237 222C234 227 225 229 219 229C213 229 209 224 204 222C199 220 194 221 190 218C186 215 179 210 178 205C178 200 182 193 186 190C190 186 196 184 202 183C207 182 213 182 218 183C223 185 226 189 229 193C232 197 236 200 237 205Z",
  "M260,203C263 212 265 227 260 233C254 240 237 244 227 243C217 243 210 235 201 232C193 229 184 231 176 226C169 221 158 211 157 203C156 195 164 183 171 177C178 170 188 166 198 164C207 162 218 163 226 166C234 169 239 176 245 182C250 188 258 194 260 203Z",
  "M284,201C288 213 290 235 282 244C274 254 249 257 235 257C221 256 211 246 199 242C186 239 172 241 162 234C151 227 136 213 135 201C135 189 146 173 156 164C166 155 181 148 193 146C206 143 222 145 233 149C244 153 252 163 260 172C269 180 281 189 284 201Z",
  "M309,199C314 215 315 244 304 255C293 267 260 269 242 269C224 269 212 257 196 253C180 249 160 252 146 243C133 234 115 214 114 199C114 184 129 164 142 152C154 140 173 130 189 127C206 124 226 126 241 132C255 138 265 150 276 161C287 172 305 183 309 199Z",
  "M336,197C341 216 340 252 326 266C311 280 271 280 249 280C227 280 213 268 193 264C173 259 147 264 130 253C113 242 94 216 94 197C93 178 112 154 127 139C143 125 165 112 185 109C205 105 230 109 248 116C266 123 277 136 292 150C307 163 330 178 336 197Z",
  "M363,195C369 218 365 260 347 276C329 292 281 290 255 290C229 290 214 280 190 275C166 271 133 276 113 263C94 250 73 218 73 195C73 172 95 145 113 127C131 110 157 95 181 90C205 85 234 92 255 100C277 108 290 123 308 139C326 155 356 172 363 195Z",
  "M391,193C398 219 389 268 367 285C346 303 292 299 262 300C232 300 214 292 187 288C159 283 118 289 96 273C74 257 53 219 54 193C54 167 79 135 99 115C120 95 150 77 177 71C204 66 238 75 262 84C287 94 304 109 325 127C347 145 384 167 391 193Z",
  "M420,191C427 221 412 275 387 295C361 314 302 308 268 309C234 310 215 305 183 301C152 297 103 302 78 284C54 265 33 221 35 191C36 161 62 126 85 103C108 80 142 59 173 53C204 48 241 59 269 69C297 80 318 95 343 115C368 136 412 161 420 191Z",
  "M449,189C457 222 434 282 405 303C376 324 311 315 273 317C236 319 215 319 179 315C144 311 88 315 61 294C33 273 14 223 16 189C18 155 45 116 71 90C96 65 135 41 169 35C203 29 244 43 276 55C308 66 332 81 361 103C390 125 442 156 449 189Z",
  "M479,187C486 224 455 287 422 310C389 333 320 322 279 325C238 328 214 334 175 330C135 327 72 329 43 305C13 281 -5 225 -2 187C0 149 28 106 56 78C84 49 127 24 165 17C203 11 246 28 282 40C318 52 348 65 381 90C413 114 472 150 479 187Z",
  "M509,185C516 225 475 293 438 317C400 342 330 328 285 333C240 338 213 349 170 347C127 344 57 342 25 315C-7 289 -23 227 -20 185C-17 143 11 96 42 65C72 34 120 7 161 0C203 -6 249 13 289 26C329 39 364 50 401 76C438 103 503 145 509 185Z",
];

const FOLLOW_LIMIT = 26; // オーラが指・カーソルに寄る最大距離（px）

export function HeroBackdrop() {
  const rootRef = useRef<HTMLDivElement>(null);

  // PCはカーソル、スマホはタップした位置へ、オーラをわずかに寄せる（なめらかさはCSSのtransition任せ）
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const follow = (e: PointerEvent) => {
      const root = rootRef.current;
      if (!root || (e.type === "pointermove" && e.pointerType !== "mouse")) return;
      const x = (e.clientX / window.innerWidth) * 2 - 1;
      const y = (e.clientY / window.innerHeight) * 2 - 1;
      root.style.setProperty("--follow-x", `${(x * FOLLOW_LIMIT).toFixed(1)}px`);
      root.style.setProperty("--follow-y", `${(y * FOLLOW_LIMIT).toFixed(1)}px`);
    };
    window.addEventListener("pointermove", follow, { passive: true });
    window.addEventListener("pointerdown", follow, { passive: true });
    return () => {
      window.removeEventListener("pointermove", follow);
      window.removeEventListener("pointerdown", follow);
    };
  }, []);

  return (
    <div ref={rootRef} aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 -z-10">
      {/* 平らな方眼。一辺は CELL の偶数倍にして、中央のメッシュと線をそろえる */}
      <div className="absolute -left-[1980px] -top-[1980px] h-[3960px] w-[3960px] bg-grid" />

      <svg
        viewBox={`0 0 ${LENS_SIZE} ${LENS_SIZE}`}
        width={LENS_SIZE}
        height={LENS_SIZE}
        className="absolute max-w-none -translate-x-1/2 -translate-y-1/2 bg-white"
      >
        <defs>
          <radialGradient id="hero-mesh" gradientUnits="userSpaceOnUse" cx={LENS_RADIUS} cy={LENS_RADIUS} r={LENS_RADIUS}>
            <stop offset="0" stopColor="#2563eb" stopOpacity="0.34" />
            <stop offset="0.6" stopColor="#1e3a8a" stopOpacity="0.16" />
            <stop offset="1" stopColor="#0f172a" stopOpacity="0.05" />
          </radialGradient>
        </defs>
        <path d={MESH} fill="none" stroke="url(#hero-mesh)" />
      </svg>

      <div className="hero-follow absolute">
        <div className="absolute -left-[300px] -top-[300px] h-[600px] w-[600px]">
          <div className="hero-breathe-slow absolute inset-0 bg-[radial-gradient(circle_at_36%_62%,rgb(24_24_27/0.2),rgb(24_24_27/0.07)_22%,transparent_39%)] will-change-transform" />
          <div className="hero-breathe absolute inset-0 bg-[radial-gradient(circle_at_58%_42%,rgb(37_99_235/0.36),rgb(37_99_235/0.15)_26%,transparent_50%)] will-change-transform" />
          <div className="hero-breathe-slow absolute inset-0 bg-[radial-gradient(circle_at_40%_36%,rgb(96_165_250/0.24),transparent_38%)] will-change-transform" />
        </div>
      </div>

      <div className="hero-rotate absolute -left-[250px] -top-[250px] h-[500px] w-[500px] will-change-transform">
        <svg viewBox="0 0 440 440" className="hero-swell h-full w-full overflow-visible opacity-25" fill="none" stroke="#2563eb" strokeWidth="0.8">
          {CONTOURS.map((d) => (
            <path key={d} d={d} />
          ))}
        </svg>
      </div>
    </div>
  );
}
