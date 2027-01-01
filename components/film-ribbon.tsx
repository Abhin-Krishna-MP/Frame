"use client";

import { useEffect, useRef } from "react";
import type { createFilmRibbon } from "./film-ribbon-renderer";

type Ribbon = Awaited<ReturnType<typeof createFilmRibbon>>;
// A refresh creates a new document. Client-side navigation keeps the current one.
let entrancePlayed = false;

export function FilmRibbon() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = ref.current;
    const parent = element?.closest<HTMLElement>(".cinematic-scene");
    const image = parent?.querySelector<HTMLImageElement>(".cinematic-director img");
    if (!element || !parent || !image) return;
    const canvas = element;
    const scene = parent;
    const portrait = image;

    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const mobile = matchMedia("(max-width: 760px)");
    const tablet = matchMedia("(max-width: 1149px)");
    const coarse = matchMedia("(pointer: coarse)");
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData || (coarse.matches && navigator.hardwareConcurrency <= 4)) return;

    let ribbon: Ribbon | undefined;
    let loading = false;
    let stopped = false;
    let contextLost = false;
    let frame = 0;
    let previous = 0;
    let paintedAt = 0;
    let elapsed = 0;
    let entrance = false;
    let duration = 0;
    let awaiting = 0;

    const available = () => scene.hasAttribute("data-running") && !motion.matches && !document.hidden;
    const clearWaiting = () => {
      window.clearTimeout(awaiting);
      scene.removeAttribute("data-awaiting-ribbon");
    };

    function showFallback() {
      clearWaiting();
      canvas.removeAttribute("data-ready");
      canvas.removeAttribute("data-settled");
      cancelAnimationFrame(frame);
      frame = previous = 0;
      ribbon?.dispose();
      ribbon = undefined;
    }

    function draw(now: number) {
      frame = 0;
      if (!ribbon || !available() || contextLost) {
        previous = 0;
        return;
      }
      const frameTime = previous ? now - previous : 0;
      elapsed += Math.min(frameTime / 1000, .25);
      previous = now;

      const interval = coarse.matches ? 1000 / 30 : 1000 / 60;
      ribbon.pace(frameTime, interval);
      if (now - paintedAt >= interval - 1) {
        try {
          const painted = ribbon.render(Number(scene.style.getPropertyValue("--pointer-x")),
            Number(scene.style.getPropertyValue("--pointer-y")), elapsed, entrance);
          if (painted) {
            paintedAt = now;
            if (entrance && elapsed >= duration) {
              entrance = false;
              canvas.setAttribute("data-settled", "");
            }
          }
        } catch {
          showFallback();
          return;
        }
      }
      frame = requestAnimationFrame(draw);
    }

    function resize() {
      if (!ribbon || !canvas.clientWidth || !canvas.clientHeight) return;
      ribbon.resize(canvas.getBoundingClientRect(), portrait.getBoundingClientRect(), mobile.matches, tablet.matches);
    }

    async function initialise() {
      loading = true;
      entrance = !entrancePlayed;
      if (entrance) {
        scene.setAttribute("data-awaiting-ribbon", "");
        awaiting = window.setTimeout(clearWaiting, 1600);
      }
      try {
        const { createFilmRibbon, ribbonEntranceDuration } = await import("./film-ribbon-renderer");
        if (stopped || contextLost) return;
        const created = await createFilmRibbon(canvas, portrait);
        if (stopped || contextLost) {
          created.dispose();
          return;
        }
        ribbon = created;
        duration = ribbonEntranceDuration;
        if (!available()) entrance = false;
        if (entrance && !scene.hasAttribute("data-awaiting-ribbon")) elapsed = .9;
        resize();
        ribbon.render(0, 0, elapsed, entrance);
        clearWaiting();
        canvas.setAttribute("data-ready", "");
        if (entrance) entrancePlayed = true;
        else canvas.setAttribute("data-settled", "");
        update();
      } catch {
        showFallback();
      }
    }

    function update() {
      if (!available() || contextLost) {
        cancelAnimationFrame(frame);
        frame = previous = 0;
        if (motion.matches) {
          clearWaiting();
          entrance = false;
          if (ribbon) {
            canvas.removeAttribute("data-ready");
            canvas.setAttribute("data-settled", "");
          }
        }
        return;
      }
      if (!loading) void initialise();
      if (ribbon && !frame) {
        canvas.setAttribute("data-ready", "");
        frame = requestAnimationFrame(draw);
      }
    }

    const lost = () => {
      contextLost = true;
      showFallback();
    };
    const visibility = new MutationObserver(update);
    visibility.observe(scene, { attributes: true, attributeFilter: ["data-running"] });
    const size = new ResizeObserver(resize);
    size.observe(canvas);
    size.observe(portrait);
    const updatePortrait = () => { ribbon?.refreshPortrait(); resize(); };
    portrait.addEventListener("load", updatePortrait);
    motion.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    canvas.addEventListener("webglcontextlost", lost);
    update();
    return () => {
      stopped = true;
      visibility.disconnect();
      size.disconnect();
      portrait.removeEventListener("load", updatePortrait);
      motion.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
      canvas.removeEventListener("webglcontextlost", lost);
      showFallback();
    };
  }, []);

  return <canvas className="cinematic-ribbon" ref={ref}/>;
}
