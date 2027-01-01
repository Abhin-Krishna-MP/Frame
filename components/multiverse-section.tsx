"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronLeft, Compass } from "lucide-react";
import type { Challenge } from "@/lib/model";
import { artwork } from "@/lib/display";
import { resolveUniverse, type UniverseConfig } from "@/lib/universes";
import { ChallengeTitle, resolveChallengeTheme } from "./challenge-title";
import {
  AnimatedIcon,
  MagneticButton,
  SharedHeroTarget,
  isFinePointer,
  isReducedMotion,
  useSharedTransition
} from "./motion";
import { MainPortalCanvas } from "./portal-canvas";

const ACTIVE_STORAGE_KEY = "frame-active-universe";
const FILMSTRIP_SRC = "/images/multiverse/portal-filmstrip.webp";

type TransitionPhase = "idle" | "crossfade";

interface TravelPulseState {
  id: number;
  fromPct: number;
  toPct: number;
  accentRgb: string;
}

/**
 * Returns normalized horizontal center percentage matching `portal-filmstrip.webp`
 * where 6 evenly spaced portals sit within 4.8%..95.2% padding (centers ~12.3%..87.7%).
 */
function selectorCenterPercent(index: number, count: number): number {
  if (count <= 1) return 50;
  const pad = 4.8;
  const span = 100 - pad * 2;
  return pad + ((index + 0.5) / count) * span;
}

/**
 * Continuous physical curved 35mm filmstrip (`portal-filmstrip.webp`) with localized
 * SVG/CSS masked light reflections catching energy from selected and hovered portals.
 */
