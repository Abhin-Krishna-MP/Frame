"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, CircleAlert, Clapperboard, Expand, LockKeyhole, Search, Trophy, Volume2, VolumeX } from "lucide-react";
import { type Award, type PublicProject } from "@/lib/model";
import { imageUrl, lines, money, formatDate } from "@/lib/display";
import { useEvent } from "./shell";
import { Clock } from "./clock";
import { readTeamMembers, TeamMembers } from "./team-members";
import {
  AnimatedCheck,
  AnimatedIcon,
  AnimatedTabIndicator,
  CinematicButton,
  MagneticButton,
  PerspectiveCard,
  ReactiveSpotlight,
  RevealOnScroll,
  useSharedTransition
} from "./motion";

export async function api<T = Record<string, never>>(action: string, data?: unknown): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 25_000);
  try {
    const options: RequestInit = { cache: "no-store", signal: controller.signal };
    if (data !== undefined) {
      options.method = "POST";
      options.headers = { "Content-Type": "application/json" };
      options.body = JSON.stringify(data);
    }
    const response = await fetch("/api/" + action, options);
    const body = await response.json().catch(() => null);
    if (controller.signal.aborted) throw new Error("Request timed out.");
    if (!response.ok) throw new Error(body?.error || "The request could not be completed.");
    if (body === null) throw new Error("FRAME received an invalid response. Try again.");
    return body;
  } catch (error) {
    if (controller.signal.aborted) throw new Error("FRAME took too long to respond. Try again.");
    throw error;
  } finally {
    window.clearTimeout(timer);
  }
}


export function AccountForm({ register, next }: { register: boolean; next: string }) {
  const event = useEvent();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [passwordValue, setPasswordValue] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const field = (name: string) => String(data.get(name) || "");
    const account = { email: field("email"), password: field("password") };
    setBusy(true); setMessage("");
    try {
      if (register) {
        await api("register", { account, team: { name: field("name"), leader: field("leader"), members: readTeamMembers(data), institution: field("institution"), description: field("description") } });
      } else await api("login", account);
      window.location.replace(register ? "/workspace" : next);
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }
  const other = register ? "/login" : "/register";
  const passwordValid = register && passwordValue.length >= 12;
  const registrationStart = event.milestones[0]?.date;

  return <div className="account-layout">
    <div className="account-scene" role="presentation"/>
    <ReactiveSpotlight as="div" intensity="normal" border={["cursor", "ignition"]} className="account-card panel">
      <p className="eyebrow">Team &amp; Organiser Access</p>
      <h1>{register ? "Register your team." : "Step onto the set."}</h1>
      {register && !event.registration ? <div className="form-stack">
        <p>Team registration is currently closed.</p>
        {registrationStart && registrationStart > event.now && <p>Scheduled opening <time dateTime={registrationStart}>{formatDate(registrationStart, event.timezone)}</time></p>}
      </div> : <form onSubmit={submit} className="form-stack">
        {register && <><label>Team name<input required name="name" maxLength={90}/></label>
          <label>Team leader<input required name="leader" autoComplete="name" maxLength={90}/></label></>}
        <label>{register ? "Contact email" : "Email"}<input required name="email" type="email" autoComplete="email" maxLength={254} aria-describedby={register ? "leader-email-help" : undefined}/></label>
        {register && <small className="form-note" id="leader-email-help">Use the team leader’s email for the team account.</small>}
        <label className={passwordValid ? "cin-field cin-field--valid" : undefined}>
          <span className="cin-field-label">Password {passwordValid && <AnimatedCheck size={14}/>}</span>
          <input required name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={12} maxLength={128} value={passwordValue} onChange={e => setPasswordValue(e.target.value)}/>
          {register && <small>{passwordValid ? "Strong length confirmed (12+ characters)." : "Use at least 12 characters."}</small>}
        </label>
        {register && <><TeamMembers limits={[event.minTeam, event.maxTeam]}/>
          <label>Institution <small>Optional</small><input name="institution" maxLength={140}/></label>
          <label>Team description <small>Optional</small><textarea name="description" rows={3} maxLength={2000}/></label></>}
        {message && <p className="error" role="alert"><CircleAlert size={16}/> {message}</p>}
        <MagneticButton variant="gold" loading={busy} loadingLabel={register ? "Creating team…" : "Signing in…"}>
          {register ? "Register Team" : "Sign In"}<AnimatedIcon motion="right"><ArrowRight size={16}/></AnimatedIcon>
        </MagneticButton>
      </form>}
      <p><Link className="text-link" href={other + "?next=" + encodeURIComponent(next)}>{register ? "Already registered? Sign in" : "New to FRAME? Register a team"}</Link></p>
    </ReactiveSpotlight>
  </div>;
}

