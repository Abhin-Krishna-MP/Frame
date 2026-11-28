import Link from "next/link";
import { ArrowRight, ArrowUpRight, Clapperboard, CodeXml, LockKeyhole, SquarePen, Trophy, Upload, UsersRound } from "lucide-react";
import type { Challenge, PublicEvent } from "@/lib/model";
import { formatDate } from "@/lib/display";
import { HeroActions, RegistrationLink } from "./clock";
import { PremierePreview } from "./visual-effects";
import { CinematicIntro } from "./cinematic-intro";
import { CinematicScene } from "./cinematic-scene";

export const artwork = (value: string) => value.startsWith("/") ? value : `/art/${value}.webp`;

export function ChallengeCard({ challenge }: { challenge: Challenge }) {
  return <Link className="challenge-card" href={`/challenges/${challenge.slug}`}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={artwork(challenge.art)} alt="" loading="lazy"/>
    <div><h3>{challenge.name}</h3><p>{challenge.summary}</p></div><ArrowUpRight className="card-arrow" size={16} aria-hidden="true"/>
  </Link>;
}
function Heading({ eyebrow, title, children }: { eyebrow: string; title: React.ReactNode; children?: React.ReactNode }) {
  return <div className="section-heading"><p className="eyebrow">{eyebrow}</p><h2>{title}</h2>{children && <div>{children}</div>}</div>;
}
const timelineIcons = [Clapperboard, SquarePen, CodeXml, Upload, UsersRound, Trophy];
function Timeline({ event }: { event: PublicEvent }) {
  const active = event.milestones.findIndex(milestone => milestone.date > event.now) - 1;
  const current = event.milestones.every(milestone => milestone.date <= event.now) ? event.milestones.length - 1 : active;
  return <section className="home-row timeline-section" aria-label="Event timeline">
    <Heading eyebrow="The Roadmap" title="Event Timeline"/>
    <div className="timeline">
      <svg className="film-path" viewBox="0 0 1200 70" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="film-metal"><stop stopColor="#25272b" stopOpacity="0"/><stop offset=".15" stopColor="#806142"/><stop offset=".32" stopColor="#c5a87f"/><stop offset=".47" stopColor="#534939"/><stop offset=".62" stopColor="#e3a867"/><stop offset=".81" stopColor="#b89a72"/><stop offset="1" stopColor="#29211d" stopOpacity="0"/></linearGradient></defs>
        <path d="M0 49C78 48 99 8 161 15S267 57 324 42 404 4 477 14 565 50 634 43 708 17 767 13 862 37 918 30 1000 4 1053 15 1135 48 1200 43" fill="none" stroke="url(#film-metal)" strokeWidth="10"/>
        <path d="M0 49C78 48 99 8 161 15S267 57 324 42 404 4 477 14 565 50 634 43 708 17 767 13 862 37 918 30 1000 4 1053 15 1135 48 1200 43" fill="none" stroke="#12171d" strokeWidth="6" strokeDasharray="11 3"/>
      </svg>
      {event.milestones.map((milestone, index) => {
        const Icon = timelineIcons[index];
        return <div className={"milestone " + (index === current ? "current" : index < current ? "completed" : "upcoming")} key={milestone.label} aria-current={index === current ? "step" : undefined}>
          <span><Icon size={24}/></span><strong>{milestone.label}</strong><time dateTime={milestone.date}>{formatDate(milestone.date, event.timezone)}</time>
        </div>;
      })}
    </div>
  </section>;
}
export function Home({ challenges, event }: { challenges: Challenge[]; event: PublicEvent }) {
  return <>
    <section className="hero" aria-labelledby="hero-title">
      <CinematicIntro/>
      <CinematicScene/>
      <div className="hero-copy">
        <p className="eyebrow eyebrow-rule">A Cinematic Web Development Challenge</p>
        <h1 id="hero-title" tabIndex={-1}>Every Universe.<br/><em>A New Possibility.</em></h1>
        <p className="hero-summary">Choose a cinematic world. Solve its problem.<br/>Build a web experience that brings it to life.</p>
        <div className="hero-buttons"><Link href="/challenges" className="button gold"><ArrowRight size={19}/>Explore Challenges</Link><RegistrationLink/></div>
      </div>
      <HeroActions/>
    </section>
    <section className="home-row challenge-section" aria-labelledby="choose-title">
      <Heading eyebrow="The Challenges" title={<span id="choose-title">Choose Your<br/> Universe</span>}><p>Pick a movie-inspired problem statement and build a functional web solution within its universe.</p><span className="gold-line"/></Heading>
      {challenges.length ? <div className="challenge-track">{challenges.map(challenge => <ChallengeCard key={challenge.slug} challenge={challenge}/>)}</div> : <p className="state-message">The challenges will be revealed here when the competition opens.</p>}
    </section>
    <Timeline event={event}/>
    <section className="home-row showcase-section" aria-labelledby="showcase-title">
      <Heading eyebrow="The Showcase" title={<span id="showcase-title">Project Gallery</span>}><p>Explore all submitted projects once the submission window closes.</p></Heading>
      <div className="showcase-grid">
        <PremierePreview icon={<LockKeyhole aria-hidden="true"/>}/>
        <Link className="awards-preview" href="/awards">
          <div><p className="eyebrow">The Final Act</p><h2>Awards &amp; Prizes</h2><p>Celebrating creativity, innovation<br/>and outstanding solutions.</p><span className="button outlined">View Prizes &amp; Awards <ArrowRight size={16}/></span></div>
        </Link>
      </div>
    </section>
  </>;
}
