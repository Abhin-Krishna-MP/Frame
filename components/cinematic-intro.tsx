"use client";

import { useEffect, useRef, useState } from "react";

const SESSION_KEY = "frame-movie-cut-seen";
const DURATION = 3000;
// The production handoff prevents a flash of the homepage before hydration.
const OPENING_BOOT = process.env.NODE_ENV === "production" ? `
  (() => {
    const marker = document.currentScript;
    if (!marker || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    try { if (sessionStorage.getItem(${JSON.stringify(SESSION_KEY)})) return; }
    catch { return; }
    marker.dataset.pending = "";
    setTimeout(() => {
      if (marker.hasAttribute("data-pending")) {
        delete marker.dataset.pending;
        marker.dataset.missed = "";
      }
    }, 750);
  })();
` : "";

export function CinematicIntro() {
  const boot = useRef<HTMLScriptElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const dismiss = useRef<() => void>(() => {});
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    let stop: (() => void) | undefined;
    // Wait for one frame so development's effect replay never opens and closes the native dialog twice.
    const frame = requestAnimationFrame(() => { stop = startOpening(); });

    function startOpening() {
      const missed = boot.current?.hasAttribute("data-missed");
      boot.current?.removeAttribute("data-pending");
      if (missed) return;
      const overlay = dialog.current;
      const hero = overlay?.parentElement;
      if (!overlay || !hero || typeof overlay.showModal !== "function") return;
      const motion = matchMedia("(prefers-reduced-motion: reduce)");
      if (motion.matches || document.hidden || window.scrollY > 0 || document.activeElement !== document.body) return;
      try {
        if (sessionStorage.getItem(SESSION_KEY)) return;
      } catch { return; }

      const images = Array.from(hero.querySelectorAll<HTMLImageElement>(".cinematic-scene img"));
      if (images.length !== 3 || images.some(image => image.complete && !image.naturalWidth)) return;

      let active = true;
      let assetsReady = false;
      const updateInset = () => {
        const { top, right, bottom, left } = hero.getBoundingClientRect();
        // Match the normal absolute scene, which stops inside the hero's border.
        const insetBottom = window.innerHeight - bottom + parseFloat(getComputedStyle(hero).borderBottomWidth);
        hero.style.setProperty("--opening-inset", `${top}px ${window.innerWidth - right}px ${insetBottom}px ${left}px`);
      };
      updateInset();
      const heroSize = new ResizeObserver(updateInset);
      heroSize.observe(hero);

      overlay.showModal();
      document.body.setAttribute("data-frame-opening", "");
      const end = window.setTimeout(() => finish(), DURATION);
      const assetDeadline = window.setTimeout(() => { if (!assetsReady) finish(); }, 1060);

      function cleanup() {
        active = false;
        heroSize.disconnect();
        clearTimeout(end);
        clearTimeout(assetDeadline);
        document.body.removeAttribute("data-frame-opening");
        hero?.style.removeProperty("--opening-inset");
        overlay?.close();
        motion.removeEventListener("change", preferencesChanged);
        document.removeEventListener("visibilitychange", preferencesChanged);
        window.removeEventListener("resize", finishOnResize);
        overlay?.removeEventListener("wheel", preventScroll);
        dismiss.current = () => {};
      }

      function finish(returnFocus = false) {
        if (!active) return;
        try { sessionStorage.setItem(SESSION_KEY, "true"); } catch { /* The current opening still closes. */ }
        cleanup();
        setFinished(true);
        if (returnFocus) document.getElementById("hero-title")?.focus({ preventScroll: true });
      }

      function preferencesChanged() {
        if (motion.matches || document.hidden) finish();
      }

      // A changed viewport would invalidate the measured final frame.
      const finishOnResize = () => finish();
      const preventScroll = (event: WheelEvent) => event.preventDefault();
      dismiss.current = () => finish(true);
      motion.addEventListener("change", preferencesChanged);
      document.addEventListener("visibilitychange", preferencesChanged);
      window.addEventListener("resize", finishOnResize);
      overlay.addEventListener("wheel", preventScroll, { passive: false });

      Promise.all(images.map(image => image.decode())).then(
        () => { assetsReady = true; },
        () => finish(),
      );
      return cleanup;
    }

    return () => {
      cancelAnimationFrame(frame);
      stop?.();
    };
  }, []);

  if (finished) return null;

  return <>
    {OPENING_BOOT && <script className="opening-boot" ref={boot} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: OPENING_BOOT }}/>}
    <dialog className="movie-opening" aria-label="FRAME cinematic opening" ref={dialog}
      onCancel={event => { event.preventDefault(); dismiss.current(); }}>
      <div className="opening-curtain" aria-hidden="true">
        <div className="opening-projector"/>
        <div className="opening-grain"/>
        <div className="opening-board-shot">
          <div className="opening-board">
            <div className="opening-board-hinge"/>
            <div className="opening-board-rail"/>
            <div className="opening-board-slate">
              <strong>FRAME<span>.</span></strong>
              <div><span>SCENE <b>01</b></span><span>TAKE <b>01</b></span></div>
            </div>
          </div>
        </div>
      </div>
      <div className="opening-cut" aria-hidden="true"><div className="opening-gate"/></div>
      <button className="opening-skip" type="button" onClick={() => dismiss.current()}>Skip intro <kbd>Esc</kbd></button>
    </dialog>
  </>;
}
