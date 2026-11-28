"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { Bell, ChevronDown, CircleHelp, Clapperboard, CodeXml, Eye, FileText, House, Image as Picture, Menu, Trophy, UserRound, Users, X } from "lucide-react";
import type { PublicEvent, Role } from "@/lib/model";
import { money } from "@/lib/display";

const EventContext = createContext<PublicEvent | null>(null);
export function useEvent() { return useContext(EventContext)!; }

const navigation = [
  { name: "Home", href: "/", icon: House }, { name: "Challenges", href: "/challenges", icon: Clapperboard },
  { name: "Gallery", href: "/gallery", icon: Picture }, { name: "Awards", href: "/awards", icon: Trophy },
  { name: "Rules", href: "/rules", icon: FileText }, { name: "FAQ", href: "/faq", icon: CircleHelp }
];

function Laurel({ right = false }: { right?: boolean }) {
  return <svg className={right ? "laurel right" : "laurel"} viewBox="0 0 35 52" aria-hidden="true"><path d="M28 48C11 42 6 26 15 5" fill="none" stroke="currentColor" />{[
    [15, 7, 40], [12, 13, 22], [10, 19, 7], [10, 26, -25], [12, 32, -36], [16, 39, -55], [21, 43, -65],
    [18, 15, 52], [16, 22, 40], [16, 31, 14], [20, 37, -17], [25, 43, -32]
  ].map(([x, y, rotate], index) => <ellipse key={index} cx={x} cy={y} rx="1.45" ry="3.8" fill="currentColor" transform={`rotate(${rotate} ${x} ${y})`} />)}</svg>;
}
export function Brand() {
  return <Link href="/" className="brand"><span className="brand-mark" aria-hidden="true"><i/><i/><i/><i/></span><strong>FRAME<span>.</span></strong><small>A CINEMATIC<br/> WEB DEVELOPMENT<br/> COMPETITION</small></Link>;
}

export function FrameShell({ children, initial, role }: { children: ReactNode; initial: PublicEvent; role?: Role }) {
  const pathname = usePathname();
  const router = useRouter();
  const stage = useRef(initial.phase + initial.challengesOpen);
  const [menu, setMenu] = useState(false);
  const [event, setEvent] = useState(initial);
  const [intro, setIntro] = useState(false);
  useEffect(() => { setEvent(initial); }, [initial]);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const response = await fetch("/api/event", { signal: controller.signal, cache: "no-store" });
        if (response.ok) {
          const fresh: PublicEvent = await response.json();
          const phase = fresh.phase + fresh.challengesOpen;
          if (stage.current !== phase && (pathname === "/" || pathname === "/challenges")) router.refresh();
          stage.current = phase;
          setEvent(fresh);
        }
      } catch { /* Keep server values until the connection is restored. */ }
    };
    void refresh();
    const timer = window.setInterval(refresh, 12000);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); controller.abort(); document.removeEventListener("visibilitychange", refresh); };
  }, [pathname, router]);
  useEffect(() => {
    if (pathname !== "/" || sessionStorage.getItem("frame-intro") || matchMedia("(prefers-reduced-motion: reduce), (max-width: 760px)").matches) return;
    sessionStorage.setItem("frame-intro", "seen");
    setIntro(true);
    const timer = setTimeout(() => setIntro(false), 700);
    return () => clearTimeout(timer);
  }, [pathname]);

  const stats = [
    { value: event.stats.teams, label: "Teams", icon: Users }, { value: event.stats.submissions, label: "Submissions", icon: CodeXml },
    { value: event.stats.views, label: "Views", icon: Eye }, { value: event.stats.challenges, label: "Challenges", icon: Clapperboard },
    { value: money(event.stats.prize), label: "Total prize pool", icon: Trophy }
  ];
  return <EventContext.Provider value={event}>
    <a className="skip-link" href="#main">Skip to content</a>
    <aside className={menu ? "sidebar menu-open" : "sidebar"}>
      <Brand/>
      <button className="mobile-menu icon-button" aria-expanded={menu} aria-controls="site-navigation" aria-label={menu ? "Close navigation" : "Open navigation"} onClick={() => setMenu(!menu)}>{menu ? <X/> : <Menu/>}</button>
      <nav id="site-navigation" aria-label="Main navigation">
        {navigation.map(({ name, href, icon: Icon }) => {
          const active = href === "/" ? pathname === href : pathname === href || pathname.startsWith(href + "/");
          return <Link href={href} key={href} aria-current={active ? "page" : undefined} onClick={() => setMenu(false)}><Icon size={19}/>{name}</Link>;
        })}
      </nav>
      <div className="projector" aria-hidden="true"><i/><i/><i/><i/></div>
    </aside>
    <div className="site">
      <header className="topbar">
        <div className="statistics" aria-label="Competition statistics"><Laurel/>
          {stats.map(({ label, value, icon: Icon }) => <div className="stat" key={label}><Icon/><div><b>{typeof value === "number" ? value.toLocaleString("en-IN") : value}</b><span>{label}</span></div></div>)}
          <Laurel right/>
        </div>
        <div className="top-actions">
          <details className="top-popover"><summary className="icon-button" aria-label="Announcements"><Bell size={21}/></summary>
            <div><h2>Announcements</h2>{event.announcements.length ? event.announcements.slice(0, 4).map(item => <p key={item.date + item.title}><strong>{item.title}</strong><br/>{item.message}</p>) : <p>No announcements yet.</p>}</div>
          </details>
          <details className="top-popover"><summary className="profile-button" aria-label="Account menu"><span className="avatar"><UserRound size={16}/></span><ChevronDown size={13}/></summary>
            <div><h2>{role ? "Your workspace" : "Competition access"}</h2><Link href={role ? "/workspace" : "/login"}>{role ? "Open dashboard" : "Sign in"}</Link>{!role && event.registration && <Link href="/register">Register a team</Link>}</div>
          </details>
        </div>
      </header>
      <main id="main">{children}</main>
    </div>
    {intro && <div className="opening"><button onClick={() => setIntro(false)} aria-label="Skip opening sequence"><span>FRAME<span>.</span></span></button></div>}
  </EventContext.Provider>;
}
