"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, Search } from "lucide-react";
import type { Event, Workspace } from "@/lib/model";
import { formatDate, imageUrl } from "@/lib/display";
import { Section, TeamFields, teamFields, type Execute } from "./workspace";
import { CinematicButton, MagneticButton } from "./motion";

type AdminProps = { view: Workspace; section: string; execute: Execute; busy: boolean };
type AdminSectionProps = Omit<AdminProps, "section">;

const schedule = [
  { title: "Registration and challenge reveal", fields: [["registrationOpen", "Registration opens"], ["registrationClose", "Registration closes"], ["revealAt", "Challenge reveal"]] },
  { title: "Development and submissions", fields: [["developmentAt", "Development begins"], ["submissionOpen", "Submissions open"], ["deadline", "Submission deadline"]] },
  { title: "Gallery and results", fields: [["galleryAt", "Gallery release"], ["judgingAt", "Judging begins"], ["judgingClose", "Judging closes"], ["resultsAt", "Results announcement"]] }
] as const;

function localDateTime(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function Timeline({ view, execute, busy }: AdminSectionProps) {
  const [localZone, setLocalZone] = useState("");
  const [error, setError] = useState("");
  const { event } = view.admin!;

  useEffect(() => setLocalZone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const data = new FormData(e.currentTarget);
    const dates: Partial<Event> = {};
    for (const group of schedule) {
      for (const [key, label] of group.fields) {
        const value = String(data.get(key) ?? "");
        const date = new Date(value);
        if (Number.isNaN(date.getTime()) || localDateTime(date.toISOString()) !== value) {
          setError(`${label} needs a valid date and time in ${localZone}.`);
          return;
        }
        dates[key] = value === localDateTime(event[key]) ? event[key] : date.toISOString();
      }
    }
    await execute("admin-timeline", dates, "Timeline saved.");
  }

  return <Section title="Competition timeline" subtitle={localZone ? `Enter times in ${localZone}. The public schedule uses ${event.timezone}.` : undefined}>
    {localZone && <form className="form-stack" onSubmit={save}>
      {schedule.map(group => <fieldset className="admin-fields" key={group.title}>
        <legend>{group.title}</legend>
        {group.fields.map(([key, title]) => <label key={key}>{title}
          <input type="datetime-local" name={key} defaultValue={localDateTime(event[key])} required/>
        </label>)}
      </fieldset>)}
      <p className="form-note">Saving activates the scheduled registration, reveal, and submission windows. Publish the gallery from Submissions.</p>
      {error && <p role="alert" className="error">{error}</p>}
      <MagneticButton variant="gold" disabled={busy} loading={busy} loadingLabel="Saving…">Save Timeline</MagneticButton>
    </form>}
  </Section>;
}

function SearchField({ query, setQuery, title }: { query: string; setQuery: (value: string) => void; title: string }) {
  return <label className="workspace-search"><span><Search className="cin-search-icon" size={15}/> {title}</span>
    <input type="search" value={query} onChange={e => setQuery(e.target.value)}/>
  </label>;
}

function Teams({ view, execute, busy }: AdminSectionProps) {
  const [query, setQuery] = useState("");
  const selected = useSearchParams().get("team");
  const admin = view.admin!;
  const search = query.trim().toLowerCase();
  const teams = admin.teams.filter(team => [team.name, team.leader, team.email, team.institution, ...team.members]
    .some(value => value.toLowerCase().includes(search)));

  return <Section title="Registered teams">
    <SearchField title="Find teams or members" query={query} setQuery={setQuery}/>
    {!teams.length && <p className="form-note">No matching teams.</p>}
    {teams.map(team => {
      const pair = view.challenges.find(challenge => challenge.slug === team.selected)?.name;
      const submitted = admin.entries.some(entry => entry.teamId === team.id && entry.submittedAt);
      return <details className="workspace-record" key={team.id} open={team.id === selected || undefined}>
        <summary><strong>{team.name}</strong> · {team.email}<span>{submitted ? "Submitted" : team.active ? "Active" : "Disabled"}</span></summary>
        <form className="form-stack" onSubmit={async event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          await execute("admin-team", { id: team.id, team: teamFields(data), active: data.has("active") }, "Team updated.");
        }}>
          <dl className="record"><dt>Assigned pair</dt><dd>{pair ?? team.selected ?? "Awaiting spin"}</dd>
            <dt>Leader email</dt><dd>{team.email}</dd></dl>
          <TeamFields team={team} limits={[admin.event.minTeam, admin.event.maxTeam]}/>
          <label className="check"><input name="active" type="checkbox" defaultChecked={!!team.active}/> Account active</label>
          <MagneticButton variant="gold" disabled={busy}>Save Team</MagneticButton>
        </form>
      </details>;
    })}
  </Section>;
}

