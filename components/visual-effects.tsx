"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Film } from "lucide-react";
import type { Challenge, PublicEvent } from "@/lib/model";
import { artwork, formatDate } from "@/lib/display";
import { useEvent } from "./shell";
import {
  AnimatedIcon,
  AnimatedTabIndicator,
  PerspectiveCard,
  ReactiveSpotlight,
  RevealOnScroll,
  useSharedTransition
} from "./motion";
import { ChallengeTitle, resolveChallengeTheme } from "./challenge-title";

export function PremierePreview({ icon }: { icon: ReactNode }) {
  const event = useEvent();
  const prevOpen = useRef(event.galleryOpen);
  const [justUnlocked, setJustUnlocked] = useState(false);

  useEffect(() => {
    if (!prevOpen.current && event.galleryOpen) {
      setJustUnlocked(true);
    }
    prevOpen.current = event.galleryOpen;
  }, [event.galleryOpen]);

  return (
    <ReactiveSpotlight as="div" intensity="normal" border={["cursor", "ignition"]} className="gallery-preview">
      <Link
        href="/gallery"
        style={{
          position: "relative",
          zIndex: 3,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          width: "100%",
          height: "100%"
        }}
      >
        {event.galleryOpen ? (
          <Film className={justUnlocked ? "cin-lock-unlock" : undefined} aria-hidden="true" />
        ) : (
          icon
        )}
        <h3>{event.galleryOpen ? "The Premiere Is Live." : "The Premiere Awaits."}</h3>
        <p>
          {event.galleryOpen
            ? "Explore the competition’s submitted projects."
            : "Project gallery unlocks after the submission deadline."}
        </p>
      </Link>
    </ReactiveSpotlight>
  );
}

export function AwardsPreviewCard() {
  return (
    <ReactiveSpotlight as="div" intensity="prestigious" border={["cursor", "ignition"]} className="awards-preview">
      <Link href="/awards" style={{ position: "relative", zIndex: 3, display: "block", width: "100%" }}>
        <div>
          <p className="eyebrow">The Final Act</p>
          <h2>Awards &amp; Prizes</h2>
          <p>
            Celebrating creativity, innovation<br />and outstanding solutions.
          </p>
          <span className="button outlined">
            <span className="cin-btn-inner">
              View Prizes &amp; Awards <AnimatedIcon motion="right"><ArrowRight size={16} /></AnimatedIcon>
            </span>
          </span>
        </div>
      </Link>
    </ReactiveSpotlight>
  );
}

export function ChallengeCardClient({ challenge }: { challenge: Challenge }) {
  const imgRef = useRef<HTMLImageElement>(null);
  const shared = useSharedTransition();
  const theme = resolveChallengeTheme(challenge);

  return (
    <PerspectiveCard
      className="challenge-card"
      href={`/challenges/${challenge.slug}`}
      tiltX={3}
      tiltY={5}
      imageParallax={3.5}
      data-theme={theme.id}
      style={{ "--card-accent": theme.accentRgb } as React.CSSProperties}
      onClick={() => shared?.capture("challenge:" + challenge.slug, imgRef.current, "11px")}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={imgRef} src={artwork(challenge.art)} alt="" loading="lazy" />
      <div>
        <ChallengeTitle challenge={challenge} theme={theme} />
        <p>{challenge.summary}</p>
      </div>
      <ArrowUpRight className="card-arrow" size={16} aria-hidden="true" />
    </PerspectiveCard>
  );
}

export function ChallengeDirectory({ challenges }: { challenges: Challenge[] }) {
  const [filter, setFilter] = useState<"all" | "worlds" | "custom">("all");
  const visible = challenges.filter(item =>
    filter === "all" ? true : filter === "custom" ? item.custom : !item.custom
  );

  return (
    <>
      {challenges.length > 1 && (
        <AnimatedTabIndicator
          className="cin-filter-pills"
          role="tablist"
          aria-label="Challenge filters"
          activeKey={filter}
        >
          {(
            [
              ["all", "All Universes"],
              ["worlds", "Story Worlds"],
              ["custom", "Custom Universe"]
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </AnimatedTabIndicator>
      )}
      <div className="challenge-index">
        {visible.map(challenge => (
          <ChallengeCardClient key={challenge.slug} challenge={challenge} />
        ))}
      </div>
    </>
  );
}

export function TimelineSection({
  event,
  icons,
  heading
}: {
  event: PublicEvent;
  icons: ReactNode[];
  heading: ReactNode;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const active = event.milestones.findIndex(milestone => milestone.date > event.now) - 1;
  const current = event.milestones.every(milestone => milestone.date <= event.now)
    ? event.milestones.length - 1
    : active;

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) el.setAttribute("data-inview", "true");
        else el.removeAttribute("data-inview");
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={sectionRef} className="home-row timeline-section" aria-label="Event timeline">
      {heading}
      <div className="timeline">
        <svg className="film-path" viewBox="0 0 1200 70" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="film-metal">
              <stop stopColor="#25272b" stopOpacity="0" />
              <stop offset=".15" stopColor="#806142" />
              <stop offset=".32" stopColor="#c5a87f" />
              <stop offset=".47" stopColor="#534939" />
              <stop offset=".62" stopColor="#e3a867" />
              <stop offset=".81" stopColor="#b89a72" />
              <stop offset="1" stopColor="#29211d" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="film-beam">
              <stop stopColor="#ffd794" stopOpacity="0" />
              <stop offset=".5" stopColor="#ffe7b8" stopOpacity=".95" />
              <stop offset="1" stopColor="#e6a84c" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M0 49C78 48 99 8 161 15S267 57 324 42 404 4 477 14 565 50 634 43 708 17 767 13 862 37 918 30 1000 4 1053 15 1135 48 1200 43"
            fill="none"
            stroke="url(#film-metal)"
            strokeWidth="10"
          />
          <path
            d="M0 49C78 48 99 8 161 15S267 57 324 42 404 4 477 14 565 50 634 43 708 17 767 13 862 37 918 30 1000 4 1053 15 1135 48 1200 43"
            fill="none"
            stroke="#12171d"
            strokeWidth="6"
            strokeDasharray="11 3"
          />
          <path
            className="film-path-glow"
            d="M0 49C78 48 99 8 161 15S267 57 324 42 404 4 477 14 565 50 634 43 708 17 767 13 862 37 918 30 1000 4 1053 15 1135 48 1200 43"
            fill="none"
            stroke="url(#film-beam)"
            strokeWidth="2.5"
          />
        </svg>
        {event.milestones.map((milestone, index) => {
          const status = index === current ? "current" : index < current ? "completed" : "upcoming";
          const statusLabel =
            status === "current" ? "Active Phase" : status === "completed" ? "Completed" : "Upcoming";
          const formatted = formatDate(milestone.date, event.timezone);
          return (
            <div
              className={"milestone " + status}
              key={milestone.label}
              aria-current={index === current ? "step" : undefined}
            >
              <span>{icons[index]}</span>
              <strong>{milestone.label}</strong>
              <time dateTime={milestone.date}>{formatted}</time>
              <div className="cin-milestone-tip" role="tooltip">
                <em>{statusLabel}</em>
                <strong>{milestone.label}</strong>
                <div>{formatted}</div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function HomeSectionReveal({ children }: { children: ReactNode }) {
  return <RevealOnScroll subtle>{children}</RevealOnScroll>;
}
