"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Clapperboard, Expand, LockKeyhole, Search, Trophy, Volume2, VolumeX } from "lucide-react";
import { type Award, type PublicProject } from "@/lib/model";
import { imageUrl, lines, money, formatDate } from "@/lib/display";
import { useEvent } from "./shell";
import { Clock } from "./clock";

export async function api<T = Record<string, never>>(action: string, data?: unknown): Promise<T> {
  const response = await fetch("/api/" + action, data === undefined ? { cache: "no-store" } :
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data), cache: "no-store" });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "The request could not be completed.");
  return body;
}
export function AccountForm({ register, next }: { register: boolean; next: string }) {
  const router = useRouter();
  const event = useEvent();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const field = (name: string) => String(data.get(name) || "");
    const account = { email: field("email"), password: field("password") };
    setBusy(true); setMessage("");
    try {
      if (register) {
        await api("register", { account, team: { name: field("name"), leader: field("leader"), members: lines(field("members")), institution: field("institution") } });
      } else await api("login", account);
      router.replace(next);
      router.refresh();
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }
  const other = register ? "/login" : "/register";
  return <div className="account-layout">
    <div className="account-scene" role="presentation"/>
    <div className="account-card panel">
      <p className="eyebrow">Team &amp; Organiser Access</p>
      <h1>{register ? "Register your team." : "Step onto the set."}</h1>
      {register && !event.registration ? <p>Registration is currently closed.</p> : <form onSubmit={submit} className="form-stack">
        {register && <><label>Team name<input required name="name" maxLength={90}/></label>
          <label>Team leader<input required name="leader" autoComplete="name" maxLength={90}/></label></>}
        <label>{register ? "Contact email" : "Email"}<input required name="email" type="email" autoComplete="email" maxLength={254}/></label>
        <label>Password<input required name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={12} maxLength={128}/>{register && <small>Use at least 12 characters.</small>}</label>
        {register && <><label>Additional members <small>One per line. Team size {event.minTeam}–{event.maxTeam}, including the leader.</small><textarea name="members" rows={3}/></label>
        <label>Institution <small>Optional</small><input name="institution" maxLength={140}/></label></>}
        {message && <p className="error" role="alert">{message}</p>}
        <button className="button gold" disabled={busy}>{busy ? "Please wait…" : register ? "Register Team" : "Sign In"}<ArrowRight size={16}/></button>
      </form>}
      {(register || event.registration) && <p><Link href={other + "?next=" + encodeURIComponent(next)}>{register ? "Already registered? Sign in" : "New to FRAME? Register a team"}</Link></p>}
    </div>
  </div>;
}

