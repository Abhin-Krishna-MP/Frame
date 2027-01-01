import type { Challenge, Event } from "./model";

import { characterMission, characterPairings, characterPlotTwist } from "./character-pairings";
import { challengeSchema } from "./model";

export const defaultPrizePool = 1500;

export const legacyChallengeSlugs = ["sherlock-holmes", "john-wick", "interstellar", "inception", "the-avengers", "custom-universe"];
const previousOpeningRule = "Build an original web experience that solves the selected fictional problem.";
export const characterOpeningRule = "Build an original, functional website inspired by your selected character pairing’s personality. You decide what the website does.";

export function updateChallengeRules(rules: string) {
  return rules.replace(previousOpeningRule, characterOpeningRule);
}

export const challenges: Challenge[] = characterPairings.map((pairing, order) => challengeSchema.parse({
  slug: pairing.slug,
  name: pairing.name,
  shortName: pairing.shortName,
  summary: pairing.tagline,
  scenario: pairing.personality,
  objectives: characterMission,
  features: "Use this palette as a starting point. You can interpret the characters in your own way.",
  requirements: characterPlotTwist,
  art: pairing.slug,
  palette: pairing.palette,
  order,
  hidden: false,
  custom: false
}));

export function defaultEvent(): Event {
  const demo = process.env.NODE_ENV !== "production" || process.env.FRAME_SEED_MODE === "demo";
  const now = Date.now();
  const hours = (offset: number) => new Date(now + offset * 3600000).toISOString();
  return {
    name: "FRAME", timezone: "Asia/Kolkata", registrationOpen: hours(-48), registrationClose: hours(36),
    revealAt: hours(-24), developmentAt: hours(-18), submissionOpen: hours(-12), deadline: hours(62),
    galleryAt: hours(62), judgingAt: hours(65), judgingClose: hours(110), resultsAt: hours(120),
    registration: demo, challengesPublished: demo, submissionsEnabled: demo, galleryEnabled: false, resultsPublished: false,
    minTeam: 1, maxTeam: 5, requireRepo: true, contact: "",
    rules: characterOpeningRule + "\nUse assets you own or have a licence to share.\nSubmit a working website and a screenshot before the server deadline.\nOne final project per team. You can submit a new revision until the deadline.\nKeep confidential access details in the judge-only field.",
    awards: [{ key: "winner", label: "Grand Winner", amount: 0 }, { key: "first", label: "First Runner-Up", amount: 0 }, { key: "second", label: "Second Runner-Up", amount: 0 }],
    criteria: [{ key: "creativity", label: "Creativity", max: 25 }, { key: "functionality", label: "Functionality", max: 30 }, { key: "design", label: "UI/UX design", max: 25 }, { key: "problem-solving", label: "Problem-solving", max: 20 }]
  };
}
