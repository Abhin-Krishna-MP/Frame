"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type MouseEvent,
  type ReactNode
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

/* =========================================================
   Motion Capabilities & Pointer Physics Helpers
   ========================================================= */

export function isReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function isFinePointer(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches;
}

export function useMotionCapabilities() {
  const [caps, setCaps] = useState({ reduced: false, fine: true });
  useEffect(() => {
    const reducedMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fineMq = window.matchMedia("(any-hover: hover) and (any-pointer: fine)");
    const sync = () => setCaps({ reduced: reducedMq.matches, fine: fineMq.matches });
    sync();
    reducedMq.addEventListener("change", sync);
    fineMq.addEventListener("change", sync);
    return () => {
      reducedMq.removeEventListener("change", sync);
      fineMq.removeEventListener("change", sync);
    };
  }, []);
  return caps;
}

type PointerTrackOptions = {
  /** Max outer translation in px (for subtle magnetic shell follow). */
  outerMax?: number;
  /** Max inner translation in px (for magnetic label/icon pull). */
  innerMax?: number;
  /** Max 3D tilt X in degrees (vertical pointer axis). */
  tiltXMax?: number;
  /** Max 3D tilt Y in degrees (horizontal pointer axis). */
  tiltYMax?: number;
  /** Max background image parallax shift in px. */
  imageParallax?: number;
  /** Enable border ignition var (--ignition). */
  ignition?: boolean;
};

/**
 * Attaches a zero-React-render pointer tracker using requestAnimationFrame and CSS custom properties.
 * Automatically disables motion on coarse pointers (touch) and prefers-reduced-motion.
 */
