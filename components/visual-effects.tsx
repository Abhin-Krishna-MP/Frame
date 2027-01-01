"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Film } from "lucide-react";
import type { Challenge } from "@/lib/model";
import { artwork } from "@/lib/display";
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
        prefetch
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
      <Link href="/awards" prefetch style={{ position: "relative", zIndex: 3, display: "block", width: "100%" }}>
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
      data-character-pair={challenge.palette ? "true" : undefined}
      style={{ "--card-accent": theme.accentRgb } as React.CSSProperties}
      onClick={() => shared?.capture("challenge:" + challenge.slug, imgRef.current, "11px")}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={imgRef} src={artwork(challenge.art)} alt="" loading="lazy" />
      <div>
        <ChallengeTitle challenge={challenge} theme={theme} />
        <p>{challenge.summary}</p>
        {challenge.palette && <div className="character-card-swatches" aria-hidden="true">
          {challenge.palette.map((color, index) => <span key={index} style={{ backgroundColor: color }} />)}
        </div>}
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
      {challenges.some(item => item.custom) && challenges.some(item => !item.custom) && (
        <AnimatedTabIndicator
          className="cin-filter-pills"
          role="tablist"
          aria-label="Challenge filters"
          activeKey={filter}
        >
          {(
            [
              ["all", "All Challenges"],
              ["worlds", "Character Pairs"],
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

export function HomeSectionReveal({ children }: { children: ReactNode }) {
  return <RevealOnScroll subtle>{children}</RevealOnScroll>;
}
