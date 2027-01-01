import { characterArtwork } from "./character-artwork";
import type { Challenge } from "./model";
import { artwork, colorRgb } from "./display";

export type ParticleKind = "sparks" | "rain" | "stars" | "shards" | "energy" | "embers";

export interface UniverseProp {
  src: string;
  alt: string;
  /** Positioned relative to the main portal container */
  className: string;
  depth: number;
}

export interface UniverseConfig {
  id: string;
  themeKey: string;
  genreLabel: string;
  accentColor: string;
  accentRgb: string;
  secondaryAccent: string;
  secondaryRgb: string;
  ambientColor: string;
  glowColor: string;
  portalShape: "sling-gold" | "crimson-blade" | "wormhole-ice" | "fractured-geo" | "arc-reactor" | "projector-aura";
  particleType: ParticleKind;
  animationProfile: "fog-mystery" | "rain-noir" | "orbital-cosmos" | "paradox-shift" | "tech-pulse" | "script-float";
  environmentSrc: string;
  portalArtSrc: string;
  selectorRestingSrc: string | null;
  selectorGlowSrc: string | null;
  props: UniverseProp[];
}

const UNIVERSE_BASE: Record<string, Omit<UniverseConfig, "id" | "portalArtSrc">> = {
  "sherlock-holmes": {
    themeKey: "sherlock-holmes",
    genreLabel: "MYSTERY",
    accentColor: "#ecc276",
    accentRgb: "236, 194, 118",
    secondaryAccent: "#d49448",
    secondaryRgb: "212, 148, 72",
    ambientColor: "rgba(218, 158, 74, 0.16)",
    glowColor: "rgba(245, 200, 120, 0.58)",
    portalShape: "sling-gold",
    particleType: "sparks",
    animationProfile: "fog-mystery",
    environmentSrc: "/images/universes/sherlock/environment.webp",
    selectorRestingSrc: "/images/multiverse/portals/sherlock-resting.webp",
    selectorGlowSrc: "/images/multiverse/portals/sherlock-glow.webp",
    props: [
      {
        src: "/images/universes/sherlock/newspaper.webp",
        alt: "",
        className: "mv-prop mv-prop--sherlock-paper",
        depth: 22
      },
      {
        src: "/images/universes/sherlock/evidence-map.webp",
        alt: "",
        className: "mv-prop mv-prop--sherlock-map",
        depth: 18
      },
      {
        src: "/images/universes/sherlock/magnifying-glass.webp",
        alt: "",
        className: "mv-prop mv-prop--sherlock-glass",
        depth: 28
      }
    ]
  },
  "john-wick": {
    themeKey: "john-wick",
    genreLabel: "ACTION",
    accentColor: "#e63e4a",
    accentRgb: "230, 62, 74",
    secondaryAccent: "#c8cdd6",
    secondaryRgb: "200, 205, 214",
    ambientColor: "rgba(196, 36, 48, 0.18)",
    glowColor: "rgba(228, 56, 68, 0.58)",
    portalShape: "crimson-blade",
    particleType: "rain",
    animationProfile: "rain-noir",
    environmentSrc: "/images/universes/john-wick/environment.webp",
    selectorRestingSrc: "/images/multiverse/portals/john-wick-resting.webp",
    selectorGlowSrc: "/images/multiverse/portals/john-wick-glow.webp",
    props: [
      {
        src: "/images/universes/john-wick/dossier.webp",
        alt: "",
        className: "mv-prop mv-prop--wick-dossier",
        depth: 22
      },
      {
        src: "/images/universes/john-wick/coin.webp",
        alt: "",
        className: "mv-prop mv-prop--wick-coin",
        depth: 28
      }
    ]
  },
  interstellar: {
    themeKey: "interstellar",
    genreLabel: "SCI-FI",
    accentColor: "#6ebeff",
    accentRgb: "110, 190, 255",
    secondaryAccent: "#eef6ff",
    secondaryRgb: "238, 246, 255",
    ambientColor: "rgba(76, 152, 246, 0.18)",
    glowColor: "rgba(128, 202, 255, 0.6)",
    portalShape: "wormhole-ice",
    particleType: "stars",
    animationProfile: "orbital-cosmos",
    environmentSrc: "/images/universes/interstellar/environment.webp",
    selectorRestingSrc: "/images/multiverse/portals/interstellar-resting.webp",
    selectorGlowSrc: "/images/multiverse/portals/interstellar-glow.webp",
    props: [
      {
        src: "/images/universes/interstellar/planet.webp",
        alt: "",
        className: "mv-prop mv-prop--interstellar-planet",
        depth: 24
      }
    ]
  },
  inception: {
    themeKey: "inception",
    genreLabel: "ARCHITECTURE",
    accentColor: "#8cd4f5",
    accentRgb: "140, 212, 245",
    secondaryAccent: "#d6ecff",
    secondaryRgb: "214, 236, 255",
    ambientColor: "rgba(104, 168, 214, 0.17)",
    glowColor: "rgba(148, 214, 246, 0.56)",
    portalShape: "fractured-geo",
    particleType: "shards",
    animationProfile: "paradox-shift",
    environmentSrc: "/images/universes/inception/environment.webp",
    selectorRestingSrc: "/images/multiverse/portals/inception-resting.webp",
    selectorGlowSrc: "/images/multiverse/portals/inception-glow.webp",
    props: [
      {
        src: "/images/universes/inception/totem.webp",
        alt: "",
        className: "mv-prop mv-prop--inception-totem",
        depth: 26
      },
      {
        src: "/images/universes/inception/shards.webp",
        alt: "",
        className: "mv-prop mv-prop--inception-shards",
        depth: 21
      }
    ]
  },
  "the-avengers": {
    themeKey: "the-avengers",
    genreLabel: "INITIATIVE",
    accentColor: "#856bff",
    accentRgb: "133, 107, 255",
    secondaryAccent: "#dce7f8",
    secondaryRgb: "220, 231, 248",
    ambientColor: "rgba(106, 92, 235, 0.19)",
    glowColor: "rgba(138, 120, 255, 0.58)",
    portalShape: "arc-reactor",
    particleType: "energy",
    animationProfile: "tech-pulse",
    environmentSrc: "/images/universes/avengers/environment.webp",
    selectorRestingSrc: "/images/multiverse/portals/avengers-resting.webp",
    selectorGlowSrc: "/images/multiverse/portals/avengers-glow.webp",
    props: [
      {
        src: "/images/universes/avengers/wing-shard.webp",
        alt: "",
        className: "mv-prop mv-prop--avengers-wing",
        depth: 22
      },
      {
        src: "/images/universes/avengers/hex-shard.webp",
        alt: "",
        className: "mv-prop mv-prop--avengers-hex",
        depth: 27
      }
    ]
  },
  "custom-universe": {
    themeKey: "custom-universe",
    genreLabel: "ORIGINAL",
    accentColor: "#f5d5a1",
    accentRgb: "245, 213, 161",
    secondaryAccent: "#d99848",
    secondaryRgb: "217, 152, 72",
    ambientColor: "rgba(232, 174, 88, 0.16)",
    glowColor: "rgba(246, 204, 128, 0.56)",
    portalShape: "projector-aura",
    particleType: "embers",
    animationProfile: "script-float",
    environmentSrc: "/images/universes/custom/environment.webp",
    selectorRestingSrc: "/images/multiverse/portals/custom-resting.webp",
    selectorGlowSrc: "/images/multiverse/portals/custom-glow.webp",
    props: [
      {
        src: "/images/universes/custom/scripts.webp",
        alt: "",
        className: "mv-prop mv-prop--custom-scripts",
        depth: 22
      },
      {
        src: "/images/universes/custom/film-frame.webp",
        alt: "",
        className: "mv-prop mv-prop--custom-frame",
        depth: 27
      }
    ]
  }
};

