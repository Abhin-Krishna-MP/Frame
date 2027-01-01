"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { CalendarDays, Check, Clock3, CodeXml, Play, SquarePen, Trophy, Upload, UsersRound, X } from "lucide-react";
import { formatDate } from "@/lib/display";
import type { PublicEvent } from "@/lib/model";
import { useEvent } from "./shell";

const acts = [
  { Icon: CalendarDays, detail: "Register your team and confirm your FRAME account before choosing a challenge." },
  { Icon: SquarePen, detail: "Explore the character pairs. The team leader’s spin decides which one inspires your website." },
  { Icon: CodeXml, detail: "Build, test, and polish your project. Check the competition rules before submitting." },
  { Icon: Upload, detail: "Send your final project from the team dashboard before the configured deadline." },
  { Icon: UsersRound, detail: "The jury reviews eligible projects during the evaluation period." },
  { Icon: Trophy, detail: "Visit Awards for the official results once the organisers publish them." }
];

const phaseActs: Record<string, number> = {
  "Registration open": 0, "Challenge reveal": 1, "Development in progress": 2, "Submissions open": 2,
  "Submission closed": 3, "Gallery published": 3, "Judging in progress": 4, "Results published": 5
};

const pinX = (index: number) => 90 + (index + .5) * 174;
const filmY = (x: number) => 31 + 5.5 * Math.sin(x / 49 + .7) + 3 * Math.sin(x / 93);
const point = (x: number, offset: number) => `${x},${(filmY(x) + offset).toFixed(2)}`;
const range = Array.from({ length: 101 }, (_, i) => i * 12);
const filmFace = "M" + range.map(x => point(x, -8)).join("L") + "L" +
  [...range].reverse().map(x => point(x, 8)).join("L") + "Z";
const filmEdge = "M" + range.filter(x => x >= 72).map(x => point(x, 8)).join("L");
const stripCuts = (start: number, end: number, pitch: number, width: number, top: number, bottom: number) => {
  let path = "";
  for (let x = start; x + width <= end; x += pitch) {
    path += `M${point(x, top)}L${point(x + width, top)}L${point(x + width, bottom)}L${point(x, bottom)}Z`;
  }
  return path;
};

function FilmRibbon({ id, progress, states }: { id: string; progress: number; states: string[] }) {
  return <svg className="roadmap-film" viewBox="0 0 1200 62" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id={id + "-metal"} x2="0" y2="1">
        <stop stopColor="#4d2a19"/><stop offset=".38" stopColor="#ad7547"/><stop offset=".51" stopColor="#5a311a"/>
        <stop offset=".69" stopColor="#92613c"/><stop offset="1" stopColor="#3b2318"/>
      </linearGradient>
      <linearGradient id={id + "-gold"} x2="0" y2="1">
        <stop stopColor="#e5b17e"/><stop offset=".29" stopColor="#ffd395"/><stop offset=".52" stopColor="#966036"/>
        <stop offset=".7" stopColor="#ffe2a8"/><stop offset="1" stopColor="#a85e2e"/>
      </linearGradient>
      <radialGradient id={id + "-pin"}>
        <stop offset=".14" stopColor="#fff1c1"/><stop offset=".33" stopColor="#ffd179"/>
        <stop offset=".56" stopColor="#e18a37" stopOpacity=".52"/><stop offset="1" stopColor="#b75615" stopOpacity="0"/>
      </radialGradient>
      <linearGradient id={id + "-light"}>
        <stop stopColor="#ffe3a1" stopOpacity="0"/><stop offset=".5" stopColor="#ffe3a1" stopOpacity=".88"/>
        <stop offset="1" stopColor="#ffe3a1" stopOpacity="0"/>
      </linearGradient>
      <mask id={id + "-perforation"} maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height="62">
        <path d={filmFace} fill="white"/>
        <rect width="72" height="62" fill="black"/>
        <path d={stripCuts(3, 1200, 16, 9, -6.6, -3.7) + stripCuts(3, 1200, 16, 9, 3.7, 6.6) + stripCuts(3, 1200, 29, 23, -2.8, 2.8)} fill="black"/>
      </mask>
    </defs>
    <path d={filmEdge} stroke="#030302" strokeWidth="9" opacity=".6" fill="none" transform="translate(0 4)"/>
    <g mask={`url(#${id}-perforation)`}>
      <path d={filmFace} fill={`url(#${id}-metal)`}/>
      <rect width={progress} height="62" fill={`url(#${id}-gold)`}/>
      <path d={filmEdge} stroke="#ffbe74" strokeWidth=".75" opacity=".58" fill="none"/>
      {states.map((_, i) => <rect key={i} className="roadmap-film-hover" data-act={i} x={pinX(i) - 80} width="160" height="62" fill={`url(#${id}-light)`}/>)}
      <rect className="film-path-glow" x="-65" width="130" height="62" fill={`url(#${id}-light)`}/>
    </g>
    {states.map((status, index) => <g key={index} className="roadmap-film-pin" data-state={status} data-act={index} transform={`translate(${pinX(index)} ${filmY(pinX(index))})`}>
      <ellipse rx="18" ry="15" fill={`url(#${id}-pin)`}/><circle r="6" stroke="#ffc984" strokeWidth="1"/>
    </g>)}
  </svg>;
}