function ContinuousFilmstrip({
  activeIndex,
  hoveredIndex,
  count,
  activeAccentRgb,
  hoveredAccentRgb,
  travelPulse
}: {
  activeIndex: number;
  hoveredIndex: number | null;
  count: number;
  activeAccentRgb: string;
  hoveredAccentRgb: string | null;
  travelPulse: TravelPulseState | null;
}) {
  const activePct = selectorCenterPercent(activeIndex, count);
  const hoverPct = hoveredIndex !== null ? selectorCenterPercent(hoveredIndex, count) : activePct;
  const isHoverOther = hoveredIndex !== null && hoveredIndex !== activeIndex;

  return (
    <div className="mv-filmstrip-backdrop" aria-hidden="true">
      {/* Persistent authoritative curved golden 35mm physical strip */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={FILMSTRIP_SRC} alt="" className="mv-filmstrip-base" loading="eager" />

      {/* Localized masked light reflection catching portal glow along the actual ribbon */}
      <div className="mv-filmstrip-glow-mask">
        <span
          className="mv-filmstrip-spot mv-filmstrip-spot--selected"
          style={
            {
              "--spot-x": `${activePct.toFixed(2)}%`,
              "--spot-rgb": activeAccentRgb
            } as CSSProperties
          }
        />
        <span
          className="mv-filmstrip-spot mv-filmstrip-spot--hover"
          data-active={isHoverOther ? "true" : undefined}
          style={
            {
              "--spot-x": `${hoverPct.toFixed(2)}%`,
              "--spot-rgb": hoveredAccentRgb ?? activeAccentRgb
            } as CSSProperties
          }
        />
        {travelPulse && (
          <span
            key={travelPulse.id}
            className="mv-filmstrip-travel-pulse"
            style={
              {
                "--from-x": `${travelPulse.fromPct.toFixed(2)}%`,
                "--to-x": `${travelPulse.toPct.toFixed(2)}%`,
                "--pulse-rgb": travelPulse.accentRgb
              } as CSSProperties
            }
          />
        )}
      </div>
    </div>
  );
}

/**
 * Individual layered portal selector button:
 * 1) RestingArtwork (always visible)
 * 2) EnergyBoundary (registered glowing boundary sprite fading in/out smoothly)
 * 3) OuterGlow (colored environmental light)
 * 4) InnerReflection (cursor-reactive rim sheen & internal light sweep)
 * 5) AmbientParticles (restrained micro-sparks on activation)
 * 6) Title & Scene Number (stable HTML accessibility)
 * 7) SelectionIndicator (diamond ornament & active accent bar)
 */
function PortalSelector({
  challenge,
  index,
  isSelected,
  pulseKey,
  buttonRef,
  onSelect,
  onHoverChange,
  onPrefetch,
  onKeyDown
}: {
  challenge: Challenge;
  index: number;
  isSelected: boolean;
  pulseKey: number;
  buttonRef: (el: HTMLButtonElement | null) => void;
  onSelect: () => void;
  onHoverChange: (hovering: boolean) => void;
  onPrefetch: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const localRef = useRef<HTMLButtonElement | null>(null);
  const rafRef = useRef<number>(0);
  const pointerState = useRef({ nx: 0, ny: 0, mx: 50, my: 50 });

  const universe = resolveUniverse(challenge);
  const theme = resolveChallengeTheme(challenge);
  const sceneNum = String(index + 1).padStart(2, "0");

  const setRefs = useCallback(
    (node: HTMLButtonElement | null) => {
      localRef.current = node;
      buttonRef(node);
    },
    [buttonRef]
  );

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  const applyPointerCss = useCallback(() => {
    rafRef.current = 0;
    const el = localRef.current;
    if (!el) return;
    const { nx, ny, mx, my } = pointerState.current;
    el.style.setProperty("--p-nx", nx.toFixed(3));
    el.style.setProperty("--p-ny", ny.toFixed(3));
    el.style.setProperty("--p-mx", `${mx.toFixed(1)}%`);
    el.style.setProperty("--p-my", `${my.toFixed(1)}%`);
  }, []);

  const handlePointerEnter = () => {
    onPrefetch();
    onHoverChange(true);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (isReducedMotion() || !isFinePointer()) return;
    const orb = e.currentTarget.querySelector<HTMLElement>(".mv-portal-orb");
    if (!orb) return;
    const rect = orb.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    pointerState.current = {
      nx: px * 2 - 1,
      ny: py * 2 - 1,
      mx: px * 100,
      my: py * 100
    };
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(applyPointerCss);
    }
  };

  const handlePointerLeave = () => {
    onHoverChange(false);
    pointerState.current = { nx: 0, ny: 0, mx: 50, my: 50 };
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(applyPointerCss);
    }
  };

  return (
    <button
      ref={setRefs}
      type="button"
      role="option"
      aria-label={challenge.name}
      aria-selected={isSelected}
      aria-pressed={isSelected}
      data-selected={isSelected ? "true" : undefined}
      data-theme={theme.id}
      data-shape={universe.portalShape}
      className="mv-portal-btn"
      style={
        {
          "--mini-rgb": universe.accentRgb,
          "--mini-hex": universe.accentColor,
          "--mini-sec": universe.secondaryAccent
        } as CSSProperties
      }
      onClick={onSelect}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onFocus={() => onHoverChange(true)}
      onBlur={() => onHoverChange(false)}
      onKeyDown={onKeyDown}
    >
      <span className="mv-portal-orb-stage">
        {/* Layer 3: Outer illumination */}
        <span className="mv-portal-outer-glow" aria-hidden="true" />

        {/* Clickable Circular Portal Aperture */}
        <span className="mv-portal-orb" aria-hidden="true">
          {/* Layer 1: Persistent Authoritative Resting Artwork & Brass Bezel */}
          <span className="mv-portal-resting">
            {universe.selectorRestingSrc ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={universe.selectorRestingSrc} alt="" loading="eager" />
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={universe.portalArtSrc}
                alt=""
                className="mv-portal-art-fallback"
                loading="eager"
              />
            )}
          </span>

          {/* Layer 4: Internal Cursor-Reactive Reflections & Light Sweep */}
          <span className="mv-portal-inner-reflect">
            <span className="mv-portal-cursor-sheen" />
            <span className="mv-portal-inner-sweep" />
          </span>

          {/* Stage 1 Rapid Initial Edge Highlight (0-100ms) */}
          <span className="mv-portal-stage1-edge" />

          {/* Layer 2: Registered Energy Boundary Extracted from Glowing Reference */}
          <span className="mv-portal-glow-layer">
            {universe.selectorGlowSrc ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={universe.selectorGlowSrc} alt="" loading="eager" />
            ) : (
              <span className="mv-portal-fallback-ring" />
            )}
            <span className="mv-portal-cursor-arc" />
          </span>

          {/* Controlled Click Activation Wave */}
          {pulseKey > 0 && <span key={pulseKey} className="mv-portal-click-ring" />}

          {/* Layer 5: Restrained Ambient Particles (activated gently on hover/selection) */}
          <span className="mv-portal-particles">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        </span>
      </span>

      {/* Layer 6: Stable Accessible Scene Index & Title */}
      <span className="mv-portal-meta">
        <span className="mv-portal-index">
          <i aria-hidden="true" />
          {sceneNum}
          <i aria-hidden="true" />
        </span>
        <span className="mv-portal-title">{challenge.shortName ?? challenge.name}</span>
      </span>

      {/* Layer 7: Ornamental Selection Indicator */}
      <span className="mv-portal-indicator" aria-hidden="true">
        <span className="mv-portal-orn-rule">
          <i className="mv-orn-wing" />
          <i className="mv-orn-diamond" />
          <i className="mv-orn-wing" />
        </span>
        <span className="mv-portal-jewel-glow" />
      </span>
    </button>
  );
}