function attachSpringPointer(element: HTMLElement, options: PointerTrackOptions = {}) {
  const {
    outerMax = 0,
    innerMax = 0,
    tiltXMax = 0,
    tiltYMax = 0,
    imageParallax = 0,
    ignition = false
  } = options;

  let raf = 0;
  let hovering = false;
  let last = 0;
  let targetNx = 0;
  let targetNy = 0;
  let targetPx = 0.5;
  let targetPy = 0.5;
  let nx = 0;
  let ny = 0;
  let px = 0.5;
  let py = 0.5;
  let spot = 0;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const fine = matchMedia("(any-hover: hover) and (any-pointer: fine)");
  const canAnimate = () => !reduced.matches && fine.matches && !document.hidden;
  let pointer: { x: number; y: number } | undefined;

  const applyVars = () => {
    element.style.setProperty("--mx", `${(px * 100).toFixed(2)}%`);
    element.style.setProperty("--my", `${(py * 100).toFixed(2)}%`);
    element.style.setProperty("--spot-opacity", spot.toFixed(3));
    if (ignition) {
      element.style.setProperty("--ignition", Math.min(1, spot * 1.15).toFixed(3));
    }
    if (outerMax > 0) {
      element.style.setProperty("--mag-x", `${(nx * outerMax).toFixed(2)}px`);
      element.style.setProperty("--mag-y", `${(ny * outerMax).toFixed(2)}px`);
    }
    if (innerMax > 0) {
      element.style.setProperty("--mag-inner-x", `${(nx * innerMax).toFixed(2)}px`);
      element.style.setProperty("--mag-inner-y", `${(ny * innerMax).toFixed(2)}px`);
    }
    if (tiltXMax > 0 || tiltYMax > 0) {
      element.style.setProperty("--tilt-x", `${(-ny * tiltXMax).toFixed(2)}deg`);
      element.style.setProperty("--tilt-y", `${(nx * tiltYMax).toFixed(2)}deg`);
    }
    if (imageParallax > 0) {
      element.style.setProperty("--img-px", `${(-nx * imageParallax).toFixed(2)}px`);
      element.style.setProperty("--img-py", `${(-ny * imageParallax).toFixed(2)}px`);
      element.style.setProperty("--title-px", `${(nx * (imageParallax * 0.55)).toFixed(2)}px`);
      element.style.setProperty("--title-py", `${(ny * (imageParallax * 0.45)).toFixed(2)}px`);
    }
  };

  const step = (now: number) => {
    raf = 0;
    if (pointer) {
      const rect = element.getBoundingClientRect();
      if (rect.width && rect.height) {
        targetPx = Math.max(0, Math.min(1, (pointer.x - rect.left) / rect.width));
        targetPy = Math.max(0, Math.min(1, (pointer.y - rect.top) / rect.height));
        targetNx = targetPx * 2 - 1;
        targetNy = targetPy * 2 - 1;
      }
      pointer = undefined;
    }
    const dt = Math.min(now - (last || now - 16), 100);
    last = now;
    const factor = 1 - Math.exp(-dt / 85);
    const targetSpot = hovering ? 1 : 0;

    nx += (targetNx - nx) * factor;
    ny += (targetNy - ny) * factor;
    px += (targetPx - px) * factor;
    py += (targetPy - py) * factor;
    spot += (targetSpot - spot) * factor;

    const remaining =
      Math.abs(targetNx - nx) +
      Math.abs(targetNy - ny) +
      Math.abs(targetSpot - spot) +
      Math.abs(targetPx - px) +
      Math.abs(targetPy - py);

    if (remaining > 0.003) {
      raf = requestAnimationFrame(step);
    } else {
      nx = targetNx;
      ny = targetNy;
      px = targetPx;
      py = targetPy;
      spot = targetSpot;
      last = 0;
    }
    applyVars();
  };

  const updatePointer = (event: PointerEvent) => {
    if (!canAnimate() || event.pointerType !== "mouse") return;
    pointer = { x: event.clientX, y: event.clientY };
    hovering = true;
    if (!raf) raf = requestAnimationFrame(step);
  };

  const onLeave = () => {
    pointer = undefined;
    hovering = false;
    targetNx = 0;
    targetNy = 0;
    if (!raf && (Math.abs(nx) > 0.003 || Math.abs(ny) > 0.003 || spot > 0.003)) {
      raf = requestAnimationFrame(step);
    }
  };

  const reset = () => {
    if (!raf && !hovering && !spot) return;
    cancelAnimationFrame(raf);
    raf = last = nx = ny = targetNx = targetNy = spot = 0;
    px = py = targetPx = targetPy = 0.5;
    hovering = false;
    pointer = undefined;
    applyVars();
  };
  const onCapabilitiesChange = () => { if (!canAnimate()) reset(); };

  window.addEventListener("blur", reset);
  document.addEventListener("visibilitychange", onCapabilitiesChange);
  reduced.addEventListener("change", onCapabilitiesChange);
  fine.addEventListener("change", onCapabilitiesChange);
  element.addEventListener("pointerenter", updatePointer, { passive: true });
  element.addEventListener("pointermove", updatePointer, { passive: true });
  element.addEventListener("pointerleave", onLeave, { passive: true });
  element.addEventListener("pointercancel", onLeave, { passive: true });

  return () => {
    reset();
    window.removeEventListener("blur", reset);
    document.removeEventListener("visibilitychange", onCapabilitiesChange);
    reduced.removeEventListener("change", onCapabilitiesChange);
    fine.removeEventListener("change", onCapabilitiesChange);
    element.removeEventListener("pointerenter", updatePointer);
    element.removeEventListener("pointermove", updatePointer);
    element.removeEventListener("pointerleave", onLeave);
    element.removeEventListener("pointercancel", onLeave);
  };
}

/* =========================================================
   GlowBorder & ReactiveSpotlight
   ========================================================= */

export type GlowMode = "cursor" | "ignition" | "travel" | "selected";

export function GlowBorder({ modes = ["cursor"] }: { modes?: GlowMode[] }) {
  return (
    <>
      {modes.map(mode => (
        <span key={mode} className={`cin-glow-border cin-glow-border--${mode}`} aria-hidden="true" />
      ))}
    </>
  );
}

export function ReactiveSpotlight({
  children,
  className = "",
  intensity = "normal",
  border = ["cursor"],
  selected = false,
  as = "div",
  ...rest
}: {
  children: ReactNode;
  className?: string;
  intensity?: "subtle" | "normal" | "prestigious";
  border?: GlowMode[] | "none";
  selected?: boolean;
  as?: "div" | "article" | "section";
  [key: string]: unknown;
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return attachSpringPointer(el, {
      ignition: Array.isArray(border) && border.includes("ignition")
    });
  }, [border]);

  const Tag = as as "div";
  const spotClass =
    intensity === "subtle"
      ? "cin-spotlight cin-spotlight--subtle"
      : intensity === "prestigious"
        ? "cin-spotlight cin-spotlight--prestigious"
        : "cin-spotlight";

  return (
    <Tag
      ref={ref as React.RefObject<HTMLDivElement>}
      className={`cin-surface ${className}`.trim()}
      data-selected={selected ? "true" : undefined}
      {...(rest as Record<string, unknown>)}
    >
      <span className={spotClass} aria-hidden="true" />
      {border !== "none" && <GlowBorder modes={border} />}
      {children}
    </Tag>
  );
}

