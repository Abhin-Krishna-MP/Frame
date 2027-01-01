import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowUpRight, ChevronLeft, Clapperboard, ExternalLink } from "lucide-react";
import { characterPairings } from "@/lib/character-pairings";
import { getActor } from "@/lib/auth";
import { publicChallenges, publicEvent, publicGallery, publicProject } from "@/lib/competition";
import { AccountForm, Awards, Ceremony, CompetitionGuide, Gallery, Tags, TrackView } from "@/components/public";
import { ChallengeDirectory } from "@/components/visual-effects";
import { UniverseDetailBanner } from "@/components/multiverse-section";
import { AnimatedIcon, CinematicButton, MagneticButton, ReactiveSpotlight, RevealOnScroll, SharedHeroTarget } from "@/components/motion";
import { imageUrl, lines } from "@/lib/display";

type Props = { params: Promise<{ page: string[] }>; searchParams: Promise<{ next?: string }> };
const titles: Record<string, string> = { challenges: "Challenges", gallery: "The Premiere", awards: "Awards & Prizes", rules: "Competition Rules", faq: "Frequently Asked Questions", login: "Sign In", register: "Register Team" };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [section, name] = (await params).page;
  if (section === "challenges" && name) return { title: (await publicChallenges()).find(challenge => challenge.slug === name)?.name || "Challenge" };
  if (section === "gallery" && name) return { title: (await publicProject(name))?.title || "Project Gallery" };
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
    const challenges = await publicChallenges();
    if (detail) {
      const challengeIndex = challenges.findIndex(item => item.slug === detail);
      const challenge = challengeIndex >= 0 ? challenges[challengeIndex] : undefined;
      if (!challenge) notFound();
      const pairing = characterPairings.find(item => item.slug === challenge.slug);
      return <div className="inner-page">
        <UniverseDetailBanner challenge={challenge} sceneNumber={challengeIndex + 1} />
        {pairing && <RevealOnScroll>
          <section className="character-lineup" aria-labelledby="character-lineup-heading">
            <h2 id="character-lineup-heading">Meet the Characters</h2>
            <div className="character-profiles">
              {pairing.characters.map(character => <article
                key={character.portrait}
                className="character-profile"
                data-effect={character.effect}
                style={{ "--portrait-accent": character.accent } as CSSProperties}
              >
                <div className="character-profile-art">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/images/characters/${character.portrait}`} alt={`Portrait of ${character.name}`}
                    loading="lazy" decoding="async" style={{ objectPosition: character.position }} />
                </div>
                <div className="character-profile-copy">
                  <p className="character-role">{character.role}</p>
                  <h3>{character.name}</h3>
                  <p className="character-work">{character.work}</p>
                  <p className="character-traits">{character.traits}</p>
                </div>
              </article>)}
            </div>
          </section>
        </RevealOnScroll>}
        <RevealOnScroll>
          {challenge.palette ? <div className="detail-body character-detail">
            <ReactiveSpotlight as="article" intensity="subtle" border={["cursor"]} className="panel prose">
              <h2>Your character’s personality</h2>
              <p>{challenge.scenario}</p>
              <h2>Your design inspiration</h2>
              <ul className="character-palette" aria-label="Suggested colours">
                {challenge.palette.map((color, index) => <li key={index}>
                  <span className="character-swatch" style={{ backgroundColor: color }} aria-hidden="true" />
                  <code>{color}</code>
                </li>)}
              </ul>
              <p>{challenge.features}</p>
            </ReactiveSpotlight>
            <ReactiveSpotlight as="article" intensity="subtle" border={["cursor"]} className="panel prose">
              <h2>Your mission</h2>
              <p>{challenge.objectives}</p>
              <p className="character-twist"><strong>{challenge.requirements}</strong></p>
              <Link href="/rules" className="text-link">Read competition guidelines <AnimatedIcon motion="diag"><ArrowUpRight size={14}/></AnimatedIcon></Link>
            </ReactiveSpotlight>
          </div> : <div className="detail-body">
            <ReactiveSpotlight as="article" intensity="subtle" border={["cursor"]} className="panel prose">
              <h2>The Scenario</h2>{lines(challenge.scenario).map(value => <p key={value}>{value}</p>)}
              <h2>Objectives</h2><p>{challenge.objectives}</p>
            </ReactiveSpotlight>
            <ReactiveSpotlight as="article" intensity="subtle" border={["cursor"]} className="panel prose">
              <h2>Suggested Features</h2><p>{challenge.features}</p>
              <h2>Functional Requirements</h2><p>{challenge.requirements}</p>
              <Link href="/rules" className="text-link">Read competition guidelines <AnimatedIcon motion="diag"><ArrowUpRight size={14}/></AnimatedIcon></Link>
            </ReactiveSpotlight>
          </div>}
        </RevealOnScroll>
      </div>;
    }
    return <div className="inner-page"><header className="page-heading"><p className="eyebrow">The Challenges</p><h1>Meet the Character Pairs.</h1><p>After registration, your team leader spins once to draw the pair that will inspire your website.</p></header>
      {challenges.length ? <ChallengeDirectory challenges={challenges}/> :
        <p className="panel state-message"><Clapperboard/> The challenges are waiting to be revealed.</p>}
    </div>;
  }
  if (section === "gallery") {
    if (!detail) {
      const event = await publicEvent();
      const gallery = event.galleryOpen ? await publicGallery() : { open: false, projects: [] };
      return <div className="inner-page"><Gallery initial={gallery}/></div>;
    }
    const project = await publicProject(detail);
    if (!project) notFound();
    return <div className="inner-page"><TrackView id={project.id}/><Link href="/gallery" className="text-link"><AnimatedIcon motion="left"><ChevronLeft size={16}/></AnimatedIcon> Back to the premiere</Link>
      <header className="page-heading"><p className="eyebrow">{project.universe} · {project.team}</p><h1>{project.title}</h1><Tags values={project.technologies}/>
        <div className="button-row">
          <MagneticButton variant="gold" href={project.live} target="_blank" rel="noopener noreferrer">
            Launch Website <AnimatedIcon motion="diag"><ExternalLink size={16}/></AnimatedIcon>
          </MagneticButton>
          {project.repo && (
            <CinematicButton variant="secondary" href={project.repo} target="_blank" rel="noopener noreferrer">
              GitHub Repository <AnimatedIcon motion="diag"><ExternalLink size={15}/></AnimatedIcon>
            </CinematicButton>
          )}
          {project.video && (
            <a className="text-link" href={project.video} target="_blank" rel="noopener noreferrer">
              Watch Demo <AnimatedIcon motion="diag"><ExternalLink size={15}/></AnimatedIcon>
            </a>
          )}
        </div>
      </header>
      <SharedHeroTarget transitionKey={"project:" + project.id}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="project-hero" src={imageUrl(project.thumbnail)} alt={project.title + " website screenshot"}/>
      </SharedHeroTarget>
      <RevealOnScroll>
        <div className="detail-body">
          <ReactiveSpotlight as="article" intensity="subtle" border={["cursor"]} className="panel prose">
            <h2>The Solution</h2><p>{project.description}</p>
            {project.commit && <p>Submitted commit <code>{project.commit}</code></p>}
          </ReactiveSpotlight>
          {project.scenario && (
            <ReactiveSpotlight as="article" intensity="subtle" border={["cursor"]} className="panel prose">
              <h2>The Scenario</h2><p>{project.scenario}</p>
            </ReactiveSpotlight>
          )}
        </div>
      </RevealOnScroll>
      {!!project.screenshots.length && <section className="panel prose project-screenshots" aria-labelledby="project-screenshots">
        <h2 id="project-screenshots">Additional screenshots</h2>
        <div className="admin-submission-images">
          {project.screenshots.map((id, index) => <a key={id} href={imageUrl(id)} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageUrl(id)} alt={`Project screenshot ${index + 1}`} loading="lazy" decoding="async"/>
          </a>)}
        </div>
      </section>}
    </div>;
  }
  if (section === "awards" && (!detail || detail === "ceremony")) return <div className="inner-page">{detail ? <Ceremony/> : <Awards/>}</div>;
  if ((section === "rules" || section === "faq") && !detail) {
    return <CompetitionGuide section={section === "rules" ? "rules" : "faq"} title={titles[section]}/>;
  }
  notFound();
}
