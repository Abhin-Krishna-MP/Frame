"use client";

import { createContext, useContext, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link, { useLinkStatus } from "next/link";
import { Bell, ChevronDown, CircleHelp, Clapperboard, CodeXml, Eye, FileText, House, Image as Picture, Menu, Trophy, UserRound, Users, X } from "lucide-react";
import type { PublicEvent, Role } from "@/lib/model";
import { money } from "@/lib/display";
import {
  AnimatedCounter,
  AnimatedTabIndicator,
  FilmTransition,
  SharedTransitionProvider,
  isFinePointer,
  isReducedMotion
} from "./motion";

export function publishEvent(event: PublicEvent) {
  window.dispatchEvent(new CustomEvent("frame:event", { detail: event }));
}

const EventContext = createContext<PublicEvent | null>(null);
export function useEvent() { return useContext(EventContext)!; }

const navigation = [
  { name: "Home", href: "/", icon: House }, { name: "Challenges", href: "/challenges", icon: Clapperboard },
  { name: "Gallery", href: "/gallery", icon: Picture }, { name: "Awards", href: "/awards", icon: Trophy },
  { name: "Rules", href: "/rules", icon: FileText }, { name: "FAQ", href: "/faq", icon: CircleHelp }
];

const prefetchedPages = new Set(["/rules", "/gallery", "/awards"]);

function NavigationPending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="nav-pending" aria-hidden="true"/> : null;
}

function Laurel({ right = false }: { right?: boolean }) {
  return <svg className={right ? "laurel right" : "laurel"} viewBox="0 0 35 52" aria-hidden="true"><path d="M28 48C11 42 6 26 15 5" fill="none" stroke="currentColor" />{[
    [15, 7, 40], [12, 13, 22], [10, 19, 7], [10, 26, -25], [12, 32, -36], [16, 39, -55], [21, 43, -65],
    [18, 15, 52], [16, 22, 40], [16, 31, 14], [20, 37, -17], [25, 43, -32]
  ].map(([x, y, rotate], index) => <ellipse key={index} cx={x} cy={y} rx="1.45" ry="3.8" fill="currentColor" transform={`rotate(${rotate} ${x} ${y})`} />)}</svg>;
}
export function Brand() {
  return <Link href="/" className="brand"><span className="brand-mark" aria-hidden="true"><i/><i/><i/><i/></span><strong>FRAME<span>.</span></strong></Link>;
}

function handleSurfacePointer(event: ReactPointerEvent<HTMLElement>) {
  if (isReducedMotion() || !isFinePointer() || event.pointerType !== "mouse") return;
  const el = event.currentTarget;
  const rect = el.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  el.style.setProperty("--mx", `${(((event.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`);
  el.style.setProperty("--my", `${(((event.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`);
  el.style.setProperty("--spot-opacity", "1");
}

function clearSurfacePointer(event: ReactPointerEvent<HTMLElement>) {
  event.currentTarget.style.setProperty("--spot-opacity", "0");
}

