"use client";

import type { Challenge } from "@/lib/model";
import { colorRgb } from "@/lib/display";

export type ChallengeThemeId =
  | "sherlock-holmes"
  | "john-wick"
  | "interstellar"
  | "inception"
  | "the-avengers"
  | "custom-universe"
  | "default";

export type ChallengeTitleComposition =
  | "victorian-two-line"
  | "condensed-blade"
  | "starlight-spaced"
  | "architectural-fold"
  | "metallic-heroic"
  | "editorial-dual"
  | "cinematic-default"
  | "character-pair";

export interface ChallengeThemeConfig {
  id: string;
  genreLabel: string;
  fontFamily: string;
  fontWeight: number;
  letterSpacing: string;
  composition: ChallengeTitleComposition;
  /** RGB triplet for CSS variables (e.g. "218, 178, 108") */
  accentRgb: string;
  accentHex: string;
  hoverSweep:
    | "antique-gold"
    | "crimson-slash"
    | "starlight-ray"
    | "paradox-shift"
    | "steel-beam"
    | "projector-sparkle"
    | "warm-gold";
  motionProfile: "engraved" | "razor" | "orbital" | "parallax-echo" | "bevel-shine" | "projector";
}

const THEMES: Record<ChallengeThemeId, ChallengeThemeConfig> = {
  "sherlock-holmes": {
    id: "sherlock-holmes",
    genreLabel: "Mystery · 1895",
    fontFamily: "var(--serif)",
    fontWeight: 620,
    letterSpacing: "0.14em",
    composition: "victorian-two-line",
    accentRgb: "218, 178, 108",
    accentHex: "#e4c488",
    hoverSweep: "antique-gold",
    motionProfile: "engraved"
  },
  "john-wick": {
    id: "john-wick",
    genreLabel: "Action · Continental",
    fontFamily: "var(--sans)",
    fontWeight: 860,
    letterSpacing: "0.03em",
    composition: "condensed-blade",
    accentRgb: "204, 52, 62",
    accentHex: "#df4852",
    hoverSweep: "crimson-slash",
    motionProfile: "razor"
  },
  interstellar: {
    id: "interstellar",
    genreLabel: "Sci-Fi · Endurance",
    fontFamily: "var(--sans)",
    fontWeight: 250,
    letterSpacing: "0.22em",
    composition: "starlight-spaced",
    accentRgb: "152, 204, 248",
    accentHex: "#bce0ff",
    hoverSweep: "starlight-ray",
    motionProfile: "orbital"
  },
  inception: {
    id: "inception",
    genreLabel: "Architecture · Paradox",
    fontFamily: "var(--sans)",
    fontWeight: 820,
    letterSpacing: "0.15em",
    composition: "architectural-fold",
    accentRgb: "138, 176, 218",
    accentHex: "#9fc4eb",
    hoverSweep: "paradox-shift",
    motionProfile: "parallax-echo"
  },
  "the-avengers": {
    id: "the-avengers",
    genreLabel: "Initiative · Global",
    fontFamily: "var(--sans)",
    fontWeight: 840,
    letterSpacing: "0.08em",
    composition: "metallic-heroic",
    accentRgb: "126, 182, 240",
    accentHex: "#9ac9fa",
    hoverSweep: "steel-beam",
    motionProfile: "bevel-shine"
  },
  "custom-universe": {
    id: "custom-universe",
    genreLabel: "Original · Any World",
    fontFamily: "var(--serif)",
    fontWeight: 600,
    letterSpacing: "0.08em",
    composition: "editorial-dual",
    accentRgb: "236, 194, 128",
    accentHex: "#f5d5a1",
    hoverSweep: "projector-sparkle",
    motionProfile: "projector"
  },
  default: {
    id: "default",
    genreLabel: "Featured Challenge",
    fontFamily: "var(--serif)",
    fontWeight: 600,
    letterSpacing: "0.04em",
    composition: "cinematic-default",
    accentRgb: "232, 188, 120",
    accentHex: "#f2d29b",
    hoverSweep: "warm-gold",
    motionProfile: "engraved"
  }
};

const ART_TO_THEME: Record<string, ChallengeThemeId> = {
  sherlock: "sherlock-holmes",
  wick: "john-wick",
  interstellar: "interstellar",
  inception: "inception",
  avengers: "the-avengers",
  custom: "custom-universe"
};

export function resolveChallengeTheme(challenge: Challenge): ChallengeThemeConfig {
  if (challenge.palette) {
    const accentHex = challenge.palette[0];
    return {
      ...THEMES.default,
      id: challenge.slug,
      genreLabel: "",
      composition: "character-pair",
      letterSpacing: "-0.025em",
      accentHex,
      accentRgb: colorRgb(accentHex)
    };
  }
  if (Object.hasOwn(THEMES, challenge.slug)) {
    return THEMES[challenge.slug as ChallengeThemeId];
  }
  if (Object.hasOwn(ART_TO_THEME, challenge.art)) {
    return THEMES[ART_TO_THEME[challenge.art]];
  }
  if (challenge.custom) {
    return THEMES["custom-universe"];
  }
  return THEMES.default;
}

function splitWords(name: string): [string, string] | null {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return null;
  if (parts.length === 2) return [parts[0], parts[1]];
  return [parts[0], parts.slice(1).join(" ")];
}