export function ProjectCard({ project }: { project: PublicProject }) {
  return <article className="project-card panel">
    <Link href={"/gallery/" + project.id} className="project-image" aria-label={"Explore " + project.title}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imageUrl(project.thumbnail)} alt={project.title + " website screenshot"} loading="lazy"/>
    </Link>
    <div><p className="eyebrow">{project.universe}</p><h2><Link href={"/gallery/" + project.id}>{project.title}</Link></h2><p>{project.team}</p><p>{project.description}</p><Tags values={project.technologies}/>
      <div className="button-row"><Link className="button secondary" href={"/gallery/" + project.id}>Explore Project <ArrowRight size={15}/></Link>
      <a className="text-link" href={project.live} target="_blank" rel="noopener noreferrer">Visit Website <ArrowUpRight size={14}/></a></div>
    </div>
  </article>;
}
export function Tags({ values }: { values: string[] }) {
  return values.length ? <ul className="tags">{values.map((value, index) => <li key={value + index}>{value}</li>)}</ul> : null;
}
export function Gallery({ initial }: { initial: PublicProject[] }) {
  const event = useEvent();
  const [projects, setProjects] = useState(initial);
  const [query, setQuery] = useState("");
  const [world, setWorld] = useState("");
  const [tech, setTech] = useState("");
  const [sort, setSort] = useState("latest");
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!event.galleryOpen) return;
    let active = true;
    setStatus("loading");
    api<{ projects: PublicProject[] }>("gallery").then(data => {
      if (active) { setProjects(data.projects); setStatus(""); }
    }).catch(error => { if (active) setStatus(error.message); });
    return () => { active = false; };
  }, [event.galleryOpen, event.now]);
  if (!event.galleryOpen) return <div className="premiere-lock">
    <LockKeyhole/><h1>The Premiere Awaits.</h1><p>The exhibition unlocks after the submission window closes.</p>
    <Clock date={event.galleryAt}/><p><time dateTime={event.galleryAt}>{formatDate(event.galleryAt, event.timezone)}</time></p>
  </div>;
  const worlds = [...new Set(projects.map(project => project.universe))].sort();
  const technologies = [...new Set(projects.flatMap(project => project.technologies))].sort();
  const visible = projects.filter(project => (!world || project.universe === world) && (!tech || project.technologies.includes(tech)) &&
    [project.title, project.team, project.universe, project.description].some(value => value.toLowerCase().includes(query.trim().toLowerCase())))
    .sort((a, b) => sort === "title" ? a.title.localeCompare(b.title) : sort === "oldest" ? a.submittedAt.localeCompare(b.submittedAt) : b.submittedAt.localeCompare(a.submittedAt));
  return <>
    <header className="page-heading"><p className="eyebrow">The Showcase</p><h1>The Premiere.</h1><p>Explore the web experiences built for FRAME.</p></header>
    <div className="gallery-filters panel">
      <label><span><Search size={15}/> Search projects</span><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Project or team"/></label>
      <label>Universe<select value={world} onChange={e => setWorld(e.target.value)}><option value="">All universes</option>{worlds.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Technology<select value={tech} onChange={e => setTech(e.target.value)}><option value="">All technologies</option>{technologies.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Sort by<select value={sort} onChange={e => setSort(e.target.value)}><option value="latest">Latest submissions</option><option value="oldest">Earliest submissions</option><option value="title">Project name</option></select></label>
    </div>
    {status === "loading" && !projects.length ? <div className="gallery-skeleton" role="status" aria-label="Loading projects"><i/><i/><i/></div> :
      status && status !== "loading" ? <p role="alert" className="error">{status}</p> :
      visible.length ? <div className="projects-grid">{visible.map(project => <ProjectCard key={project.id} project={project}/>)}</div> :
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

function AwardCard({ award }: { award: Award }) {
  return <article className="award-card panel"><Trophy size={36}/><h2>{award.label}</h2>{award.amount > 0 && <p className="prize-value">{money(award.amount)}</p>}
    {award.project && <><h3>{award.project.title}</h3><p>{award.project.team}</p><Link className="text-link" href={"/gallery/" + award.project.id}>Explore Project <ArrowUpRight size={15}/></Link></>}
  </article>;
}
export function Awards() {
  const event = useEvent();
  return <>
    <header className="awards-stage">
      <div><p className="eyebrow">The Final Act</p><h1>Awards &amp; Prizes.</h1>
      <p>{event.results ? "Meet the projects recognised by the FRAME jury." : "Celebrating creativity, innovation and outstanding solutions."}</p>
      {event.results ? <Link href="/awards/ceremony" className="button gold"><Expand size={16}/> Ceremony Mode</Link> :
        <><p className="eyebrow">Results announcement</p><Clock date={event.resultsAt}/><p><time dateTime={event.resultsAt}>{formatDate(event.resultsAt, event.timezone)}</time></p></>}
      </div>
    </header>
    <div className="award-grid">{event.awards.map(award => <AwardCard key={award.key} award={award}/>)}</div>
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
  if (!award) return <div className="panel state-message"><h1>The Final Act</h1><p>Results are still under wraps.</p><Link className="button secondary" href="/awards">Back to awards</Link></div>;
  return <section className="ceremony" ref={stage}>
    <div className="ceremony-controls">
      <Link className="button secondary" href={privateAwards ? "/workspace?section=awards" : "/awards"}><ChevronLeft size={16}/> Back</Link>
      <button className="icon-button" aria-label={sound ? "Mute ceremony sound" : "Enable ceremony sound"} aria-pressed={sound} onClick={() => setSound(!sound)}>{sound ? <Volume2/> : <VolumeX/>}</button>
      <button className="icon-button" aria-label="Toggle fullscreen" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void stage.current?.requestFullscreen().catch(() => {}); }}><Expand/></button>
    </div>
    <div className="ceremony-content"><Trophy size={48}/><p className="eyebrow">{privateAwards ? "Private presentation" : "The Final Act"}</p><h1>{award.label}</h1>
      {revealed ? <div className="winner-reveal">
        {award.project && <><h2>{award.project.title}</h2><p>{award.project.team}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imageUrl(award.project.thumbnail)} alt={award.project.title + " website screenshot"}/>
        {!privateAwards && <Link href={"/gallery/" + award.project.id} className="text-link">Explore Project <ArrowUpRight size={15}/></Link>}</>}
        {!award.project && <p>No project selected for this award.</p>}{award.amount > 0 && <p className="prize-value">{money(award.amount)}</p>}
      </div> : <button className="button gold" onClick={reveal}>Reveal Winner <Clapperboard size={17}/></button>}
    </div>
    <div className="ceremony-navigation"><button className="button secondary" disabled={index === 0} onClick={() => change(-1)}><ChevronLeft size={18}/>Previous</button><span>{index + 1} / {awards.length}</span>
    <button className="button secondary" disabled={index === awards.length - 1} onClick={() => change(1)}>Next <ChevronRight size={18}/></button></div>
  </section>;
}
