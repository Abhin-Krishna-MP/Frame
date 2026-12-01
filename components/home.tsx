import { ArrowRight, LockKeyhole } from "lucide-react";
import type { Challenge } from "@/lib/model";
import { artwork } from "@/lib/display";
import { HeroActions, RegistrationLink } from "./clock";
import {
  AwardsPreviewCard,
  ChallengeCardClient,
  HomeSectionReveal,
  PremierePreview
} from "./visual-effects";
import { TimelineSection } from "./event-timeline";
import { CinematicIntro } from "./cinematic-intro";
import { CinematicScene } from "./cinematic-scene";
import { AnimatedIcon, MagneticButton } from "./motion";
import { MultiverseChallengeSection } from "./multiverse-section";

export { artwork };

export function ChallengeCard({ challenge }: { challenge: Challenge }) {
  return <ChallengeCardClient challenge={challenge} />;
}

function Heading({ eyebrow, title, children }: { eyebrow: string; title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="section-heading">
      <p className="eyebrow">{eyebrow}</p>
      <h2>{title}</h2>
      {children && <div>{children}</div>}
    </div>
  );
}

export function Home({ challenges }: { challenges: Challenge[] }) {
  return (
    <div className="home-scenes">
      <section className="hero" aria-labelledby="hero-title">
        <CinematicIntro />
        <CinematicScene />
        <div className="hero-copy">
          <p className="eyebrow eyebrow-rule">A Cinematic Web Development Challenge</p>
          <h1 id="hero-title" tabIndex={-1}>Every Universe.<br /><em>A New Possibility.</em></h1>
          <p className="hero-summary">Choose a cinematic world. Solve its problem.<br />Build a web experience that brings it to life.</p>
          <div className="hero-buttons">
            <MagneticButton variant="gold" href="/challenges">
              <AnimatedIcon motion="right"><ArrowRight size={19} /></AnimatedIcon>
              Explore Challenges
            </MagneticButton>
            <RegistrationLink />
          </div>
        </div>
        <HeroActions />
      </section>
      <HomeSectionReveal>
        <MultiverseChallengeSection challenges={challenges} />
      </HomeSectionReveal>
      <HomeSectionReveal>
        <TimelineSection />
      </HomeSectionReveal>
      <HomeSectionReveal>
        <section className="showcase-section" aria-labelledby="showcase-title">
          <Heading eyebrow="The Showcase" title={<span id="showcase-title">Project Gallery</span>}>
            <p>Explore all submitted projects once the submission window closes.</p>
          </Heading>
          <div className="showcase-grid">
            <PremierePreview icon={<LockKeyhole aria-hidden="true" />} />
            <AwardsPreviewCard />
          </div>
        </section>
      </HomeSectionReveal>
    </div>
  );
}