function Submissions({ view, execute, busy }: AdminSectionProps) {
  const [query, setQuery] = useState("");
  const { entries, event, teams } = view.admin!;
  const search = query.trim().toLowerCase();
  const submitted = entries.filter(entry => entry.finalData && entry.submittedAt);
  const results = submitted.filter(entry => [entry.team, entry.finalData!.title].some(text => text.toLowerCase().includes(search)));
  const scheduled = event.galleryAt > view.event.now;
  const publication = view.event.galleryOpen ? "Published" : event.galleryEnabled ? "Scheduled for publication" : "Private";
  const canPause = !event.resultsPublished;

  return <div className="form-stack">
    <Section title="Gallery publication">
      <dl className="record"><dt>Status</dt><dd>{publication}</dd>
        <dt>Public release</dt><dd>{formatDate(event.galleryAt, event.timezone)}</dd>
        <dt>Included submissions</dt><dd>{submitted.filter(entry => entry.visible).length} of {submitted.length}</dd>
      </dl>
      {!event.galleryEnabled && scheduled && <p className="form-note">Included submissions will go live at the scheduled release time.</p>}
      {event.galleryEnabled && !canPause && <p className="form-note">The gallery is linked to published results.</p>}
      <MagneticButton type="button" variant="gold" disabled={busy || (event.galleryEnabled && !canPause)}
        onClick={() => void execute("admin-gallery", { enabled: !event.galleryEnabled },
          event.galleryEnabled ? "Gallery publication disabled." : scheduled ? "Gallery publication scheduled." : "Gallery published.")}>
        {event.galleryEnabled ? scheduled ? "Cancel Gallery Publication" : "Unpublish Gallery" : scheduled ? "Schedule Gallery Publication" : "Publish Gallery"}
      </MagneticButton>
    </Section>
    <Section title="Submitted projects">
      <SearchField title="Find submitted projects" query={query} setQuery={setQuery}/>
      {!results.length && <p className="form-note">{submitted.length ? "No matching projects." : "No final submissions yet."}</p>}
      {results.map(entry => {
        const project = entry.finalData!;
        const team = teams.find(item => item.id === entry.teamId);
        const pair = view.challenges.find(challenge => challenge.slug === project.challenge)?.name;
        const images = [...new Set([project.thumbnail, ...(project.screenshots ?? [])].filter(Boolean))];
        return <details key={entry.id} className="workspace-record">
          <summary><strong>{project.title}</strong> · {entry.team}<span>{entry.visible ? view.event.galleryOpen ? "Published" : "Included in gallery" : "Hidden"}</span></summary>
          <div className="form-stack">
            <dl className="record"><dt>Character pair</dt><dd>{project.customUniverse || pair || project.challenge}</dd>
              <dt>Submitted</dt><dd>{formatDate(entry.submittedAt!, event.timezone)}</dd>
              {!!project.technologies.length && <><dt>Technologies</dt><dd>{project.technologies.join(", ")}</dd></>}
              {!!project.commit && <><dt>Commit</dt><dd><code>{project.commit}</code></dd></>}
            </dl>
            <div><h3>Project description</h3><p className="admin-detail-text">{project.description}</p></div>
            {project.scenario && <div><h3>Character inspiration</h3><p className="admin-detail-text">{project.scenario}</p></div>}
            <div className="button-row">
              {[[project.live, "Visit website"], [project.repo, "GitHub repository"], [project.video, "Demo video"]].map(([url, label]) =>
                url && <a className="text-link" href={url} target="_blank" rel="noopener noreferrer" key={label}>{label} <ArrowUpRight size={14}/></a>)}
            </div>
            {!!images.length && <div className="admin-submission-images">{images.map((id, index) =>
              /* eslint-disable-next-line @next/next/no-img-element */ <a key={id} href={imageUrl(id)} target="_blank" rel="noopener noreferrer"><img src={imageUrl(id)}
                alt={index === 0 ? "Submitted website screenshot" : `Additional screenshot ${index}`} loading="lazy" decoding="async"/></a>)}</div>}
            {project.demo && <div className="private-note"><strong>Private demo instructions</strong><p className="admin-detail-text">{project.demo}</p></div>}
            {team && <div className="form-stack">
              <h3>Team profile</h3>
              <dl className="record"><dt>Team</dt><dd>{team.name}</dd><dt>Team leader</dt><dd>{team.leader}</dd>
                <dt>Leader email</dt><dd>{team.email}</dd>
                {team.institution && <><dt>Institution</dt><dd>{team.institution}</dd></>}
                <dt>Other members</dt><dd>{team.members.length ? team.members.join(", ") : "None"}</dd>
              </dl>
              {team.description && <p className="admin-detail-text">{team.description}</p>}
              <Link className="text-link" href={"/workspace?section=teams&team=" + team.id}>Manage {team.name}</Link>
            </div>}
            <CinematicButton type="button" variant="secondary" disabled={busy} onClick={() => void execute("admin-moderate",
              { entry: entry.id, visible: !entry.visible }, "Gallery visibility updated.")}>{entry.visible ? "Hide from Gallery" : "Include in Gallery"}</CinematicButton>
          </div>
        </details>;
      })}
    </Section>
  </div>;
}

export function AdminDashboard({ view, section, execute, busy }: AdminProps) {
  const props = { view, execute, busy };
  if (section === "teams") return <Teams {...props}/>;
  if (section === "submissions") return <Submissions {...props}/>;
  return <Timeline {...props}/>;
}