/* =========================================================
   CinematicButton & MagneticButton
   ========================================================= */

type SharedBtnProps = {
  variant?: "gold" | "secondary" | "outlined";
  magnetic?: boolean;
  loading?: boolean;
  loadingLabel?: string;
  className?: string;
  children: ReactNode;
};

type LinkBtnProps = SharedBtnProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof SharedBtnProps> & {
    href: string;
    prefetch?: boolean;
  };

type NativeBtnProps = SharedBtnProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof SharedBtnProps> & {
    href?: undefined;
  };

export type CinematicButtonProps = LinkBtnProps | NativeBtnProps;

export function CinematicButton(props: CinematicButtonProps) {
  const {
    variant = "gold",
    magnetic = false,
    loading = false,
    loadingLabel,
    className = "",
    children,
    href,
    ...rest
  } = props;
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return attachSpringPointer(el, {
      outerMax: magnetic ? 2.5 : 0,
      innerMax: 0,
      ignition: variant === "secondary" || variant === "outlined"
    });
  }, [magnetic, variant]);

  const classes = `button ${variant} ${className}`.trim();
  const content = (
    <>
      {variant !== "gold" && <GlowBorder modes={["cursor", "travel"]} />}
      <span className="cin-btn-inner">
        {loading && <span className="cin-btn-spinner" aria-hidden="true" />}
        {loading && loadingLabel ? loadingLabel : children}
      </span>
    </>
  );

  if (typeof href === "string") {
    const isExternal = /^(https?:)?\/\//.test(href);
    const { prefetch, ...anchorProps } = rest as Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof SharedBtnProps> & { prefetch?: boolean };
    if (isExternal || anchorProps.target === "_blank") {
      return (
        <a ref={ref as React.RefObject<HTMLAnchorElement>} href={href} className={classes} {...anchorProps}>
          {content}
        </a>
      );
    }
    return (
      <Link ref={ref as React.RefObject<HTMLAnchorElement>} href={href} className={classes} prefetch={prefetch} {...anchorProps}>
        {content}
      </Link>
    );
  }

  const buttonProps = rest as Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof SharedBtnProps>;
  return (
    <button
      ref={ref as React.RefObject<HTMLButtonElement>}
      className={classes}
      {...buttonProps}
      disabled={loading || buttonProps.disabled}
    >
      {content}
    </button>
  );
}

export function MagneticButton(props: CinematicButtonProps) {
  return <CinematicButton {...props} magnetic={props.magnetic ?? true} />;
}

/* =========================================================
   PerspectiveCard & CinematicCard
   ========================================================= */

export function PerspectiveCard({
  children,
  className = "",
  href,
  onClick,
  as = "article",
  tiltX = 3,
  tiltY = 5,
  imageParallax = 3.5,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  href?: string;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  as?: "article" | "div";
  tiltX?: number;
  tiltY?: number;
  imageParallax?: number;
  [key: string]: unknown;
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return attachSpringPointer(el, {
      tiltXMax: tiltX,
      tiltYMax: tiltY,
      imageParallax,
      ignition: true
    });
  }, [tiltX, tiltY, imageParallax]);

  const inner = (
    <>
      <span className="cin-spotlight" aria-hidden="true" />
      <GlowBorder modes={["ignition", "cursor"]} />
      {children}
    </>
  );

  if (href) {
    return (
      <Link
        ref={ref as React.RefObject<HTMLAnchorElement>}
        href={href}
        className={`cin-surface ${className}`.trim()}
        onClick={onClick as unknown as ((e: MouseEvent<HTMLAnchorElement>) => void) | undefined}
        {...(rest as Record<string, unknown>)}
      >
        {inner}
      </Link>
    );
  }

  const Tag = as as "article";
  return (
    <Tag
      ref={ref as React.RefObject<HTMLElement>}
      className={`cin-surface ${className}`.trim()}
      onClick={onClick}
      {...(rest as Record<string, unknown>)}
    >
      {inner}
    </Tag>
  );
}

