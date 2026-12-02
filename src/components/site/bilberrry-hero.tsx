"use client";

import { useEffect, useRef } from "react";
import { BERRY_PATH } from "./berry-path";

// Hero главной: ягодка Bilberrry наклоняется вслед за мышью, при наведении по контуру
// бежит «бенгальский огонь» (искры на canvas), после ухода мыши всё плавно гаснет.
// Home hero: the Bilberrry berry tilts after the mouse; on hover a "sparkler" runs along
// the outline (sparks on canvas), and everything fades back after the mouse leaves.
//
// Анимация — без React-состояния: всё через ref и rAF, чтобы не было ре-рендеров на каждый кадр.
// Animation uses no React state: refs + rAF only, so there are no re-renders per frame.

const VB_W = 16.5;
const VB_H = 24;
const PAD = 32; // запас canvas вокруг ягодки, чтобы искры не обрезались / canvas margin so sparks are not clipped
// Цвета искр берём из темы (--foreground / --primary / --muted-foreground) при старте.
// Spark colors come from the theme tokens at start.
const SPARK_VARS = ["--foreground", "--primary", "--muted-foreground"];

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };

// Рисуем и двигаем искры (общая функция для контура и для клика).
// Draw and move sparks (shared by the outline fire and the click burst).
function drawSparks(ctx: CanvasRenderingContext2D, list: Spark[]) {
  for (const s of list) {
    s.vy += 0.05; // гравитация / gravity
    s.vx *= 0.97;
    const px = s.x;
    const py = s.y;
    s.x += s.vx;
    s.y += s.vy;
    const t = s.life / s.max;
    ctx.strokeStyle = s.color;
    ctx.globalAlpha = t;
    ctx.lineWidth = s.size * t + 0.3;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(s.x, s.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function BilberrryHero() {
  const stageRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const fuseRef = useRef<SVGPathElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const burstRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const tilt = tiltRef.current;
    const path = pathRef.current;
    const fuse = fuseRef.current;
    const canvas = canvasRef.current;
    const section = sectionRef.current;
    const burst = burstRef.current;
    if (!stage || !tilt || !path || !fuse || !canvas || !section || !burst) return;

    // Уважаем системную настройку «уменьшить движение». / Respect "reduce motion".
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const ctx = canvas.getContext("2d");
    const bctx = burst.getContext("2d");
    let bursts: Spark[] = [];
    // Читаем токены заново при каждом вспыхивании — тема может переключиться на лету.
    // Re-read tokens on each burst — the theme can switch on the fly.
    const readColors = () => {
      const css = getComputedStyle(canvas);
      return SPARK_VARS.map((v) => css.getPropertyValue(v).trim() || "gray");
    };
    const length = path.getTotalLength();
    let target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };
    let hover = false;
    let intensity = 0; // 0..1 — плавное включение/выключение огня / smooth fire fade in/out
    let progress = 0; // позиция «фитиля» на контуре / fuse position on the outline
    let sparks: Spark[] = [];
    let raf = 0;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = r.width * dpr;
      canvas.height = r.height * dpr;
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Второй canvas — на весь hero, для вспышек по клику. / Second canvas covers the hero, for click bursts.
      const b = burst.getBoundingClientRect();
      burst.width = b.width * dpr;
      burst.height = b.height * dpr;
      bctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Мышь по всему окну → наклон в диапазоне −1..1. / Mouse over the whole window → tilt −1..1.
    const onMove = (e: PointerEvent) => {
      target = {
        x: (e.clientX / window.innerWidth) * 2 - 1,
        y: (e.clientY / window.innerHeight) * 2 - 1,
      };
    };
    const onEnter = () => (hover = true);
    const onLeave = () => (hover = false);
    // Клик — «бенгальская» вспышка в точке клика. / Click → sparkler burst at the click point.
    const onDown = (e: PointerEvent) => {
      const r = burst.getBoundingClientRect();
      const colors = readColors();
      for (let i = 0; i < 70; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 1 + Math.random() * 5;
        const max = 30 + Math.random() * 40;
        bursts.push({
          x: e.clientX - r.left,
          y: e.clientY - r.top,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 1,
          life: max,
          max,
          color: colors[(Math.random() * colors.length) | 0],
          size: 0.6 + Math.random() * 1.8,
        });
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    // ResizeObserver ловит любое изменение размеров (брейкпоинты, перенос строк), не только окна.
    // ResizeObserver catches any size change (breakpoints, text wrap), not only the window.
    const ro = new ResizeObserver(resize);
    ro.observe(section);
    ro.observe(tilt);
    stage.addEventListener("pointerenter", onEnter);
    stage.addEventListener("pointerleave", onLeave);
    section.addEventListener("pointerdown", onDown);

    const tick = () => {
      // lerp — «догоняем» цель, отсюда мягкость. / lerp toward the target — that's the softness.
      current.x += (target.x - current.x) * 0.08;
      current.y += (target.y - current.y) * 0.08;
      tilt.style.setProperty("--rx", `${(-current.y * 16).toFixed(2)}deg`);
      tilt.style.setProperty("--ry", `${(current.x * 20).toFixed(2)}deg`);
      tilt.style.setProperty("--gx", `${(50 + current.x * 30).toFixed(1)}%`);
      tilt.style.setProperty("--gy", `${(40 + current.y * 30).toFixed(1)}%`);

      intensity += ((hover ? 1 : 0) - intensity) * (hover ? 0.12 : 0.05);
      progress = (progress + length * 0.006 * (0.4 + intensity)) % length;

      // Яркий отрезок, бегущий по контуру. / Bright segment running along the outline.
      const seg = length * 0.12;
      fuse.style.strokeDasharray = `${seg} ${length - seg}`;
      fuse.style.strokeDashoffset = `${-progress}`;
      fuse.style.opacity = intensity.toFixed(3);

      if (ctx) {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        ctx.clearRect(0, 0, w, h);
        const bw = w - PAD * 2;
        const bh = h - PAD * 2;
        // Координаты точки на path → пиксели canvas (canvas совпадает с svg).
        // Point on the path → canvas pixels (canvas matches the svg box).
        const scale = Math.min(bw / VB_W, bh / VB_H);
        const ox = PAD + (bw - VB_W * scale) / 2;
        const oy = PAD + (bh - VB_H * scale) / 2;

        if (intensity > 0.05) {
          const p = path.getPointAtLength(progress);
          const n = Math.round(6 * intensity);
          const sparkColors = readColors();
          for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2;
            const s = 0.6 + Math.random() * 2.6;
            const max = 22 + Math.random() * 26;
            sparks.push({
              x: ox + p.x * scale,
              y: oy + p.y * scale,
              vx: Math.cos(a) * s,
              vy: Math.sin(a) * s - 0.6,
              life: max,
              max,
              color: sparkColors[(Math.random() * sparkColors.length) | 0],
              size: 0.6 + Math.random() * 1.6,
            });
          }
        }

        ctx.globalCompositeOperation = "source-over";
        sparks = sparks.filter((s) => --s.life > 0);
        drawSparks(ctx, sparks);
      }
      if (bctx) {
        bctx.clearRect(0, 0, burst.clientWidth, burst.clientHeight);
        bursts = bursts.filter((s) => --s.life > 0);
        drawSparks(bctx, bursts);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      ro.disconnect();
      stage.removeEventListener("pointerenter", onEnter);
      stage.removeEventListener("pointerleave", onLeave);
      section.removeEventListener("pointerdown", onDown);
    };
  }, []);

  return (
    <section ref={sectionRef} className="relative isolate overflow-hidden rounded-3xl border bg-card/40 px-6 py-12 sm:px-12 sm:py-16">
      <canvas ref={burstRef} aria-hidden className="pointer-events-none absolute inset-0 z-10 size-full" />
      {/* Фоновое свечение в цветах сайта. / Background glow in site colors. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_25%_40%,color-mix(in_oklch,var(--foreground)_8%,transparent),transparent_60%)]"
      />
      <div className="grid items-center gap-10 md:grid-cols-[auto_1fr]">
        <div
          ref={stageRef}
          aria-hidden
          className="mx-auto [perspective:900px]"
        >
          <div
            ref={tiltRef}
            className="relative h-56 w-40 [transform-style:preserve-3d] [transform:rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))] sm:h-72 sm:w-52"
          >
            <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="absolute inset-0 size-full overflow-visible drop-shadow-[0_10px_30px_color-mix(in_oklch,var(--foreground)_18%,transparent)]">
              <defs>
                <linearGradient id="berry-fill" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="var(--foreground)" />
                  <stop offset="55%" stopColor="color-mix(in oklch, var(--foreground) 80%, var(--background))" />
                  <stop offset="100%" stopColor="var(--muted-foreground)" />
                </linearGradient>
                <filter id="berry-glow" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="0.35" result="b" />
                  <feMerge>
                    <feMergeNode in="b" />
                    <feMergeNode in="b" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              <path ref={pathRef} d={BERRY_PATH} fill="url(#berry-fill)" fillRule="evenodd" />
              <path
                ref={fuseRef}
                d={BERRY_PATH}
                fill="none"
                stroke="var(--foreground)"
                strokeWidth="0.35"
                strokeLinecap="round"
                filter="url(#berry-glow)"
                style={{ opacity: 0 }}
              />
            </svg>
            {/* Блик, следующий за наклоном. / Highlight following the tilt. */}
            <div className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle_at_var(--gx,50%)_var(--gy,40%),color-mix(in_oklch,var(--background)_35%,transparent),transparent_45%)] mix-blend-overlay" />
            {/* У canvas — «свой» размер (как у img), inset его не растягивает: ширину/высоту задаём явно.
                Иначе canvas.width = rect.width * dpr раздувает его на каждом resize.
                A canvas has an intrinsic size (like img) — inset won't stretch it, so set width/height explicitly.
                Otherwise canvas.width = rect.width * dpr inflates it on every resize. */}
            <canvas ref={canvasRef} className="pointer-events-none absolute -top-8 -left-8 h-[calc(100%+4rem)] w-[calc(100%+4rem)]" />
          </div>
        </div>

        <div className="text-center md:text-left">
          <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-5xl">
            <span className="bg-gradient-to-r from-foreground to-muted-foreground bg-clip-text text-transparent">
              Next.js
            </span>{" "}
            for WordPress, WooCommerce, ACF, Yoast, Gravity&nbsp;Forms
          </h1>
          <p className="mt-4 text-lg text-muted-foreground">
            by{" "}
            <a
              href="https://bilberrry.com"
              target="_blank"
              rel="noopener"
              className="font-semibold text-foreground underline-offset-4 hover:underline"
            >
              Bilberrry
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}