export function ProjectCard({ project }: { project: PublicProject }) {
  const imgRef = useRef<HTMLImageElement>(null);
  const shared = useSharedTransition();

  return (
    <PerspectiveCard className="project-card panel" tiltX={2.5} tiltY={4} imageParallax={2.5}>
      <Link
        href={"/gallery/" + project.id}
        className="project-image"
        aria-label={"Explore " + project.title}
        onClick={() => shared?.capture("project:" + project.id, imgRef.current, "12px")}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={imgRef} src={imageUrl(project.thumbnail)} alt={project.title + " website screenshot"} loading="lazy"/>
      </Link>
      <div>
        <p className="eyebrow">{project.universe}</p>
        <h2>
          <Link
            href={"/gallery/" + project.id}
            onClick={() => shared?.capture("project:" + project.id, imgRef.current, "12px")}
          >
            {project.title}
          </Link>
        </h2>
        <p>{project.team}</p>
        <p>{project.description}</p>
        <Tags values={project.technologies}/>
        <div className="button-row">
          <CinematicButton
            variant="secondary"
            href={"/gallery/" + project.id}
            onClick={() => shared?.capture("project:" + project.id, imgRef.current, "12px")}
          >
            Explore Project <AnimatedIcon motion="right"><ArrowRight size={15}/></AnimatedIcon>
          </CinematicButton>
          <a className="text-link" href={project.live} target="_blank" rel="noopener noreferrer">
            Visit Website <AnimatedIcon motion="diag"><ArrowUpRight size={14}/></AnimatedIcon>
          </a>
          {project.repo && (
            <a className="text-link" href={project.repo} target="_blank" rel="noopener noreferrer">
              GitHub Repo <AnimatedIcon motion="diag"><ArrowUpRight size={14}/></AnimatedIcon>
            </a>
          )}
        </div>
      </div>
    </PerspectiveCard>
  );
}

export function Tags({ values }: { values: string[] }) {
  return values.length ? <ul className="tags">{values.map((value, index) => <li key={value + index}>{value}</li>)}</ul> : null;
}