export const CinematicCard = PerspectiveCard;

/* =========================================================
   AnimatedTabIndicator (Shared-Layout Fluid Indicator)
   ========================================================= */

export function AnimatedTabIndicator({
  children,
  className = "",
  indicatorClass = "cin-tab-indicator",
  activeSelector = '[aria-current="page"], [aria-current="step"], [aria-selected="true"]',
  activeKey,
  as = "div",
  id,
  role,
  "aria-label": ariaLabel
}: {
  children: ReactNode;
  className?: string;
  indicatorClass?: string;
  activeSelector?: string;
  activeKey?: string | number;
  as?: "div" | "nav";
  id?: string;
  role?: string;
  "aria-label"?: string;
}) {
  const containerRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const measured = useRef("");

  const measure = useCallback(
    (animate: boolean) => {
      const container = containerRef.current;
      const indicator = indicatorRef.current;
      if (!container || !indicator) return;
      const active = container.querySelector<HTMLElement>(activeSelector);
      const width = active?.offsetWidth ?? 0;
      const height = active?.offsetHeight ?? 0;
      if (!active || !width || !height) {
        if (measured.current) {
          measured.current = "";
          indicator.removeAttribute("data-ready");
          container.removeAttribute("data-indicator");
        }
        return;
      }
      const transform = `translate3d(${active.offsetLeft}px, ${active.offsetTop}px, 0)`;
      const geometry = `${width}:${height}:${transform}`;
      if (measured.current === geometry) return;
      const move = animate && !!measured.current;
      measured.current = geometry;
      if (!move) indicator.style.transition = "none";
      indicator.style.width = `${width}px`;
      indicator.style.height = `${height}px`;
      indicator.style.transform = transform;
      indicator.setAttribute("data-ready", "true");
      container.setAttribute("data-indicator", "ready");
      if (!move) {
        void indicator.offsetWidth;
        indicator.style.transition = "";
      }
    },
    [activeSelector]
  );

  useLayoutEffect(() => { measure(true); }, [measure, activeKey, children]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => measure(false));
    observer.observe(container);
    Array.from(container.children).forEach(child => {
      if (child !== indicatorRef.current) observer.observe(child);
    });
    return () => observer.disconnect();
  }, [measure, children]);

  const Tag = as as "div";
  return (
    <Tag
      ref={containerRef as React.RefObject<HTMLDivElement>}
      id={id}
      role={role}
      aria-label={ariaLabel}
      className={`cin-tabs ${className}`.trim()}
    >
      <span ref={indicatorRef} className={indicatorClass} aria-hidden="true" />
      {children}
    </Tag>
  );
}

/* =========================================================
   AnimatedCounter & DigitRoll
   ========================================================= */

