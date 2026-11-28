import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, ArrowUpRight, ChevronLeft, Clapperboard, ExternalLink } from "lucide-react";
import { getActor } from "@/lib/auth";
import { publicChallenges, publicEvent, publicProject, publicProjects } from "@/lib/competition";
import { artwork, ChallengeCard } from "@/components/home";
import { AccountForm, Awards, Ceremony, Gallery, Tags, TrackView } from "@/components/public";

import { imageUrl, lines } from "@/lib/display";

type Props = { params: Promise<{ page: string[] }>; searchParams: Promise<{ next?: string }> };
const titles: Record<string, string> = { challenges: "Challenges", gallery: "The Premiere", awards: "Awards & Prizes", rules: "Competition Rules", faq: "Frequently Asked Questions", login: "Sign In", register: "Register Team" };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [section, name] = (await params).page;
  if (section === "challenges" && name) return { title: publicChallenges().find(challenge => challenge.slug === name)?.name || "Challenge" };
  if (section === "gallery" && name) return { title: publicProject(name)?.title || "Project Gallery" };
  return { title: titles[section] || "Page unavailable" };
}

export default async function PublicPage({ params, searchParams }: Props) {
  const [section, detail, extra] = (await params).page;
  if (extra) notFound();
  if (section === "login" || section === "register") {
    if (detail) notFound();
    const requested = (await searchParams).next || "/workspace";
    const next = /^\/workspace(?:\?[^\\]*|$)/.test(requested) ? requested : "/workspace";
    if (await getActor()) redirect(next);
    return <AccountForm register={section === "register"} next={next}/>;
  }
  if (section === "challenges") {
    const challenges = publicChallenges();
    if (detail) {
      const challenge = challenges.find(item => item.slug === detail);
      if (!challenge) notFound();
      return <div className="inner-page">
        <Link href="/challenges" className="text-link"><ChevronLeft size={16}/> All challenges</Link>
        <header className="detail-banner">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={artwork(challenge.art)} alt=""/><div><p className="eyebrow">The Challenges</p><h1>{challenge.name}</h1><p>{challenge.summary}</p>
          <Link href={"/workspace?section=submission&challenge=" + challenge.slug} className="button gold">Choose This Challenge <ArrowRight size={17}/></Link></div>
        </header>
        <div className="detail-body">
          <article className="panel prose"><h2>The Scenario</h2>{lines(challenge.scenario).map(value => <p key={value}>{value}</p>)}<h2>Objectives</h2><p>{challenge.objectives}</p></article>
          <article className="panel prose"><h2>Suggested Features</h2><p>{challenge.features}</p><h2>Functional Requirements</h2><p>{challenge.requirements}</p><Link href="/rules" className="text-link">Read competition guidelines <ArrowUpRight size={14}/></Link></article>
        </div>
      </div>;
    }
    return <div className="inner-page"><header className="page-heading"><p className="eyebrow">The Challenges</p><h1>Choose Your Universe.</h1><p>Pick a cinematic scenario and build a web experience that belongs in its world.</p></header>
      {challenges.length ? <div className="challenge-index">{challenges.map(challenge => <ChallengeCard key={challenge.slug} challenge={challenge}/>)}</div> :
        <p className="panel state-message"><Clapperboard/> The challenges are waiting to be revealed.</p>}
    </div>;
  }
  if (section === "gallery") {
    if (!detail) return <div className="inner-page"><Gallery initial={publicProjects()}/></div>;
    const project = publicProject(detail);
    if (!project) notFound();
    return <div className="inner-page"><TrackView id={project.id}/><Link href="/gallery" className="text-link"><ChevronLeft size={16}/> Back to the premiere</Link>
      <header className="page-heading"><p className="eyebrow">{project.universe} · {project.team}</p><h1>{project.title}</h1><Tags values={project.technologies}/>
        <div className="button-row"><a className="button gold" href={project.live} target="_blank" rel="noopener noreferrer">Launch Website <ExternalLink size={16}/></a>
        {project.repo && <a className="button secondary" href={project.repo} target="_blank" rel="noopener noreferrer">Source Repository <ExternalLink size={15}/></a>}
        {project.video && <a className="text-link" href={project.video} target="_blank" rel="noopener noreferrer">Watch Demo <ExternalLink size={15}/></a>}</div>
      </header>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="project-hero" src={imageUrl(project.thumbnail)} alt={project.title + " website screenshot"}/>
      <div className="detail-body"><article className="panel prose"><h2>The Solution</h2><p>{project.description}</p></article>
        {project.scenario && <article className="panel prose"><h2>The Scenario</h2><p>{project.scenario}</p></article>}</div>
      <div className="projects-grid">{project.screenshots.map((image, index) =>
        // eslint-disable-next-line @next/next/no-img-element
        <img key={image} className="project-hero" src={imageUrl(image)} alt={`${project.title} screenshot ${index + 2}`} loading="lazy"/>)}</div>
    </div>;
  }
  if (section === "awards" && (!detail || detail === "ceremony")) return <div className="inner-page">{detail ? <Ceremony/> : <Awards/>}</div>;
  if ((section === "rules" || section === "faq") && !detail) {
    const event = publicEvent();
    return <div className="inner-page"><header className="page-heading"><p className="eyebrow">Competition Guide</p><h1>{titles[section]}.</h1></header>
      {section === "rules" ? <article className="panel prose"><ol>{lines(event.rules).map((rule, index) => <li key={index}>{rule}</li>)}</ol></article> :
      <div className="faq-list">
        <details className="panel"><summary>How big can my team be?</summary><p>Teams include {event.minTeam}–{event.maxTeam} people, including the leader.</p></details>
        <details className="panel"><summary>Can I choose my own movie?</summary><p>Yes. Choose Custom Universe, then describe your movie or character, fictional scenario, and proposed solution.</p></details>
        <details className="panel"><summary>What do I need for a final submission?</summary><p>A project title, description, live URL and screenshot{event.requireRepo ? ", plus your source repository" : ""}. You can save a draft first.</p></details>
        <details className="panel"><summary>When can I see the other projects?</summary><p>Visit <Link href="/gallery">The Premiere</Link> for the configured release time.</p></details>
        <details className="panel"><summary>Can I make changes after submitting?</summary><p>You may submit a new revision before the deadline. A draft does not replace your final submission until you submit it.</p></details>
      </div>}
      {event.contact && <p className="contact">Questions? <a href={"mailto:" + event.contact}>{event.contact}</a></p>}
    </div>;
  }
  notFound();
}