function Ornament({ theme }: { theme: ChallengeThemeConfig }) {
  if (theme.id === "sherlock-holmes") {
    return (
      <svg className="ct-ornament ct-ornament--victorian" viewBox="0 0 120 10" aria-hidden="true">
        <line x1="0" y1="5" x2="48" y2="5" stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.55" />
        <polygon points="60,1.5 64.5,5 60,8.5 55.5,5" fill="none" stroke="currentColor" strokeWidth="0.9" />
        <circle cx="60" cy="5" r="1.1" fill="currentColor" />
        <line x1="72" y1="5" x2="120" y2="5" stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.55" />
      </svg>
    );
  }
  if (theme.id === "john-wick") {
    return (
      <svg className="ct-ornament ct-ornament--wick" viewBox="0 0 120 6" aria-hidden="true">
        <line x1="0" y1="3" x2="54" y2="3" stroke="currentColor" strokeWidth="1.5" />
        <polygon points="57,0.5 63,3 57,5.5" fill="currentColor" />
        <line x1="68" y1="3" x2="120" y2="3" stroke="currentColor" strokeWidth="0.6" strokeOpacity="0.35" />
      </svg>
    );
  }
  if (theme.id === "interstellar") {
    return (
      <svg className="ct-ornament ct-ornament--orbital" viewBox="0 0 120 12" aria-hidden="true">
        <path d="M4 9 Q60 1 116 9" fill="none" stroke="currentColor" strokeWidth="0.75" strokeOpacity="0.52" />
        <circle cx="60" cy="4.2" r="1.4" fill="currentColor" />
      </svg>
    );
  }
  if (theme.id === "inception") {
    return (
      <svg className="ct-ornament ct-ornament--inception" viewBox="0 0 120 8" aria-hidden="true">
        <path d="M0 6 H38 V2 H82 V6 H120" fill="none" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.65" />
        <line x1="44" y1="6" x2="76" y2="6" stroke="#c8444e" strokeWidth="1.1" />
      </svg>
    );
  }
  if (theme.id === "the-avengers") {
    return (
      <svg className="ct-ornament ct-ornament--avengers" viewBox="0 0 120 8" aria-hidden="true">
        <path d="M0 5 H46 L52 1.5 L58 6.5 L64 5 H120" fill="none" stroke="currentColor" strokeWidth="1" strokeOpacity="0.6" />
      </svg>
    );
  }
  if (theme.id === "custom-universe") {
    return (
      <svg className="ct-ornament ct-ornament--custom" viewBox="0 0 120 12" aria-hidden="true">
        <line x1="0" y1="6" x2="49" y2="6" stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.5" />
        <path d="M60 0.8 L61.6 4.4 L65.2 6 L61.6 7.6 L60 11.2 L58.4 7.6 L54.8 6 L58.4 4.4 Z" fill="currentColor" />
        <line x1="71" y1="6" x2="120" y2="6" stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.5" />
      </svg>
    );
  }
  return (
    <svg className="ct-ornament ct-ornament--default" viewBox="0 0 100 4" aria-hidden="true">
      <line x1="0" y1="2" x2="42" y2="2" stroke="currentColor" strokeWidth="1" strokeOpacity="0.65" />
    </svg>
  );
}

export function ChallengeTitle({
  challenge,
  theme,
  headingLevel = "h3"
}: {
  challenge: Challenge;
  theme: ChallengeThemeConfig;
  headingLevel?: "h1" | "h3";
}) {
  const pair = splitWords(challenge.name);
  const [firstCharacter, secondCharacter] = challenge.name.split(" × ");
  const HeadingTag = headingLevel;

  return (
    <div className={`ct-lockup ct-lockup--${theme.id} ct-comp--${theme.composition}`}>
      {theme.genreLabel && <span className="ct-genre">{theme.genreLabel}</span>}
      <div className="ct-title-stage">
        <HeadingTag
          className="ct-heading"
          data-text={challenge.name}
          style={{
            fontFamily: theme.fontFamily,
            fontWeight: theme.fontWeight,
            letterSpacing: theme.letterSpacing
          }}
        >
          {theme.composition === "character-pair" && secondCharacter ? (
            <>
              <span className="ct-line ct-character-first">{firstCharacter}</span>{" "}
              <span className="ct-line ct-character-second"><small>×</small> {secondCharacter}</span>
            </>
          ) : theme.composition === "victorian-two-line" && pair ? (
            <>
              <span className="ct-line ct-line--top">{pair[0]}</span>{" "}
              <span className="ct-line ct-line--main">{pair[1]}</span>
            </>
          ) : theme.composition === "condensed-blade" && pair ? (
            <>
              <span className="ct-line ct-line--kicker">{pair[0]}</span>{" "}
              <span className="ct-line ct-line--blade">{pair[1]}</span>
            </>
          ) : theme.composition === "metallic-heroic" && pair ? (
            <>
              <span className="ct-line ct-line--prefix">{pair[0]}</span>{" "}
              <span className="ct-line ct-line--hero">{pair[1]}</span>
            </>
          ) : theme.composition === "editorial-dual" && pair ? (
            <>
              <span className="ct-line ct-line--script">{pair[0]}</span>{" "}
              <span className="ct-line ct-line--caps">{pair[1]}</span>
            </>
          ) : (
            <span className="ct-line ct-line--single">{challenge.name}</span>
          )}
        </HeadingTag>
        {theme.id === "custom-universe" && (
          <span className="ct-sparkles" aria-hidden="true">
            <i />
            <i />
          </span>
        )}
      </div>
      <Ornament theme={theme} />
    </div>
  );
}
