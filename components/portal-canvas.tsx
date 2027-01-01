"use client";

import { useEffect, useMemo, useRef } from "react";
import type { ParticleKind, UniverseConfig } from "@/lib/universes";

interface Spark {
  angle: number;
  radialOffset: number;
  speed: number;
  size: number;
  life: number;
  maxLife: number;
  driftR: number;
  driftA: number;
  alpha: number;
}

function makeSpark(kind: ParticleKind, seed?: number): Spark {
  const r = seed !== undefined ? (Math.sin(seed * 91.7) + 1) * 0.5 : Math.random();
  const r2 = seed !== undefined ? (Math.cos(seed * 47.3) + 1) * 0.5 : Math.random();
  return {
    angle: r * Math.PI * 2,
    radialOffset: (r2 - 0.5) * 14,
    speed: (kind === "rain" ? 0.4 : 0.16) + r * 0.35,
    size: kind === "stars" ? 1 + r2 * 1.8 : 1.1 + r2 * 2.2,
    life: r2 * 120,
    maxLife: 80 + r * 100,
    driftR: (r2 - 0.3) * (kind === "sparks" || kind === "embers" ? 0.55 : 0.25),
    driftA: (r - 0.5) * 0.012,
    alpha: 0.45 + r2 * 0.55
  };
}

function parseRgb(str: string): [number, number, number] {
  const parts = str.split(",").map(v => Number(v.trim()));
  return [parts[0] || 236, parts[1] || 194, parts[2] || 118];
}

/**
 * Persistent Canvas 2D dimensional portal boundary and escaping particle renderer.
 * Smoothly interpolates universe ring color and flare intensity across transitions
 * without tearing down or resetting particles between selections.
 */