function Laurels() {
  const leaves = [[9,44,-51],[6,36,-40],[5,28,-32],[6,20,-19],[8,13,-5],[12,7,22],[13,41,44],[11,34,37],[11,26,33],[12,18,35],[16,11,45]];
  return <svg viewBox="0 0 21 56" className="roadmap-laurel" aria-hidden="true">
    <path d="M18 52C3 45 2 22 13 5" fill="none" stroke="currentColor" strokeWidth=".9"/>
    {leaves.map(([x, y, angle]) => <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="1.55" ry="3.8" fill="currentColor" transform={`rotate(${angle} ${x} ${y})`}/>)}
  </svg>;
}

const availableDate = (date: string | undefined): date is string => !!date && Number.isFinite(Date.parse(date));
function formattedDate(date: string, timezone: string) {
  return new Intl.DateTimeFormat("en-IN", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: timezone
  }).format(new Date(date));
}

function getStates(event: PublicEvent) {
  const active = phaseActs[event.phase] ?? -1;
  const completed = event.phase === "Results ready" ? 4 : active - 1;
  return event.milestones.map(({ date }, i) => {
    if (!availableDate(date)) return "unscheduled";
    if (i === 1 && !event.challengesOpen) return "upcoming";
    if (i === 5 && !event.results) return "upcoming";
    return i === active ? "current" : i <= completed ? "completed" : "upcoming";
  });
}