export function AnimatedCounter({
  value,
  format
}: {
  value: number;
  format?: (n: number) => string;
}) {
  const [display, setDisplay] = useState(value);
  const currentRef = useRef(value);
  const { reduced } = useMotionCapabilities();

  useEffect(() => {
    const from = currentRef.current;
    if (from === value) return;
    if (reduced) {
      currentRef.current = value;
      setDisplay(value);
      return;
    }

    let raf = 0;
    const start = performance.now();
    const duration = 520;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(from + (value - from) * eased);
      currentRef.current = next;
      setDisplay(next);
      if (progress < 1) {
        raf = requestAnimationFrame(step);
      } else {
        currentRef.current = value;
        setDisplay(value);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced]);

  return <>{format ? format(display) : display.toLocaleString("en-IN")}</>;
}

export function DigitRoll({ value }: { value: string }) {
  return (
    <span className="cin-digit-roll">
      <span key={value}>{value}</span>
    </span>
  );
}

/* =========================================================
   AnimatedIcon & AnimatedCheck
   ========================================================= */

export function AnimatedIcon({
  children,
  motion = "right",
  className = ""
}: {
  children: ReactNode;
  motion?: "right" | "left" | "diag" | "upload" | "expand" | "search";
  className?: string;
}) {
  return <span className={`cin-icon-${motion} ${className}`.trim()} style={{ display: "inline-flex" }}>{children}</span>;
}

export function AnimatedCheck({ size = 18, animate = true }: { size?: number; animate?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="cin-check-svg"
      data-animate={animate ? "true" : undefined}
      aria-hidden="true"
    >
      <path d="M5 13l4.2 4.2L19 7" />
    </svg>
  );
}

/* =========================================================
   CinematicInput Helper Wrapper
   ========================================================= */

export function CinematicInput({
  label,
  hint,
  valid = false,
  error,
  children
}: {
  label: ReactNode;
  hint?: ReactNode;
  valid?: boolean;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className={valid ? "cin-field cin-field--valid" : error ? "cin-field cin-field--error" : "cin-field"}>
      <span className="cin-field-label">
        {label}
        {valid && <AnimatedCheck size={14} />}
      </span>
      {hint && <small>{hint}</small>}
      {children}
      {error && <small className="cin-field-error">{error}</small>}
    </label>
  );
}

/* =========================================================
   Shared Image Transition & FilmTransition
   ========================================================= */

type SharedPayload = {
  key: string;
  src: string;
  rect: { left: number; top: number; width: number; height: number };
  radius: string;
  timestamp: number;
};

type PortalCut = { accentRgb: string; opening: boolean };

const SharedTransitionContext = createContext<{
  capture: (key: string, img: HTMLImageElement | null, radius?: string) => void;
  consume: (key: string) => SharedPayload | null;
  triggerPortalEntry: (accentRgb: string, navigate: () => void) => void;
} | null>(null);

export function SharedTransitionProvider({ children }: { children: ReactNode }) {
  const payload = useRef<SharedPayload | null>(null);
  const [portalCut, setPortalCut] = useState<PortalCut | null>(null);
  const portalTimers = useRef<number[]>([]);
  const shutterOpening = useRef(false);
  const pathname = usePathname();
  const prevPath = useRef(pathname);

  const clearPortalTimers = useCallback(() => {
    for (const timer of portalTimers.current) window.clearTimeout(timer);
    portalTimers.current = [];
  }, []);

  const openShutter = useCallback(() => {
    if (shutterOpening.current) return;
    shutterOpening.current = true;
    clearPortalTimers();
    setPortalCut(current => current ? { ...current, opening: true } : null);
    portalTimers.current = [window.setTimeout(() => {
      delete document.documentElement.dataset.portalEntry;
      setPortalCut(null);
      portalTimers.current = [];
      shutterOpening.current = false;
    }, 280)];
  }, [clearPortalTimers]);

  useEffect(() => () => {
    clearPortalTimers();
    delete document.documentElement.dataset.portalEntry;
  }, [clearPortalTimers]);

  const capture = useCallback((key: string, img: HTMLImageElement | null, radius = "11px") => {
    if (!img || isReducedMotion()) return;
    const rect = img.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    payload.current = {
      key,
      src: img.currentSrc || img.src,
      rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      radius,
      timestamp: performance.now()
    };
  }, []);

  const consume = useCallback((key: string) => {
    const item = payload.current;
    if (!item || item.key !== key) return null;
    payload.current = null;
    if (performance.now() - item.timestamp > 2500) return null;
    return item;
  }, []);

  const triggerPortalEntry = useCallback((accentRgb: string, navigate: () => void) => {
    if (isReducedMotion()) {
      navigate();
      return;
    }
    if (portalTimers.current.length) return;
    document.documentElement.dataset.portalEntry = "1";
    setPortalCut({ accentRgb, opening: false });
    portalTimers.current = [
      window.setTimeout(navigate, 160),
      window.setTimeout(openShutter, 1050)
    ];
  }, [openShutter]);

  useEffect(() => {
    const changed = prevPath.current !== pathname;
    prevPath.current = pathname;
    if (changed && portalTimers.current.length) openShutter();
  }, [pathname, openShutter]);

  const transition = useMemo(() => ({ capture, consume, triggerPortalEntry }), [capture, consume, triggerPortalEntry]);

  return (
    <SharedTransitionContext.Provider value={transition}>
      {children}
      {portalCut && (
        <div
          className="cin-portal-shutter"
          data-opening={portalCut.opening ? "true" : undefined}
          style={{ "--portal-cut-accent": portalCut.accentRgb } as CSSProperties}
          aria-hidden="true"
        >
          <span className="cin-portal-shutter-panel cin-portal-shutter-panel--top"/>
          <span className="cin-portal-shutter-panel cin-portal-shutter-panel--bottom"/>
          <span className="cin-portal-shutter-seam"/>
        </div>
      )}
    </SharedTransitionContext.Provider>
  );
}

export function useSharedTransition() {
  return useContext(SharedTransitionContext);
}

/**
 * Animates a hero image smoothly from a clicked card thumbnail into its destination frame.
 */
export function SharedHeroTarget({
  transitionKey,
  className = "",
  children
}: {
  transitionKey: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const shared = useSharedTransition();

  useLayoutEffect(() => {
    if (!shared || isReducedMotion()) return;
    const payload = shared.consume(transitionKey);
    const host = ref.current;
    const destImg = host?.querySelector<HTMLImageElement>("img");
    if (!payload || !destImg) return;

    const destRect = destImg.getBoundingClientRect();
    if (!destRect.width || !destRect.height) return;

    const ghost = document.createElement("img");
    ghost.src = payload.src;
    ghost.alt = "";
    ghost.style.position = "fixed";
    ghost.style.left = `${payload.rect.left}px`;
    ghost.style.top = `${payload.rect.top}px`;
    ghost.style.width = `${payload.rect.width}px`;
    ghost.style.height = `${payload.rect.height}px`;
    ghost.style.objectFit = "cover";
    ghost.style.borderRadius = payload.radius;
    ghost.style.zIndex = "50";
    ghost.style.pointerEvents = "none";
    ghost.style.boxShadow = "0 18px 48px rgba(0, 0, 0, 0.65), 0 0 28px rgba(236, 180, 96, 0.25)";
    document.body.appendChild(ghost);

    const prevOpacity = destImg.style.opacity;
    destImg.style.opacity = "0";

    const dx = destRect.left - payload.rect.left;
    const dy = destRect.top - payload.rect.top;
    const sx = destRect.width / payload.rect.width;
    const sy = destRect.height / payload.rect.height;

    const anim = ghost.animate(
      [
        { transform: "translate3d(0,0,0) scale(1, 1)", opacity: 0.96 },
        { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`, transformOrigin: "top left", opacity: 1 }
      ],
      {
        duration: 400,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "forwards"
      }
    );

    ghost.style.transformOrigin = "top left";

    const finish = () => {
      destImg.style.opacity = prevOpacity;
      ghost.remove();
    };
    anim.onfinish = finish;
    anim.oncancel = finish;

    return () => {
      anim.cancel();
      ghost.remove();
      destImg.style.opacity = prevOpacity;
    };
  }, [shared, transitionKey]);

  return (
    <div ref={ref} className={className} style={{ display: "contents" }}>
      {children}
    </div>
  );
}

export function FilmTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isWorkspace = pathname.startsWith("/workspace");
  const isHome = pathname === "/";
  const isPublicTab = ["/rules", "/gallery", "/awards", "/faq"].includes(pathname);

  // Homepage handles its own opening and hero entry without wrapping the hero in an extra slide animation.
  if (isHome) {
    return <>{children}</>;
  }

  return (
    <div
      key={pathname}
      className={isWorkspace ? "cin-page-stage cin-page-stage--workspace" : isPublicTab ? "cin-page-stage cin-page-stage--public-tab" : "cin-page-stage"}
    >
      {children}
    </div>
  );
}

/* =========================================================
   RevealOnScroll
   ========================================================= */

export function RevealOnScroll({
  children,
  className = "",
  delayMs = 0,
  subtle = false,
  style
}: {
  children: ReactNode;
  className?: string;
  delayMs?: number;
  subtle?: boolean;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || isReducedMotion()) {
      setRevealed(true);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 1.1) {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0, rootMargin: "120px 0px 120px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`cin-reveal ${subtle ? "cin-reveal--subtle " : ""}${className}`.trim()}
      data-revealed={revealed ? "true" : undefined}
      style={delayMs ? { ...style, transitionDelay: `${delayMs}ms` } : style}
    >
      {children}
    </div>
  );
}