export function MainPortalCanvas({
  universe,
  inView,
  primed,
  transitionBoost
}: {
  universe: UniverseConfig;
  inView: boolean;
  primed: boolean;
  transitionBoost: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const colors = useMemo(() => ({
    accent: parseRgb(universe.accentRgb), secondary: parseRgb(universe.secondaryRgb)
  }), [universe.accentRgb, universe.secondaryRgb]);
  const stateRef = useRef({ universe, inView, primed, transitionBoost, colors });
  const updateRef = useRef<() => void>(null);
  stateRef.current = { universe, inView, primed, transitionBoost, colors };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sparks: Spark[] = Array.from({ length: 44 }, (_, i) =>
      makeSpark(stateRef.current.universe.particleType, i + 1)
    );
    let [curAr, curAg, curAb] = stateRef.current.colors.accent;
    let [curSr, curSg, curSb] = stateRef.current.colors.secondary;
    let curIntensity = 1;

    let raf = 0;
    let time = 0;
    let last = 0;
    let width = 0;
    let height = 0;
    let visible = typeof IntersectionObserver === "undefined";
    let resolution = 1;
    let lateFrames = 0;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = matchMedia("(pointer: coarse)");

    const fitBuffer = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, coarse.matches ? 1.25 : 1.75) * resolution;
      const pixelWidth = Math.round(width * dpr);
      const pixelHeight = Math.round(height * dpr);
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      width = rect.width;
      height = rect.height;
      fitBuffer();
    };

    const drawFrame = (staticMode: boolean, dt = 0.016) => {
      const { universe: u, primed: isPrimed, transitionBoost: boost, colors } = stateRef.current;
      const w = width;
      const h = height;
      if (!w || !h) return;

      const [tAr, tAg, tAb] = colors.accent;
      const [tSr, tSg, tSb] = colors.secondary;
      const targetIntensity = boost ? 1.42 : isPrimed ? 1.2 : 1;

      if (staticMode) {
        curAr = tAr;
        curAg = tAg;
        curAb = tAb;
        curSr = tSr;
        curSg = tSg;
        curSb = tSb;
        curIntensity = 1;
      } else {
        const lerp = 1 - Math.exp(-dt * 9.5);
        curAr += (tAr - curAr) * lerp;
        curAg += (tAg - curAg) * lerp;
        curAb += (tAb - curAb) * lerp;
        curSr += (tSr - curSr) * lerp;
        curSg += (tSg - curSg) * lerp;
        curSb += (tSb - curSb) * lerp;
        curIntensity += (targetIntensity - curIntensity) * lerp;
      }

      const ar = Math.round(curAr);
      const ag = Math.round(curAg);
      const ab = Math.round(curAb);
      const sr = Math.round(curSr);
      const sg = Math.round(curSg);
      const sb = Math.round(curSb);

      ctx.clearRect(0, 0, w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;
      const radius = Math.min(w, h) * 0.39;

      // 1. Soft radial energy halo
      const halo = ctx.createRadialGradient(cx, cy, radius * 0.84, cx, cy, radius * 1.25);
      halo.addColorStop(0, "transparent");
      halo.addColorStop(0.38, `rgba(${ar},${ag},${ab},${0.22 * curIntensity})`);
      halo.addColorStop(0.65, `rgba(${sr},${sg},${sb},${0.1 * curIntensity})`);
      halo.addColorStop(1, "transparent");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.25, 0, Math.PI * 2);
      ctx.fill();

      // 2. Multi-filament irregular dimensional energy rings
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const rings = u.portalShape === "fractured-geo" ? 5 : 7;
      for (let i = 0; i < rings; i++) {
        const phase = time * (0.28 + i * 0.08) * (i % 2 === 0 ? 1 : -1) + i * 1.1;
        const rBase = radius + (i - 3) * 2.4;
        ctx.beginPath();
        const segments = u.portalShape === "fractured-geo" ? 18 : 64;
        for (let s = 0; s <= segments; s++) {
          const a = (s / segments) * Math.PI * 2;
          const wave =
            u.portalShape === "fractured-geo"
              ? Math.sin(a * 6 + phase) * 3.8 + Math.cos(a * 3 - phase) * 2.2
              : Math.sin(a * 4 + phase) * 2.5 + Math.cos(a * 7 - phase * 1.3) * 1.6;
          const r = rBase + wave;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        const alpha = (i === 3 ? 0.72 : 0.24 + (i % 3) * 0.1) * curIntensity;
        ctx.strokeStyle =
          i % 2 === 0
            ? `rgba(${ar},${ag},${ab},${Math.min(1, alpha)})`
            : `rgba(255,244,224,${Math.min(0.85, alpha * 0.65)})`;
        ctx.lineWidth = i === 3 ? 2.1 : 1.05;
        ctx.stroke();
      }

      // 3. Concentrated directional light flare arcs around portal perimeter
      for (let f = 0; f < 3; f++) {
        const startA = time * (0.35 + f * 0.14) + f * 2.15;
        const span = 0.65 + (f % 2) * 0.45;
        const arcGrad = ctx.createLinearGradient(
          cx + Math.cos(startA) * radius,
          cy + Math.sin(startA) * radius,
          cx + Math.cos(startA + span) * radius,
          cy + Math.sin(startA + span) * radius
        );
        arcGrad.addColorStop(0, "transparent");
        arcGrad.addColorStop(0.5, `rgba(255, 250, 238, ${0.88 * curIntensity})`);
        arcGrad.addColorStop(1, "transparent");
        ctx.strokeStyle = arcGrad;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(cx, cy, radius + (f - 1) * 1.8, startA, startA + span);
        ctx.stroke();
      }

      // 4. Escaping sparks / rain / stars / shards
      const elapsedFrames = dt * 60;
      for (let i = 0; i < sparks.length; i++) {
        const p = sparks[i];
        if (!staticMode) {
          p.life += elapsedFrames;
          p.angle += p.driftA * elapsedFrames;
          p.radialOffset += p.driftR * elapsedFrames;
          if (p.life > p.maxLife) {
            sparks[i] = makeSpark(u.particleType);
            sparks[i].life = 0;
          }
        }
        const progress = p.life / p.maxLife;
        const fade = Math.sin(progress * Math.PI) * p.alpha * curIntensity;
        if (fade <= 0.02) continue;

        const r = radius + p.radialOffset + (u.particleType === "stars" ? (i % 7) * 8 : 0);
        const px = cx + Math.cos(p.angle) * r;
        const py = cy + Math.sin(p.angle) * r;

        ctx.fillStyle = `rgba(255, 245, 226, ${Math.min(1, fade)})`;
        if (u.particleType === "rain") {
          ctx.strokeStyle = `rgba(${ar},${ag},${ab},${Math.min(0.85, fade)})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - 2.5, py + 9);
          ctx.stroke();
        } else if (u.particleType === "shards") {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(p.angle);
          ctx.fillStyle = `rgba(${ar},${ag},${ab},${Math.min(0.9, fade)})`;
          ctx.fillRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(px, py, p.size, 0, Math.PI * 2);
          ctx.fill();
          if (p.size > 1.8) {
            ctx.fillStyle = `rgba(${ar},${ag},${ab},${Math.min(0.45, fade * 0.5)})`;
            ctx.beginPath();
            ctx.arc(px, py, p.size * 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    };

    const onscreen = () => visible && stateRef.current.inView && !document.hidden;
    const active = () => onscreen() && !reduced.matches;
    const tick = (now: number) => {
      raf = 0;
      if (!active()) return;
      const { primed, transitionBoost } = stateRef.current;
      const frameInterval = !coarse.matches && (primed || transitionBoost) ? 1000 / 60 : 1000 / 30;
      const elapsed = now - (last || now - frameInterval);
      if (elapsed >= frameInterval - 1) {
        lateFrames = elapsed > frameInterval * 2 ? lateFrames + 1 : Math.max(0, lateFrames - 1);
        if (lateFrames >= 3 && resolution > 0.6) {
          resolution = Math.max(0.6, resolution * 0.8);
          lateFrames = 0;
          fitBuffer();
        }
        const dt = Math.min(elapsed / 1000, 0.1);
        last = now - Math.max(0, elapsed - frameInterval) % frameInterval;
        time += dt;
        drawFrame(false, dt);
      }
      raf = requestAnimationFrame(tick);
    };
    const update = () => {
      if (active()) {
        if (!raf) raf = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(raf);
        raf = last = lateFrames = 0;
        if (onscreen()) drawFrame(true);
      }
    };
    const onResize = () => {
      resize();
      if (!raf && onscreen()) drawFrame(true);
    };
    const visibility = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    visibility?.observe(canvas);
    updateRef.current = update;
    resize();
    update();
    const observer = new ResizeObserver(onResize);
    observer.observe(canvas);
    document.addEventListener("visibilitychange", update);
    reduced.addEventListener("change", update);

    return () => {
      cancelAnimationFrame(raf);
      updateRef.current = null;
      observer.disconnect();
      visibility?.disconnect();
      document.removeEventListener("visibilitychange", update);
      reduced.removeEventListener("change", update);
    };
  }, []);

  useEffect(() => { updateRef.current?.(); }, [inView, universe]);

  return <canvas ref={canvasRef} className="mv-portal-canvas" aria-hidden="true" />;
}