/**
 * Interactive Multiverse Portal & Director's Cut Challenge Experience for the homepage.
 */
export function MultiverseChallengeSection({ challenges }: { challenges: Challenge[] }) {
  const router = useRouter();
  const shared = useSharedTransition();
  const sectionRef = useRef<HTMLElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const timersRef = useRef<number[]>([]);

  const [activeSlug, setActiveSlug] = useState<string>(() => challenges[0]?.slug ?? "");
  const [outgoingUniverse, setOutgoingUniverse] = useState<UniverseConfig | null>(null);
  const [transitionPhase, setTransitionPhase] = useState<TransitionPhase>("idle");
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
  const [travelPulse, setTravelPulse] = useState<TravelPulseState | null>(null);
  const [pulseCounts, setPulseCounts] = useState<Record<string, number>>({});
  const [inView, setInView] = useState(true);
  const [portalHovered, setPortalHovered] = useState(false);

  // Restore active universe in sessionStorage, fallback cleanly if deleted/hidden
  useEffect(() => {
    if (!challenges.length) return;
    try {
      const saved = window.sessionStorage.getItem(ACTIVE_STORAGE_KEY);
      if (saved && challenges.some(c => c.slug === saved)) {
        setActiveSlug(saved);
      } else if (!challenges.some(c => c.slug === activeSlug)) {
        setActiveSlug(challenges[0].slug);
      }
    } catch {
      // sessionStorage may be unavailable
    }
  }, [challenges, activeSlug]);

  const activeIndex = useMemo(() => {
    const idx = challenges.findIndex(c => c.slug === activeSlug);
    return idx >= 0 ? idx : 0;
  }, [challenges, activeSlug]);

  const hoveredIndex = useMemo(() => {
    if (!hoveredSlug) return null;
    const idx = challenges.findIndex(c => c.slug === hoveredSlug);
    return idx >= 0 ? idx : null;
  }, [challenges, hoveredSlug]);

  const active = challenges[activeIndex];
  const hoveredChallenge = hoveredIndex !== null ? challenges[hoveredIndex] : null;
  const hoveredUniverse = hoveredChallenge ? resolveUniverse(hoveredChallenge) : null;

  const clearTransitionTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => () => clearTransitionTimers(), [clearTransitionTimers]);

  // Preload ALL resting + glowing menu sprites & continuous filmstrip upfront to guarantee zero hover flicker
  useEffect(() => {
    const preload = (src: string | null) => {
      if (!src) return;
      const img = new window.Image();
      img.src = src;
    };
    preload(FILMSTRIP_SRC);
    for (const item of challenges) {
      const cfg = resolveUniverse(item);
      preload(cfg.selectorRestingSrc);
      preload(cfg.selectorGlowSrc);
      preload(cfg.portalArtSrc);
    }
  }, [challenges]);

  // Preload neighboring full-stage environment & props around active universe
  useEffect(() => {
    if (challenges.length < 2) return;
    const neighbors = [
      challenges[(activeIndex + 1) % challenges.length],
      challenges[(activeIndex - 1 + challenges.length) % challenges.length]
    ];
    for (const item of neighbors) {
      const cfg = resolveUniverse(item);
      for (const src of [cfg.environmentSrc, cfg.portalArtSrc, ...cfg.props.map(p => p.src)]) {
        const img = new window.Image();
        img.src = src;
      }
    }
  }, [challenges, activeIndex]);

  const selectUniverse = useCallback(
    (nextSlug: string, nextIdx?: number) => {
      if (!nextSlug || nextSlug === active?.slug) return;
      clearTransitionTimers();

      try {
        window.sessionStorage.setItem(ACTIVE_STORAGE_KEY, nextSlug);
      } catch {
        // ignore storage errors
      }

      const resolvedNextIdx =
        nextIdx ?? Math.max(0, challenges.findIndex(c => c.slug === nextSlug));
      const nextChallenge = challenges[resolvedNextIdx];
      const nextCfg = nextChallenge ? resolveUniverse(nextChallenge) : null;

      if (isReducedMotion()) {
        setOutgoingUniverse(null);
        setTravelPulse(null);
        setActiveSlug(nextSlug);
        setTransitionPhase("idle");
        return;
      }

      if (active) {
        setOutgoingUniverse(resolveUniverse(active));
      }
      if (nextCfg) {
        setTravelPulse({
          id: Date.now(),
          fromPct: selectorCenterPercent(activeIndex, challenges.length),
          toPct: selectorCenterPercent(resolvedNextIdx, challenges.length),
          accentRgb: nextCfg.accentRgb
        });
      }
      setPulseCounts(prev => ({
        ...prev,
        [nextSlug]: (prev[nextSlug] || 0) + 1
      }));
      setActiveSlug(nextSlug);
      setTransitionPhase("crossfade");

      const settleTimer = window.setTimeout(() => {
        setOutgoingUniverse(null);
        setTransitionPhase("idle");
      }, 540);
      const pulseTimer = window.setTimeout(() => {
        setTravelPulse(null);
      }, 640);
      timersRef.current = [settleTimer, pulseTimer];
    },
    [active, activeIndex, challenges, clearTransitionTimers]
  );

  // Pause main portal canvas and offscreen effects outside viewport
  useEffect(() => {
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      entries => {
        setInView(entries.some(entry => entry.isIntersecting));
      },
      { rootMargin: "120px 0px 120px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Subtle GPU-composited 2.5D pointer parallax driving --mv-px / --mv-py on stage
  useEffect(() => {
    const section = sectionRef.current;
    if (!section || isReducedMotion() || !isFinePointer()) return;

    let raf = 0;
    let curX = 0;
    let curY = 0;
    let targetX = 0;
    let targetY = 0;

    const tick = () => {
      curX += (targetX - curX) * 0.14;
      curY += (targetY - curY) * 0.14;
      section.style.setProperty("--mv-px", curX.toFixed(4));
      section.style.setProperty("--mv-py", curY.toFixed(4));
      if (Math.abs(targetX - curX) > 0.002 || Math.abs(targetY - curY) > 0.002) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
      }
    };

    const scheduleTick = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const onMove = (e: PointerEvent) => {
      const rect = section.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetX = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
      targetY = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
      scheduleTick();
    };

    const onLeave = () => {
      targetX = 0;
      targetY = 0;
      scheduleTick();
    };

    section.addEventListener("pointermove", onMove, { passive: true });
    section.addEventListener("pointerleave", onLeave, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      section.removeEventListener("pointermove", onMove);
      section.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  if (!challenges.length || !active) {
    return (
      <section id="choose-universe" className="mv-section mv-section--empty" aria-labelledby="choose-title">
        <div className="mv-empty-inner">
          <div className="mv-eyebrow-row">
            <span className="eyebrow">The Challenges</span>
            <span className="mv-eyebrow-rule" aria-hidden="true" />
          </div>
          <h2 id="choose-title" className="mv-heading">
            Choose Your <em className="mv-heading-accent">Character Pair</em>
          </h2>
          <p className="state-message">The challenges will be revealed here when the competition opens.</p>
        </div>
      </section>
    );
  }

  const universe: UniverseConfig = resolveUniverse(active);
  const activeTheme = resolveChallengeTheme(active);
  const sceneNum = String(activeIndex + 1).padStart(2, "0");

  const handleEnterUniverse = (event: MouseEvent<HTMLElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button === 1) {
      return;
    }
    event.preventDefault();
    const href = `/challenges/${active.slug}`;
    try {
      window.sessionStorage.setItem(ACTIVE_STORAGE_KEY, active.slug);
    } catch {
      // ignore storage errors
    }
    const navigate = () => router.push(href);
    if (shared) shared.triggerPortalEntry(universe.accentRgb, navigate);
    else navigate();
  };

  const handleOptionKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let targetIdx = -1;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      targetIdx = (idx + 1) % challenges.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      targetIdx = (idx - 1 + challenges.length) % challenges.length;
    } else if (event.key === "Home") {
      targetIdx = 0;
    } else if (event.key === "End") {
      targetIdx = challenges.length - 1;
    }
    if (targetIdx >= 0) {
      event.preventDefault();
      const target = challenges[targetIdx];
      selectUniverse(target.slug, targetIdx);
      optionRefs.current[targetIdx]?.focus();
    }
  };

  const sectionVars = {
    "--mv-accent": universe.accentColor,
    "--mv-accent-rgb": universe.accentRgb,
    "--mv-secondary": universe.secondaryAccent,
    "--mv-secondary-rgb": universe.secondaryRgb,
    "--mv-ambient": universe.ambientColor,
    "--mv-glow": universe.glowColor
  } as CSSProperties;

  return (
    <section
      ref={sectionRef}
      id="choose-universe"
      className="mv-section"
      aria-labelledby="choose-title"
      data-theme={universe.themeKey}
      data-character-pair={active.palette ? "true" : undefined}
      data-profile={universe.animationProfile}
      data-phase={transitionPhase}
      style={sectionVars}
    >
      {/* Background Universe Environment Scene */}
      <div className="mv-env-layer" aria-hidden="true">
        {outgoingUniverse && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            key={`out-${outgoingUniverse.id}-${outgoingUniverse.environmentSrc}`}
            src={outgoingUniverse.environmentSrc}
            alt=""
            className="mv-env-img mv-env-img--outgoing"
          />
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={`in-${universe.id}-${universe.environmentSrc}`}
          src={universe.environmentSrc}
          alt=""
          className="mv-env-img mv-env-img--incoming"
        />
        <div className="mv-env-scrim" />
        <div className="mv-ambient-aura" />
      </div>

      {/* Main Compositional Stage: Left Story + Centre-Right Portal */}
      <div className="mv-stage-grid">
        {/* Region 1: Left Info Column */}
        <div className="mv-info">
          <div className="mv-eyebrow-row">
            <span className="eyebrow">The Challenges</span>
            <span className="mv-eyebrow-rule" aria-hidden="true" />
          </div>

          <h2 id="choose-title" className="mv-heading">
            Choose Your <em className="mv-heading-accent">Character Pair</em>
          </h2>

          <p className="mv-intro">
            Pick a pairing and build a website inspired by its personality.
          </p>

          <div
            className="mv-active-story"
            key={active.slug}
            data-phase={transitionPhase}
            aria-live="polite"
          >
            <p className="mv-scene-tag">
              SCENE {sceneNum} <span className="mv-scene-sep" aria-hidden="true">/</span>{" "}
              <span className="mv-scene-genre">{universe.genreLabel}</span>
            </p>

            <div className="mv-hero-title" data-theme={activeTheme.id}>
              <ChallengeTitle challenge={active} theme={activeTheme} />
            </div>

            <p className="mv-summary">{active.summary}</p>

            <div className="mv-cta-wrap">
              <MagneticButton
                variant="gold"
                href={`/challenges/${active.slug}`}
                className="mv-enter-btn"
                onClick={handleEnterUniverse}
                onPointerEnter={() => router.prefetch(`/challenges/${active.slug}`)}
              >
                View Challenge{" "}
                <AnimatedIcon motion="right">
                  <ArrowRight size={17} />
                </AnimatedIcon>
              </MagneticButton>
            </div>
          </div>
        </div>

        {/* Region 2: Centre-Right Dimensional Portal & Floating Props */}
        <div className="mv-portal-stage">
          <Link
            href={`/challenges/${active.slug}`}
            aria-label={`Open ${active.name} portal`}
            className="mv-portal-rig"
            onPointerEnter={() => {
              setPortalHovered(true);
              router.prefetch(`/challenges/${active.slug}`);
            }}
            onPointerLeave={() => setPortalHovered(false)}
            onClick={handleEnterUniverse}
          >
            <div className="mv-portal-bloom" aria-hidden="true" />
            {transitionPhase === "crossfade" && (
              <span className="mv-portal-wave" key={`wave-${active.slug}`} aria-hidden="true"/>
            )}

            <div className="mv-portal-interior">
              {outgoingUniverse && (
                <div className="mv-portal-crossfade-out" aria-hidden="true">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={outgoingUniverse.environmentSrc}
                    alt=""
                    className="mv-portal-env-underlay"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={outgoingUniverse.portalArtSrc}
                    alt=""
                    className="mv-portal-art mv-portal-art--outgoing"
                  />
                </div>
              )}

              <div className="mv-portal-interior-env" aria-hidden="true">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={universe.environmentSrc} alt="" />
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={universe.id}
                src={universe.portalArtSrc}
                alt={active.name}
                className="mv-portal-art mv-portal-art--incoming"
              />
              <div
                className={`mv-interior-fx mv-interior-fx--${universe.animationProfile}`}
                aria-hidden="true"
              />
              <div className="mv-portal-vignette" aria-hidden="true" />
              {transitionPhase === "crossfade" && <span className="mv-portal-light-pass" key={`light-${active.slug}`} aria-hidden="true"/>}
            </div>

            <MainPortalCanvas
              universe={universe}
              inView={inView}
              primed={portalHovered}
              transitionBoost={transitionPhase !== "idle"}
            />

            <div className="mv-portal-rim" aria-hidden="true" />
          </Link>

          {outgoingUniverse && (
            <div
              className="mv-props-layer mv-props-layer--outgoing"
              key={`props-out-${outgoingUniverse.id}`}
              aria-hidden="true"
            >
              {outgoingUniverse.props.map((prop, index) => (
                <div
                  key={`${outgoingUniverse.id}-${prop.className}-${index}`}
                  className={prop.className}
                  style={{ "--prop-depth": prop.depth } as CSSProperties}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={prop.src} alt="" loading="eager" />
                </div>
              ))}
            </div>
          )}

          <div className="mv-props-layer mv-props-layer--incoming" key={active.slug} aria-hidden="true">
            {universe.props.map((prop, index) => (
              <div
                key={`${active.slug}-${prop.className}-${index}`}
                className={prop.className}
                style={{ "--prop-depth": prop.depth } as CSSProperties}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={prop.src} alt="" loading="eager" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Region 3: MultiverseSelector — Continuous Curved Filmstrip & Layered Portal Gateways */}
      <div className="mv-selector-dock" data-in-view={inView ? "true" : "false"}>
        <div
          className="mv-selector-track"
          style={{ "--portal-count": challenges.length } as CSSProperties}
        >
          <ContinuousFilmstrip
            activeIndex={activeIndex}
            hoveredIndex={hoveredIndex}
            count={challenges.length}
            activeAccentRgb={universe.accentRgb}
            hoveredAccentRgb={hoveredUniverse?.accentRgb ?? null}
            travelPulse={travelPulse}
          />

          <div
            className="mv-selector-row"
            role="listbox"
            aria-label="Choose a character pair"
          >
            {challenges.map((challenge, index) => (
              <PortalSelector
                key={challenge.slug}
                challenge={challenge}
                index={index}
                isSelected={challenge.slug === active.slug}
                pulseKey={pulseCounts[challenge.slug] ?? 0}
                buttonRef={el => {
                  optionRefs.current[index] = el;
                }}
                onSelect={() => selectUniverse(challenge.slug, index)}
                onHoverChange={hovering => {
                  setHoveredSlug(prev =>
                    hovering ? challenge.slug : prev === challenge.slug ? null : prev
                  );
                }}
                onPrefetch={() => router.prefetch(`/challenges/${challenge.slug}`)}
                onKeyDown={e => handleOptionKeyDown(e, index)}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Universe-themed detail hero banner rendered on `/challenges/[slug]`.
 */
export function UniverseDetailBanner({
  challenge,
  sceneNumber = 1
}: {
  challenge: Challenge;
  sceneNumber?: number;
}) {
  const universe = resolveUniverse(challenge);
  const theme = resolveChallengeTheme(challenge);
  const sceneCode = String(sceneNumber).padStart(2, "0");

  return (
    <div className="mv-detail-shell">
      <div className="mv-detail-nav">
        <Link href="/challenges" className="text-link">
          <AnimatedIcon motion="left">
            <ChevronLeft size={16} />
          </AnimatedIcon>{" "}
          All challenges
        </Link>
        <Link href="/#choose-universe" className="text-link mv-back-multiverse">
          <Compass size={15} aria-hidden="true" /> Switch Character Pair
        </Link>
      </div>

      <SharedHeroTarget transitionKey={"challenge:" + challenge.slug}>
        <header
          className="detail-banner detail-banner--universe"
          data-theme={theme.id}
          data-character-pair={challenge.palette ? "true" : undefined}
          style={
            {
              "--mv-accent": universe.accentColor,
              "--mv-accent-rgb": universe.accentRgb,
              "--mv-ambient": universe.ambientColor
            } as CSSProperties
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={universe.environmentSrc}
            alt=""
            className="mv-detail-env"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={artwork(challenge.art)}
            alt={challenge.name}
            className="mv-detail-art"
          />
          <div className="mv-detail-vignette" aria-hidden="true" />

          <div className="mv-detail-copy">
            <p className="eyebrow">
              SCENE {sceneCode} <span aria-hidden="true">/</span> {universe.genreLabel}
            </p>
            <div className="mv-detail-title-wrap" data-theme={theme.id}>
              <ChallengeTitle challenge={challenge} theme={theme} headingLevel="h1" />
            </div>
            <p>{challenge.summary}</p>
            <MagneticButton
              variant="gold"
              href={"/workspace?section=submission&challenge=" + challenge.slug}
            >
              Choose This Challenge{" "}
              <AnimatedIcon motion="right">
                <ArrowRight size={17} />
              </AnimatedIcon>
            </MagneticButton>
          </div>
        </header>
      </SharedHeroTarget>
    </div>
  );
}
