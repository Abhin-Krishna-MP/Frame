"use client";

import { useEffect, useRef } from "react";
import type { createFilmRibbon } from "./film-ribbon-renderer";

type Ribbon = Awaited<ReturnType<typeof createFilmRibbon>>;

export function FilmRibbon() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = ref.current;
    const parent = element?.closest<HTMLElement>(".cinematic-scene");
    const filmBox = parent?.querySelector<HTMLElement>(".cinematic-film");
    const chairImage = parent?.querySelector<HTMLImageElement>(".cinematic-director img");
    if (!element || !parent || !filmBox || !chairImage) return;
    const canvas = element;
    const scene = parent;
    const portrait = chairImage;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let ribbon: Ribbon | undefined;
    let loading = false;
    let stopped = false;
    let contextLost = false;
    let frame = 0;
    let previous = 0;
    let paintedAt = 0;
    let elapsed = 0;

    const available = () => scene.hasAttribute("data-running") && !motion.matches &&
      !document.hidden && !document.body.hasAttribute("data-frame-opening");

    function draw(now: number) {
      frame = 0;
      if (!ribbon || !available() || contextLost) {
        previous = 0;
        return;
      }
      if (previous) elapsed += Math.min((now - previous) / 1000, .064);
      previous = now;
      // Cap the idle GPU loop while preserving elapsed-time-based motion on faster displays.
      if (now - paintedAt >= 25) {
        ribbon.render(
          Number(scene.style.getPropertyValue("--pointer-x")),
          Number(scene.style.getPropertyValue("--pointer-y")),
          elapsed,
        );
        paintedAt = now;
      }
      frame = requestAnimationFrame(draw);
    }

    const resize = () => {
      if (!ribbon || !canvas.clientWidth || !canvas.clientHeight) return;
      ribbon.resize(canvas.getBoundingClientRect(), filmBox.getBoundingClientRect(), portrait.getBoundingClientRect());
    };

    async function initialise() {
      loading = true;
      try {
        // The illustrated ribbon remains in place until the first WebGL frame is ready.
        const { createFilmRibbon } = await import("./film-ribbon-renderer");
        if (stopped) return;
        const created = await createFilmRibbon(canvas, portrait);
        if (stopped || contextLost) { created.dispose(); return; }
        ribbon = created;
        resize();
        ribbon.render(0, 0, elapsed);
        canvas.setAttribute("data-ready", "");
        update();
      } catch {
        ribbon?.dispose();
        ribbon = undefined;
        // The preloaded picture provides the same composition when WebGL is unavailable.
      }
    }

    function update() {
      if (!available() || contextLost) {
        cancelAnimationFrame(frame);
        frame = previous = 0;
        return;
      }
      if (!loading) void initialise();
      if (ribbon && !frame) frame = requestAnimationFrame(draw);
    }

    const lost = () => {
      contextLost = true;
      canvas.removeAttribute("data-ready");
      update();
    };
    const visibility = new MutationObserver(update);
    visibility.observe(scene, { attributes: true, attributeFilter: ["data-running"] });
    visibility.observe(document.body, { attributes: true, attributeFilter: ["data-frame-opening"] });
    const size = new ResizeObserver(resize);
    size.observe(canvas);
    size.observe(filmBox);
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
      canvas.removeAttribute("data-ready");
      cancelAnimationFrame(frame);
      ribbon?.dispose();
    };
  }, []);

  return <canvas className="cinematic-ribbon" ref={ref}/>;
}