export function FrameShell({ children, initial, role }: { children: ReactNode; initial: PublicEvent; role?: Role }) {
  const pathname = usePathname();
  const router = useRouter();
  const stage = useRef(initial.phase + initial.challengesOpen);
  const navigationRef = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const warmedNavigation = useRef(false);
  const [menu, setMenu] = useState(false);
  const [event, setEvent] = useState(initial);
  useEffect(() => {
    setEvent(initial);
    stage.current = initial.phase + initial.challengesOpen;
  }, [initial]);
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    let revision = 0;
    const accept = (fresh: PublicEvent) => {
      const phase = fresh.phase + fresh.challengesOpen;
      if (stage.current !== phase && (pathname === "/" || pathname === "/challenges")) router.refresh();
      stage.current = phase;
      setEvent(fresh);
    };
    const onPublished = (message: Event) => {
      revision++;
      accept((message as CustomEvent<PublicEvent>).detail);
    };
    const refresh = async () => {
      if (document.hidden || pending) return;
      pending = true;
      const started = revision;
      const request = new AbortController();
      const cancel = () => request.abort();
      const timeout = window.setTimeout(cancel, 12000);
      controller.signal.addEventListener("abort", cancel, { once: true });
      try {
        const response = await fetch("/api/event", { signal: request.signal, cache: "no-store" });
        if (!response.ok) return;
        const fresh: PublicEvent = await response.json();
        if (!controller.signal.aborted && started === revision) accept(fresh);
      } catch { /* Keep server values until the connection is restored. */ }
      finally {
        window.clearTimeout(timeout);
        controller.signal.removeEventListener("abort", cancel);
        pending = false;
      }
    };
    const timer = window.setInterval(refresh, 12000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("frame:event", onPublished);
    return () => {
      clearInterval(timer);
      controller.abort();
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("frame:event", onPublished);
    };
  }, [initial, pathname, router]);

  useEffect(() => {
    setMenu(false);
  }, [pathname]);

  useEffect(() => {
    if (!menu) return;
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !navigationRef.current?.contains(event.target)) setMenu(false);
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMenu(false);
      if (navigationRef.current?.contains(document.activeElement)) menuButton.current?.focus();
    }
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [menu]);

  function prefetchNavigation() {
    if (warmedNavigation.current) return;
    warmedNavigation.current = true;
    for (const href of prefetchedPages) router.prefetch(href);
  }

  const stats = [
    { value: event.stats.teams, label: "Teams", icon: Users, prize: false },
    { value: event.stats.submissions, label: "Submissions", icon: CodeXml, prize: false },
    { value: event.stats.views, label: "Views", icon: Eye, prize: false },
    { value: event.stats.challenges, label: "Challenges", icon: Clapperboard, prize: false },
    { value: event.stats.prize, label: "Total prize pool", icon: Trophy, prize: true }
  ] as const;

  return <EventContext.Provider value={event}>
    <SharedTransitionProvider>
      <a className="skip-link" href="#main">Skip to content</a>
      <div className="site">
        <header className="topbar">
          <div className="topbar-start">
            <div ref={navigationRef} className="top-navigation-control" onBlur={event => {
              if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setMenu(false);
            }}>
              <button ref={menuButton} type="button" className="navigation-toggle icon-button"
                aria-expanded={menu} aria-controls="site-navigation" aria-label={menu ? "Close navigation" : "Open navigation"}
                onPointerEnter={prefetchNavigation} onFocus={prefetchNavigation}
                onClick={() => { prefetchNavigation(); setMenu(!menu); }}>
                {menu ? <X size={19}/> : <Menu size={19}/>}<span>Menu</span>
              </button>
              <div className="top-navigation-popover" hidden={!menu}>
                <AnimatedTabIndicator
                  as="nav"
                  id="site-navigation"
                  className="top-navigation"
                  aria-label="Main navigation"
                  indicatorClass="cin-nav-indicator"
                  activeKey={pathname + String(menu)}
                >
                  {(role ? navigation : [
                    ...navigation,
                    { name: "Register Team", href: "/register", icon: Users },
                    { name: "Team Sign In", href: "/login", icon: UserRound }
                  ]).map(({ name, href, icon: Icon }) => {
                    const active = pathname === href || (href !== "/" && pathname.startsWith(href + "/"));
                    return <Link
                      href={href}
                      prefetch={prefetchedPages.has(href) ? true : undefined}
                      key={href}
                      aria-current={active ? "page" : undefined}
                      onNavigate={() => { if (pathname === href) setMenu(false); }}
                      onPointerEnter={handleSurfacePointer}
                      onPointerMove={handleSurfacePointer}
                      onPointerLeave={clearSurfacePointer}
                    >
                      <Icon size={19}/>{name}<NavigationPending/>
                    </Link>;
                  })}
                </AnimatedTabIndicator>
              </div>
            </div>
            <Brand/>
          </div>
          <div className="statistics" aria-label="Competition statistics"><Laurel/>
            {stats.map(({ label, value, icon: Icon, prize }) => (
              <div
                className={prize ? "stat stat--prize" : "stat"}
                key={label}
                onPointerEnter={handleSurfacePointer}
                onPointerMove={handleSurfacePointer}
                onPointerLeave={clearSurfacePointer}
              >
                <Icon/>
                <div>
                  <b><AnimatedCounter value={value} format={prize ? money : undefined}/></b>
                  <span>{label}</span>
                </div>
              </div>
            ))}
            <Laurel right/>
          </div>
          <div className="top-actions">
            <details className="top-popover">
              <summary className="icon-button" aria-label="Announcements"><Bell className="bell-icon" size={21}/></summary>
              <div><h2>Announcements</h2>{event.announcements.length ? event.announcements.slice(0, 4).map(item => <p key={item.date + item.title}><strong>{item.title}</strong><br/>{item.message}</p>) : <p>No announcements yet.</p>}</div>
            </details>
            <details className="top-popover">
              <summary className="profile-button" aria-label="Account menu"><span className="avatar"><UserRound size={16}/></span><ChevronDown size={13}/></summary>
              <div><h2>{role ? "Your workspace" : "Competition access"}</h2><Link href={role ? "/workspace" : "/login"}>{role ? "Open dashboard" : "Sign in"}</Link>{!role && <Link href="/register">Register a team</Link>}</div>
            </details>
          </div>
        </header>
        <main id="main"><FilmTransition>{children}</FilmTransition></main>
      </div>
    </SharedTransitionProvider>
  </EventContext.Provider>;
}