export function TimelineSection() {
  const event = useEvent();
  const id = useId();
  const section = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const lightFrame = useRef(0);
  const lightPointer = useRef<{ x: number; y: number } | null>(null);
  const cursorLight = useRef<HTMLDivElement>(null);
  const states = getStates(event);
  const active = states.indexOf("current");
  const lit = states.findLastIndex(status => status === "current" || status === "completed");
  const progress = lit < 0 ? 0 : pinX(lit) + 42;
  const previous = useRef(lit);
  const [travelling, setTravelling] = useState<{ from: number; to: number } | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);

  useEffect(() => {
    const visible = section.current;
    const scroll = scroller.current;
    if (!visible || !scroll) return;
    let aligned = false;
    const observer = new IntersectionObserver(([entry]) => {
      visible.toggleAttribute("data-inview", entry.isIntersecting);
      if (entry.isIntersecting) visible.setAttribute("data-entered", "");
      if (entry.isIntersecting && !aligned && scroll.scrollWidth > scroll.clientWidth) {
        const target = scroll.querySelector<HTMLElement>(".milestone.current, .milestone.upcoming");
        const current = scroll.querySelector<HTMLElement>(".milestone.current") ?? target;
        if (current) {
          const bounds = current.getBoundingClientRect();
          scroll.scrollLeft += bounds.left - scroll.getBoundingClientRect().left + (bounds.width - scroll.clientWidth) / 2;
        }
        aligned = true;
      }
    }, { threshold: .08 });
    observer.observe(visible);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => cancelAnimationFrame(lightFrame.current), []);

  useEffect(() => {
    const before = previous.current;
    previous.current = lit;
    if (lit > before) {
      setTravelling({ from: before < 0 ? 0 : pinX(before), to: pinX(lit) });
      const timer = setTimeout(() => setTravelling(null), 1180);
      return () => clearTimeout(timer);
    }
    setTravelling(null);
  }, [lit]);

  const clearLightPointer = () => {
    lightPointer.current = null;
    cancelAnimationFrame(lightFrame.current);
    lightFrame.current = 0;
  };

  return <section className="roadmap-section" ref={section} aria-labelledby={id + "-heading"} data-final={states[5] === "current"}>
    <div className="roadmap-floor" aria-hidden="true"/>
    <div className="roadmap-heading">
      <p className="eyebrow">The Roadmap</p>
      <div className="roadmap-heading-frame"><Laurels/><h2 id={id + "-heading"}>Event<br/><em>Timeline</em></h2><Laurels/></div>
      <p>The complete journey of FRAME — from registration to the winners’ spotlight.</p>
    </div>
    <div className="roadmap-scroll" ref={scroller}>
      <div className="roadmap-scene" data-spot-act={hovered ?? undefined} data-advance={travelling ? lit : undefined}
        onPointerMove={event => {
          if (event.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
          lightPointer.current = { x: event.clientX, y: event.clientY };
          if (lightFrame.current) return;
          const scene = event.currentTarget;
          lightFrame.current = requestAnimationFrame(() => {
            lightFrame.current = 0;
            const point = lightPointer.current;
            if (!point || !cursorLight.current) return;
            const { left, top } = scene.getBoundingClientRect();
            cursorLight.current.style.transform = `translate3d(${point.x - left}px, ${point.y - top}px, 0)`;
          });
        }}
        onPointerLeave={clearLightPointer}
        onPointerCancel={clearLightPointer}
        style={travelling ? { "--roadmap-from": `${travelling.from}px`, "--roadmap-to": `${travelling.to}px` } as CSSProperties : undefined}>
        <div className="roadmap-cursor-light" ref={cursorLight} aria-hidden="true"/>
        <div className="roadmap-beam" aria-hidden="true"/>
        {/* eslint-disable @next/next/no-img-element */}
        <img className="roadmap-reel" alt="" src="/images/timeline/film-reel.webp" width="261" height="340" loading="lazy"/>
        <img className="roadmap-spotlight" alt="" src="/images/timeline/studio-spotlight.webp" width="180" height="380" loading="lazy"/>
        {/* eslint-enable @next/next/no-img-element */}
        <FilmRibbon id={id} states={states} progress={progress}/>
        <ol className="roadmap-acts">
          {event.milestones.map(({ date, endDate, label }, i) => {
            const { Icon, detail } = acts[i];
            const status = states[i];
            const statusText = status === "current" ? "Now playing" : status === "completed" ? "Completed" :
              status === "unscheduled" ? "Date pending" : "Upcoming";
            const dateText = availableDate(date) ? formattedDate(date, event.timezone) : "To be announced";
            const detailId = `${id}-act-${i}`;
            return <li className={`milestone roadmap-act ${status}`} key={label} data-act={i}
              style={{
                "--roadmap-pin-y": `${filmY(pinX(i)) - 31}px`,
                "--roadmap-act-delay": `${i * 65}ms`
              } as CSSProperties}>
              <button type="button" className="roadmap-clapper" popoverTarget={detailId}
                aria-current={status === "current" ? "step" : undefined}
                onPointerEnter={event => { if (event.pointerType === "mouse") setHovered(i); }}
                onPointerLeave={() => setHovered(null)} onFocus={() => setHovered(i)} onBlur={() => setHovered(null)}>
                <span className="roadmap-hinge"><span>ACT {String(i + 1).padStart(2, "0")}</span></span>
                <span className="roadmap-board">
                  <span className="roadmap-status">
                    {status === "completed" && <Check size={11} aria-hidden="true"/>}
                    {status === "current" && <Play className="roadmap-status-stage-icon" size={11} aria-hidden="true"/>}
                    {status === "upcoming" && <Clock3 className="roadmap-status-stage-icon" size={11} aria-hidden="true"/>}
                    {statusText}
                  </span>
                  <Icon className="roadmap-icon" aria-hidden="true"/>
                  <strong>{label}</strong>
                  <span className="roadmap-board-date"><CalendarDays size={12} aria-hidden="true"/>
                    {availableDate(date) ? <time dateTime={date}>{dateText}</time> : dateText}
                  </span>
                </span>
              </button>
              <span className="roadmap-connector" aria-hidden="true"/>
              <span className="roadmap-tooltip" aria-hidden="true">{detail}</span>
              <div className="roadmap-popover" id={detailId} popover="auto" role="group" aria-labelledby={detailId + "-title"}>
                <button type="button" className="roadmap-popover-close icon-button" popoverTarget={detailId} popoverTargetAction="hide" aria-label="Close milestone"><X size={18}/></button>
                <p className="eyebrow">Act {String(i + 1).padStart(2, "0")} · {statusText}</p>
                <h3 id={detailId + "-title"}>{label}</h3>
                <p>{availableDate(date) ? <time dateTime={date}>{formatDate(date, event.timezone)}</time> : dateText}
                  {availableDate(endDate) && <> – <time dateTime={endDate}>{formatDate(endDate, event.timezone)}</time></>}</p>
                <p>{detail}</p>
              </div>
            </li>;
          })}
        </ol>
      </div>
    </div>
  </section>;
}
