import type { Challenge, Event } from "./model";

const worlds = [
  ["sherlock-holmes", "Sherlock Holmes", "Build a detective investigation platform to solve a mystery.", "sherlock",
    "A priceless manuscript has vanished from a locked reading room. Witness accounts conflict and the last person to see it has disappeared.",
    "Help a detective organise the evidence and identify contradictions.", "A clue board, a witness timeline, and searchable case notes.", "Present evidence, allow connections between clues, and preserve the investigator’s progress."],
  ["john-wick", "John Wick", "Create a mission-tracking dashboard for a fictional action universe.", "wick",
    "The Continental’s archive has lost track of its fictional story missions and characters.",
    "Give a story coordinator a clear overview of active assignments.", "Status filters, narrative briefs, and fictional character profiles.", "Create and update fictional assignments, show their status, and preserve an activity history."],
  ["interstellar", "Interstellar", "Design a mission planning and analysis system for a space expedition.", "interstellar",
    "An expedition must compare candidate worlds while the crew has limited supplies and each landing carries a different time cost.",
    "Make exploration trade-offs legible to the crew.", "Planet comparisons, mission schedules, and a resource simulator.", "Record mission plans and compare outcomes across at least two destinations."],
  ["inception", "Inception", "Build a dream design and simulation platform.", "inception",
    "An architect needs to design a dream within a dream without losing track of how the levels connect.",
    "Make nested dream structures intuitive to design and navigate.", "A visual editor, nested level navigation, and a timeline.", "Create, edit, and navigate multiple interconnected dream levels."],
  ["the-avengers", "The Avengers", "Create a threat intelligence system to track global risks.", "avengers",
    "A fictional response team needs to coordinate across cities as mysterious environmental anomalies appear.",
    "Help coordinators prioritise incidents and dispatch the right fictional team.", "An incident map, hero availability, and severity filters.", "Record incidents, track their status, and support assignment to fictional teams."],
  ["custom-universe", "Custom Universe", "Have a favourite movie or character? Create your own scenario.", "custom",
    "Pick a movie, character, or fictional world and identify a problem somebody in that world would actually need to solve.",
    "Translate your scenario into a meaningful web experience.", "Choose interactions that belong to your world and serve your chosen audience.", "Explain your scenario and deliver a working web experience that addresses it."]
] as const;

export const challenges: Challenge[] = worlds.map(([slug, name, summary, art, scenario, objectives, features, requirements], order) =>
  ({ slug, name, summary, art, scenario, objectives, features, requirements, order, hidden: false, custom: art === "custom" }));

export function defaultEvent(): Event {
  const demo = process.env.NODE_ENV !== "production" || process.env.FRAME_SEED_MODE === "demo";
  const now = Date.now();
  const hours = (offset: number) => new Date(now + offset * 3600000).toISOString();
  return {
    name: "FRAME", timezone: "Asia/Kolkata", registrationOpen: hours(-48), registrationClose: hours(36),
    revealAt: hours(-24), developmentAt: hours(-18), submissionOpen: hours(-12), deadline: hours(62),
    galleryAt: hours(62), judgingAt: hours(65), judgingClose: hours(110), resultsAt: hours(120),
    registration: demo, challengesPublished: demo, submissionsEnabled: demo, galleryEnabled: demo, resultsPublished: false,
    minTeam: 1, maxTeam: 5, requireRepo: false, contact: "",
    rules: "Build an original web experience that solves the selected fictional problem.\nUse assets you own or have a licence to share.\nSubmit a working website and a screenshot before the server deadline.\nOne final project per team. You can submit a new revision until the deadline.\nKeep confidential access details in the judge-only field.",
    awards: [{ key: "winner", label: "Grand Winner", amount: 0 }, { key: "first", label: "First Runner-Up", amount: 0 }, { key: "second", label: "Second Runner-Up", amount: 0 }],
    criteria: [{ key: "creativity", label: "Creativity", max: 25 }, { key: "functionality", label: "Functionality", max: 30 }, { key: "design", label: "UI/UX design", max: 25 }, { key: "problem-solving", label: "Problem-solving", max: 20 }]
  };
}