export function Gallery({ initial }: { initial: { open: boolean; projects: PublicProject[] } }) {
  const event = useEvent();
  const [updated, setUpdated] = useState<{ source: typeof initial; projects: PublicProject[] }>();
  const projects = updated?.source === initial ? updated.projects : initial.projects;
  const lastChecked = useRef({ now: event.now, open: initial.open });
  const [query, setQuery] = useState("");
  const [world, setWorld] = useState("");
  const [tech, setTech] = useState("");
  const [sort, setSort] = useState("latest");
  const [status, setStatus] = useState("");
  useEffect(() => {
    const previous = lastChecked.current;
    lastChecked.current = { now: event.now, open: event.galleryOpen };
    if (!event.galleryOpen || (previous.open && previous.now === event.now)) return;
    let active = true;
    let settled = false;
    if (!previous.open) setStatus("loading");
    api<{ projects: PublicProject[] }>("gallery").then(data => {
      if (active) { setUpdated({ source: initial, projects: data.projects }); setStatus(""); }
    }).catch(error => { if (active) setStatus(error.message); }).finally(() => { settled = true; });
    return () => {
      active = false;
      if (!settled) lastChecked.current = previous;
    };
  }, [event.galleryOpen, event.now, initial]);
  if (!event.galleryOpen) return (
    <ReactiveSpotlight as="div" intensity="prestigious" border={["cursor", "selected"]} className="premiere-lock">
      <LockKeyhole size={50}/>
      <h1>The Premiere Awaits.</h1>
      <p>The gallery opens when the organisers publish the submitted projects.</p>
      <Clock date={event.galleryAt}/>
      <p><time dateTime={event.galleryAt}>{formatDate(event.galleryAt, event.timezone)}</time></p>
    </ReactiveSpotlight>
  );
  const worlds = [...new Set(projects.map(project => project.universe))].sort();
  const technologies = [...new Set(projects.flatMap(project => project.technologies))].sort();
  const search = query.trim().toLowerCase();
  const visible = projects.filter(project => (!world || project.universe === world) && (!tech || project.technologies.includes(tech)) &&
    [project.title, project.team, project.universe, project.description].some(value => value.toLowerCase().includes(search)))
    .sort((a, b) => sort === "title" ? a.title.localeCompare(b.title) : sort === "oldest" ? a.submittedAt.localeCompare(b.submittedAt) : b.submittedAt.localeCompare(a.submittedAt));
  return <>
    <header className="page-heading"><p className="eyebrow">The Showcase</p><h1>The Premiere.</h1><p>Explore the web experiences built for FRAME.</p></header>
    {worlds.length > 1 && (
      <AnimatedTabIndicator className="cin-filter-pills" role="tablist" aria-label="Challenge quick filters" activeKey={world || "all"}>
        <button type="button" role="tab" aria-selected={world === ""} onClick={() => setWorld("")}>All Challenges</button>
        {worlds.map(value => (
          <button key={value} type="button" role="tab" aria-selected={world === value} onClick={() => setWorld(value)}>{value}</button>
        ))}
      </AnimatedTabIndicator>
    )}
    <ReactiveSpotlight as="div" intensity="subtle" border={["cursor"]} className="gallery-filters panel">
      <label><span><Search className="cin-search-icon" size={15}/> Search projects</span><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Project or team"/></label>
      <label>Challenge<select value={world} onChange={e => setWorld(e.target.value)}><option value="">All challenges</option>{worlds.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Technology<select value={tech} onChange={e => setTech(e.target.value)}><option value="">All technologies</option>{technologies.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Sort by<select value={sort} onChange={e => setSort(e.target.value)}><option value="latest">Latest submissions</option><option value="oldest">Earliest submissions</option><option value="title">Project name</option></select></label>
    </ReactiveSpotlight>
    {status && status !== "loading" && <p role="alert" className="error"><CircleAlert size={16}/> {status}</p>}
    {status === "loading" && !projects.length ? <div className="gallery-skeleton" role="status" aria-label="Loading projects"><i/><i/><i/></div> :
      visible.length ? <RevealOnScroll><div className="projects-grid">{visible.map(project => <ProjectCard key={project.id} project={project}/>)}</div></RevealOnScroll> :
      <p className="state-message panel">{projects.length ? "No projects match those filters." : "No projects have premiered yet."}</p>}
  </>;
}

let runtimeVisitor: string | undefined;
export function TrackView({ id }: { id: string }) {
  useEffect(() => {
    runtimeVisitor ??= crypto.randomUUID();
    let visitor = runtimeVisitor;
    try {
      const saved = localStorage.getItem("frame-visitor");
      if (saved && /^[0-9a-f-]{36}$/.test(saved)) visitor = saved;
      else localStorage.setItem("frame-visitor", visitor);
    } catch { /* Use a session identifier when browser storage is disabled. */ }
    void api("view", { id, visitor }).catch(() => {});
  }, [id]);
  return null;
}

function AwardCard({ award, rank, selected }: { award: Award; rank: number; selected: boolean }) {
  const rankClass = rank === 0 ? "award-card--gold" : rank === 1 ? "award-card--silver" : rank === 2 ? "award-card--bronze" : "";
  const borderMode = selected ? (["selected", "travel", "cursor"] as const) : (["cursor", "ignition"] as const);
  return (
    <ReactiveSpotlight
      as="article"
      intensity={rank === 0 ? "prestigious" : "normal"}
      border={[...borderMode]}
      selected={selected}
      className={`award-card panel ${rankClass}`.trim()}
    >
      <Trophy size={36}/>
      <h2>{award.label}</h2>
      {award.amount > 0 && <p className="prize-value">{money(award.amount)}</p>}
      {award.project && <><h3>{award.project.title}</h3><p>{award.project.team}</p><Link className="text-link" href={"/gallery/" + award.project.id}>Explore Project <AnimatedIcon motion="diag"><ArrowUpRight size={15}/></AnimatedIcon></Link></>}
    </ReactiveSpotlight>
  );
}

export function CompetitionGuide({ section, title }: { section: "rules" | "faq"; title: string }) {
  const { rules, contact, minTeam, maxTeam, requireRepo } = useEvent();
  return <div className="inner-page">
    <header className="page-heading"><p className="eyebrow">Competition Guide</p><h1>{title}.</h1></header>
    {section === "rules" ? (
      <ReactiveSpotlight as="article" intensity="subtle" border={["cursor"]} className="panel prose">
        <ol>{lines(rules).map((rule, index) => <li key={index}>{rule}</li>)}</ol>
      </ReactiveSpotlight>
    ) : (
      <div className="faq-list">
        <details className="panel"><summary>How big can my team be?</summary><p>Teams include {minTeam}–{maxTeam} people, including the leader.</p></details>
        <details className="panel"><summary>Can I choose what my website does?</summary><p>Yes. Use the personality of the character pair drawn by your team leader. Your team decides what the website does.</p></details>
        <details className="panel"><summary>What do I need for a final submission?</summary><p>Enter a project title and description, add the live website URL and a thumbnail{requireRepo ? ", and provide a public GitHub repository URL" : ""}. You can also add screenshots, a commit reference, a demo video, and private demo instructions. Save a draft if you need more time.</p></details>
        <details className="panel"><summary>When can I see the other projects?</summary><p>Visit <Link href="/gallery">The Premiere</Link> for the configured release time.</p></details>
        <details className="panel"><summary>Can I make changes after submitting?</summary><p>You may submit a new revision before the deadline. A draft does not replace your final submission until you submit it.</p></details>
      </div>
    )}
    {contact && <p className="contact">Questions? <a href={"mailto:" + contact}>{contact}</a></p>}
  </div>;
}

export function Awards() {
  const event = useEvent();
  const [selectedAward, setSelectedAward] = useState<string>("all");
  const visibleAwards = selectedAward === "all" ? event.awards : event.awards.filter(award => award.key === selectedAward);

  return <>
    <ReactiveSpotlight as="section" intensity="prestigious" border={["cursor", "ignition"]} className="awards-stage">
      <div>
        <p className="eyebrow">The Final Act</p>
        <h1>Awards &amp; Prizes.</h1>
        <p><strong>{money(event.stats.prize)}</strong> total prize pool</p>
        <p>{event.results ? "Meet the projects recognised by the FRAME jury." : "Celebrating creativity, innovation and outstanding solutions."}</p>
        {event.results ? (
          <MagneticButton variant="gold" href="/awards/ceremony">
            <AnimatedIcon motion="expand"><Expand size={16}/></AnimatedIcon> Ceremony Mode
          </MagneticButton>
        ) : (
          <><p className="eyebrow">Results announcement</p><Clock date={event.resultsAt}/><p><time dateTime={event.resultsAt}>{formatDate(event.resultsAt, event.timezone)}</time></p></>
        )}
      </div>
    </ReactiveSpotlight>
    {event.awards.length > 1 && (
      <div style={{ marginTop: "20px" }}>
        <AnimatedTabIndicator className="cin-filter-pills" role="tablist" aria-label="Award categories" activeKey={selectedAward}>
          <button type="button" role="tab" aria-selected={selectedAward === "all"} onClick={() => setSelectedAward("all")}>All Categories</button>
          {event.awards.map(award => (
            <button key={award.key} type="button" role="tab" aria-selected={selectedAward === award.key} onClick={() => setSelectedAward(award.key)}>
              {award.label}
            </button>
          ))}
        </AnimatedTabIndicator>
      </div>
    )}
    <div className="award-grid">
        {visibleAwards.map(award => {
          const rank = event.awards.findIndex(item => item.key === award.key);
          return <AwardCard key={award.key} award={award} rank={rank} selected={selectedAward === award.key}/>;
        })}
    </div>
  </>;
}

export function Ceremony({ privateAwards }: { privateAwards?: Award[] }) {
  const event = useEvent();
  const awards = privateAwards ?? (event.results ? event.awards : []);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [sound, setSound] = useState(false);
  const stage = useRef<HTMLElement>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const award = awards[index];
  function change(direction: number) {
    setIndex(value => Math.max(0, Math.min(value + direction, awards.length - 1)));
    setRevealed(false);
  }
  function reveal() {
    if (!award || revealed) return;
    setRevealed(true);
    if (!sound) return;
    try {
      const audio = audioContext.current ?? new AudioContext();
      audioContext.current = audio;
      void audio.resume();
      [261.63, 329.63, 392].forEach((frequency, position) => {
        const oscillator = audio.createOscillator();
        const volume = audio.createGain();
        oscillator.frequency.value = frequency;
        oscillator.connect(volume).connect(audio.destination);
        const start = audio.currentTime + position * .085;
        volume.gain.setValueAtTime(.055, start);
        volume.gain.exponentialRampToValueAtTime(.001, start + .65);
        oscillator.start(start); oscillator.stop(start + .66);
      });
    } catch { /* Presentation remains usable without audio. */ }
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) return;
      if (e.key === "ArrowRight") change(1);
      if (e.key === "ArrowLeft") change(-1);
      if (e.key === "Enter" || e.code === "Space") { e.preventDefault(); reveal(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  if (!award) return <div className="panel state-message"><h1>The Final Act</h1><p>Results are still under wraps.</p><CinematicButton variant="secondary" href="/awards">Back to awards</CinematicButton></div>;
  return <section className="ceremony" ref={stage} data-revealed={revealed ? "true" : undefined}>
    <div className="ceremony-controls" style={{ position: "relative", zIndex: 2 }}>
      <CinematicButton variant="secondary" href={privateAwards ? "/workspace?section=awards" : "/awards"}>
        <AnimatedIcon motion="left"><ChevronLeft size={16}/></AnimatedIcon> Back
      </CinematicButton>
      <button className="icon-button" aria-label={sound ? "Mute ceremony sound" : "Enable ceremony sound"} aria-pressed={sound} onClick={() => setSound(!sound)}>{sound ? <Volume2/> : <VolumeX/>}</button>
      <button className="icon-button" aria-label="Toggle fullscreen" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void stage.current?.requestFullscreen().catch(() => {}); }}><Expand/></button>
    </div>
    {awards.length > 1 && (
      <div style={{ display: "flex", justifyContent: "center", position: "relative", zIndex: 2, marginTop: "10px" }}>
        <AnimatedTabIndicator className="cin-filter-pills" role="tablist" aria-label="Award categories" activeKey={award.key}>
          {awards.map((item, pos) => (
            <button key={item.key} type="button" role="tab" aria-selected={pos === index} onClick={() => { setIndex(pos); setRevealed(false); }}>
              {item.label}
            </button>
          ))}
        </AnimatedTabIndicator>
      </div>
    )}
    <div className="ceremony-content" style={{ position: "relative", zIndex: 2 }}>
      <Trophy size={48}/>
      <p className="eyebrow">{privateAwards ? "Private presentation" : "The Final Act"}</p>
      <h1 key={award.key}>{award.label}</h1>
      {revealed ? <div className="winner-reveal">
        {award.project && <><h2>{award.project.title}</h2><p>{award.project.team}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imageUrl(award.project.thumbnail)} alt={award.project.title + " website screenshot"}/>
        {!privateAwards && <Link href={"/gallery/" + award.project.id} className="text-link">Explore Project <AnimatedIcon motion="diag"><ArrowUpRight size={15}/></AnimatedIcon></Link>}</>}
        {!award.project && <p>No project selected for this award.</p>}{award.amount > 0 && <p className="prize-value">{money(award.amount)}</p>}
      </div> : <MagneticButton variant="gold" onClick={reveal}>Reveal Winner <Clapperboard size={17}/></MagneticButton>}
    </div>
    <div className="ceremony-navigation" style={{ position: "relative", zIndex: 2 }}>
      <CinematicButton variant="secondary" disabled={index === 0} onClick={() => change(-1)}>
        <AnimatedIcon motion="left"><ChevronLeft size={18}/></AnimatedIcon>Previous
      </CinematicButton>
      <span>{index + 1} / {awards.length}</span>
      <CinematicButton variant="secondary" disabled={index === awards.length - 1} onClick={() => change(1)}>
        Next <AnimatedIcon motion="right"><ChevronRight size={18}/></AnimatedIcon>
      </CinematicButton>
    </div>
  </section>;
}