const pairArtwork: ReadonlySet<string> = new Set(Object.values(characterArtwork));

const ART_FALLBACK_KEY: Record<string, keyof typeof UNIVERSE_BASE> = {
  sherlock: "sherlock-holmes",
  wick: "john-wick",
  interstellar: "interstellar",
  inception: "inception",
  avengers: "the-avengers",
  custom: "custom-universe"
};

export function resolveUniverse(challenge: Challenge): UniverseConfig {
  if (challenge.palette) {
    const [accentColor, secondaryAccent] = challenge.palette;
    const accentRgb = colorRgb(accentColor);
    const portalArtSrc = artwork(challenge.art);
    return {
      id: challenge.slug,
      themeKey: challenge.slug,
      genreLabel: challenge.summary.split(" · ")[0].toUpperCase(),
      accentColor,
      accentRgb,
      secondaryAccent,
      secondaryRgb: colorRgb(secondaryAccent),
      ambientColor: `rgba(${accentRgb}, 0.18)`,
      glowColor: `rgba(${accentRgb}, 0.58)`,
      portalShape: "projector-aura",
      particleType: "embers",
      animationProfile: "script-float",
      environmentSrc: pairArtwork.has(challenge.art) ? `/images/character-scenes/${challenge.art}.webp` : portalArtSrc,
      portalArtSrc,
      selectorRestingSrc: null,
      selectorGlowSrc: null,
      props: []
    };
  }

  const matched =
    UNIVERSE_BASE[challenge.slug] ??
    UNIVERSE_BASE[ART_FALLBACK_KEY[challenge.art]] ??
    (challenge.custom ? UNIVERSE_BASE["custom-universe"] : null);

  if (matched) {
    return {
      ...matched,
      id: challenge.slug,
      portalArtSrc: artwork(challenge.art)
    };
  }

  return {
    id: challenge.slug,
    themeKey: "default",
    genreLabel: "FEATURED",
    accentColor: "#ecc280",
    accentRgb: "236, 194, 128",
    secondaryAccent: "#f4f1ed",
    secondaryRgb: "244, 241, 237",
    ambientColor: "rgba(228, 176, 98, 0.15)",
    glowColor: "rgba(236, 194, 128, 0.5)",
    portalShape: "projector-aura",
    particleType: "embers",
    animationProfile: "script-float",
    environmentSrc: "/images/universes/custom/environment.webp",
    portalArtSrc: artwork(challenge.art),
    selectorRestingSrc: null,
    selectorGlowSrc: null,
    props: [
      {
        src: "/images/universes/custom/film-frame.webp",
        alt: "",
        className: "mv-prop mv-prop--custom-frame",
        depth: 22
      }
    ]
  };
}
