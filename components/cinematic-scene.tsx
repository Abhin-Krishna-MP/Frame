"use client";

import { useEffect, useRef } from "react";

type Layer = "landscape" | "filmstrip" | "director";

const imageVariants = {
  landscape: [["-small", 840], ["", 1672]],
  filmstrip: [["-small", 860], ["-medium", 1160], ["", 1500]],
  director: [["-small", 400], ["", 640]],
} as const;

function SceneImage({ layer, sizes, ambient }: { layer: Layer; sizes: string; ambient?: string }) {
  const base = "/images/hero/" + layer;
  const sources = imageVariants[layer].map(([suffix, width]) => `${base}${suffix}.webp ${width}w`).join(", ");
  return <picture className={ambient}>
    {layer === "landscape" && <source media="(max-width: 760px)" srcSet={base + "-small.webp"}/>}
    {/* Decorative art has its own pre-sized WebP variants. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img alt="" src={base + ".webp"} srcSet={sources}
      sizes={sizes} loading="eager" fetchPriority={layer === "landscape" ? "high" : "auto"} draggable={false}/>
  </picture>;
}

function Dust({ near = false }: { near?: boolean }) {
  return <div className={`cinematic-dust ${near ? "cinematic-dust-near" : "cinematic-dust-far"}`}><i/><i/><i/><i/><i/></div>;
}

export function CinematicScene() {
  const scene = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = scene.current;
    const parent = element?.parentElement;
    if (!element || !parent) return;
    const art = element;
    const hero = parent;

    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = matchMedia("(min-width: 761px) and (any-hover: hover) and (any-pointer: fine)");
    let onscreen = false;
    let active = false;
    let frame = 0;
    let last = 0;
    let x = 0;
    let y = 0;
    let targetX = 0;
    let targetY = 0;
    let pointer: { x: number; y: number } | undefined;

    const place = () => {
      art.style.setProperty("--pointer-x", x.toFixed(4));
      art.style.setProperty("--pointer-y", y.toFixed(4));
    };

    function ease(now: number) {
      frame = 0;

      if (pointer) {
        const bounds = hero.getBoundingClientRect();
        targetX = Math.max(-1, Math.min(1, (pointer.x - bounds.left) / bounds.width * 2 - 1));
        targetY = Math.max(-1, Math.min(1, (pointer.y - bounds.top) / bounds.height * 2 - 1));
        pointer = undefined;
      }

      const amount = -Math.expm1(-Math.min(now - (last || now - 16), 50) / 115);
      last = now;
      x += (targetX - x) * amount;
      y += (targetY - y) * amount;
      if (Math.abs(targetX - x) + Math.abs(targetY - y) < .002) {
        x = targetX;
        y = targetY;
        last = 0;
      } else {
        frame = requestAnimationFrame(ease);
      }
      place();
    }

    function onMove(event: PointerEvent) {
      if (!active || !finePointer.matches || event.pointerType !== "mouse") return;
      pointer = { x: event.clientX, y: event.clientY };
      if (!frame) frame = requestAnimationFrame(ease);
    }

    function onLeave() {
      pointer = undefined;
      targetX = targetY = 0;
      if (active && !frame && (x || y)) frame = requestAnimationFrame(ease);
    }

    function updateMotion() {
      active = onscreen && !document.hidden && !reduced.matches;
      art.toggleAttribute("data-running", active);
      if (active && finePointer.matches) return;
      cancelAnimationFrame(frame);
      frame = last = x = y = targetX = targetY = 0;
      pointer = undefined;
      place();
    }

    if (!reduced.matches && !document.hidden) {
      try {
        if (!sessionStorage.getItem("frame-hero-revealed")) {
          sessionStorage.setItem("frame-hero-revealed", "true");
          hero.setAttribute("data-hero-entrance", "");
        }
      } catch { /* The scene renders fully if session storage is unavailable. */ }
    }

    const observer = new IntersectionObserver(([entry]) => {
      onscreen = entry.intersectionRatio > 0;
      updateMotion();
    }, { threshold: .01 });
    observer.observe(hero);
    hero.addEventListener("pointermove", onMove, { passive: true });
    hero.addEventListener("pointerleave", onLeave, { passive: true });
    hero.addEventListener("pointercancel", onLeave, { passive: true });
    document.addEventListener("visibilitychange", updateMotion);
    reduced.addEventListener("change", updateMotion);
    finePointer.addEventListener("change", updateMotion);

    return () => {
      observer.disconnect();
      hero.removeEventListener("pointermove", onMove);
      hero.removeEventListener("pointerleave", onLeave);
      hero.removeEventListener("pointercancel", onLeave);
      document.removeEventListener("visibilitychange", updateMotion);
      reduced.removeEventListener("change", updateMotion);
      finePointer.removeEventListener("change", updateMotion);
      art.removeAttribute("data-running");
      cancelAnimationFrame(frame);
    };
  }, []);

  return <div className="cinematic-scene" ref={scene} aria-hidden="true">
    <div className="cinematic-landscape">
      <SceneImage layer="landscape" sizes="89vw"/>
    </div>
    <div className="cinematic-glow"/>
    <div className="cinematic-film">
      <div className="cinematic-film-parallax">
        <div className="cinematic-film-reveal">
          <SceneImage layer="filmstrip" sizes="(max-width: 760px) 96vw, (max-width: 1000px) 58vw, 53vw" ambient="cinematic-film-float"/>
        </div>
      </div>
    </div>
    <Dust/>
    <div className="cinematic-director">
      <SceneImage layer="director" sizes="(max-width: 760px) 42vw, (max-width: 1000px) 23vw, 17vw"/>
    </div>
    <Dust near/>
    <div className="cinematic-scrim"/>
  </div>;
}
