"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, CircleAlert, Download, Expand, Plus, Search } from "lucide-react";
import { artNames, type Challenge, type Event, type Project, type Workspace } from "@/lib/model";
import { imageUrl, formatDate, money } from "@/lib/display";
import { field, ImageInput, Section, TeamFields, teamFields, type Execute } from "./workspace";
import { AnimatedCounter, AnimatedIcon, AnimatedTabIndicator, CinematicButton, MagneticButton, ReactiveSpotlight } from "./motion";

type Admin = NonNullable<Workspace["admin"]>;
type AdminProps = { view: Workspace; section: string; execute: Execute; busy: boolean };
type Base = { admin: Admin; execute: Execute; busy: boolean };
const schedule = {
  registrationOpen: "Registration opens", registrationClose: "Registration closes", revealAt: "Challenge reveal",
  developmentAt: "Development begins", submissionOpen: "Submissions open", deadline: "Submission deadline",
  galleryAt: "Gallery release", judgingAt: "Judging begins", judgingClose: "Judging closes", resultsAt: "Results announcement"
} as const;
const switches = {
  registration: "Enable public registration", challengesPublished: "Publish challenges", submissionsEnabled: "Enable submissions",
  galleryEnabled: "Release gallery on schedule", resultsPublished: "Publish results on schedule"
} as const;

function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function SearchField({ query, setQuery, title }: { query: string; setQuery: (value: string) => void; title: string }) {
  return <label className="workspace-search"><span><Search className="cin-search-icon" size={15}/> {title}</span><input type="search" value={query} onChange={e => setQuery(e.target.value)}/></label>;
}
function Credentials() {
  return <><label>Email<input type="email" name="email" required autoComplete="off"/></label>
    <label>Initial password<input type="password" name="password" required minLength={12} maxLength={128} autoComplete="new-password"/><small>Share securely with the account holder.</small></label></>;
}
const getAccount = (data: FormData) => ({ email: field(data, "email"), password: field(data, "password") });

function Teams({ admin, execute, busy }: Base) {
  const [query, setQuery] = useState("");
  const [importError, setImportError] = useState("");
  const teams = admin.teams.filter(team => (team.name + " " + team.email + " " + team.id).toLowerCase().includes(query.toLowerCase()));
  const blank = [{ account: { email: "leader@example.com", password: "" }, team: { name: "", leader: "", members: [], institution: "" } }];
  return <div className="workspace-columns wide">
    <Section title="Registered teams" subtitle="Manage participant access and review submission status.">
      <div className="admin-toolbar"><SearchField title="Find teams" query={query} setQuery={setQuery}/>
        <CinematicButton variant="secondary" type="button" onClick={() => download("frame-teams.json", admin.teams)}><Download size={15}/>Export Teams</CinematicButton></div>
      {!teams.length && <p className="form-note">No matching teams.</p>}
      {teams.map(team => <details className="workspace-record" key={team.id}>
        <summary><strong>{team.name}</strong> · {team.email} <span>{admin.entries.some(entry => entry.teamId === team.id && entry.submittedAt) ? "Submitted" : team.active ? "Active" : "Disabled"}</span></summary>
        <form className="form-stack" onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void execute("admin-team", { id: team.id, team: teamFields(data), active: data.has("active"), exceptionUntil: field(data, "exceptionUntil") }, "Team updated.");
        }}>
          <TeamFields team={team}/>
          <label>Deadline exception <small>Optional ISO-8601 timestamp with offset. Must end before the gallery or judging opens.</small><input name="exceptionUntil" defaultValue={team.exceptionUntil ?? ""} placeholder="2027-04-12T18:30:00+05:30"/></label>
          <label className="check"><input name="active" type="checkbox" defaultChecked={!!team.active}/> Account active</label>
          <p className="form-note"><code>{team.id}</code></p>
          <MagneticButton variant="gold" disabled={busy}>Save Team</MagneticButton>
        </form>
      </details>)}
    </Section>
    <div className="form-stack">
      <Section title="Create team">
        <form className="form-stack" onSubmit={async event => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          if (await execute("admin-team-create", { teams: [{ account: getAccount(data), team: teamFields(data) }] }, "Team created.")) form.reset();
        }}><TeamFields/><Credentials/><MagneticButton variant="gold" disabled={busy}><Plus size={16}/>Create Team</MagneticButton></form>
      </Section>
      <Section title="Import teams" subtitle="Upload up to 50 team records at a time.">
        <button className="text-link unstyled" onClick={() => download("frame-team-import-template.json", blank)}>Download JSON template <Download size={14}/></button>
        <label>Team JSON file<input type="file" accept=".json,application/json" disabled={busy} onChange={async event => {
          const input = event.currentTarget;
          const file = input.files?.[0];
          if (!file) return;
          setImportError("");
          try {
            if (file.size > 400000) throw new Error("The import file is too large.");
            const records = JSON.parse(await file.text());
            if (!Array.isArray(records)) throw new Error("The file must contain an array of team records.");
            await execute("admin-team-create", { teams: records }, "Team import complete.");
          } catch (error) { setImportError((error as Error).message); }
          finally { input.value = ""; }
        }}/></label>{importError && <p className="error" role="alert"><CircleAlert size={16}/> {importError}</p>}
      </Section>
    </div>
  </div>;
}

function EventSettings({ admin, execute, busy }: Base) {
  const [criteria, setCriteria] = useState(admin.event.criteria);
  const [awards, setAwards] = useState(admin.event.awards);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const next = {
      ...admin.event, name: field(data, "name"), timezone: field(data, "timezone"), contact: field(data, "contact"),
      rules: field(data, "rules"), minTeam: Number(field(data, "minTeam")), maxTeam: Number(field(data, "maxTeam")),
      ...Object.fromEntries(Object.keys(schedule).map(key => [key, field(data, key)])),
      ...Object.fromEntries(Object.keys(switches).map(key => [key, data.has(key)])),
      requireRepo: true,
      criteria, awards
    };
    if (await execute("admin-event", { event: next, confirm: data.has("confirm") }, "Event settings saved.")) {
      (form.elements.namedItem("confirm") as HTMLInputElement).checked = false;
    }
  }
  return <Section title="Competition settings" subtitle="Dates accept UTC or a numeric offset. Public dates are displayed in the event timezone.">
    <form className="form-stack" onSubmit={submit}>
      <div className="admin-fields">
        <label>Event name<input name="name" defaultValue={admin.event.name} required/></label>
        <label>Event timezone<input name="timezone" defaultValue={admin.event.timezone} required/></label>
        <label>Public contact email<input name="contact" type="email" defaultValue={admin.event.contact}/></label>
        <label>Minimum team size<input type="number" min={1} max={30} name="minTeam" defaultValue={admin.event.minTeam} required/></label>
        <label>Maximum team size<input type="number" min={1} max={30} name="maxTeam" defaultValue={admin.event.maxTeam} required/></label>
      </div>
      <fieldset className="admin-fields"><legend>Competition schedule</legend>
        {Object.entries(schedule).map(([key, title]) => <label key={key}>{title}<input name={key} defaultValue={admin.event[key as keyof typeof schedule]} required/></label>)}
      </fieldset>
      <fieldset className="admin-fields"><legend>Access &amp; publication</legend>
        {Object.entries(switches).map(([key, title]) => <label className="check" key={key}><input name={key} type="checkbox" defaultChecked={admin.event[key as keyof typeof switches]}/>{title}</label>)}
      </fieldset>
      <label>Competition rules<textarea rows={7} name="rules" maxLength={6000} defaultValue={admin.event.rules} required/></label>
      <ConfigRows title="Evaluation criteria" amount="Maximum score" records={criteria.map(record => ({ ...record, amount: record.max }))}
        update={records => setCriteria(records.map(({ key, label, amount }) => ({ key, label, max: amount })))} min={1}/>
      <ConfigRows title="Awards" amount="Prize amount (INR)" records={awards} update={setAwards} min={0}/>
      <label className="check"><input type="checkbox" name="confirm"/> I confirm changes to access, release timing, or competition phase.</label>
      <MagneticButton variant="gold" disabled={busy} loading={busy} loadingLabel="Saving…">Save Event Settings</MagneticButton>
    </form>
  </Section>;
}
function ConfigRows({ title, amount, records, update, min }: { title: string; amount: string; records: Event["awards"]; update: (value: Event["awards"]) => void; min: number }) {
  const change = (index: number, next: Partial<Event["awards"][number]>) => update(records.map((record, position) => position === index ? { ...record, ...next } : record));
  return <fieldset className="form-stack"><legend>{title}</legend>
    {records.map((record, index) => <div key={index} className="config-row">
      <label>Key<input required value={record.key} pattern="[a-z0-9]+(-[a-z0-9]+)*" onChange={e => change(index, { key: e.target.value })}/></label>
      <label>Label<input required value={record.label} onChange={e => change(index, { label: e.target.value })}/></label>
      <label>{amount}<input required type="number" min={min} value={record.amount} onChange={e => change(index, { amount: Number(e.target.value) })}/></label>
      <CinematicButton type="button" variant="secondary" disabled={records.length <= 1} onClick={() => update(records.filter((_, position) => position !== index))}>Remove</CinematicButton>
    </div>)}
    <CinematicButton type="button" variant="secondary" disabled={records.length >= 20} onClick={() => update([...records, { key: "", label: "", amount: min }])}><Plus size={15}/>Add row</CinematicButton>
  </fieldset>;
}

const blankChallenge: Challenge = { slug: "", name: "", summary: "", scenario: "", objectives: "", features: "", requirements: "", art: "custom", order: 10, hidden: true, custom: false };
function ChallengeEditor({ challenge, execute, busy, fresh = false }: { challenge: Challenge; execute: Execute; busy: boolean; fresh?: boolean }) {
  const [art, setArt] = useState(challenge.art);
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState<string[]>(challenge.art.startsWith("/") ? [challenge.art.split("/").pop()!] : []);
  return <form className="form-stack" onSubmit={async event => {
    event.preventDefault();
    if (uploading) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const next = { slug: field(data, "slug"), name: field(data, "name"), summary: field(data, "summary"), scenario: field(data, "scenario"),
      objectives: field(data, "objectives"), features: field(data, "features"), requirements: field(data, "requirements"),
      order: Number(field(data, "order")), hidden: data.has("hidden"), custom: data.has("custom"), art: uploaded[0] ? imageUrl(uploaded[0]) : art };
    const shortName = field(data, "shortName").trim() || undefined;
    const palette = challenge.palette?.map((_, index) => field(data, `color-${index}`));
    if (await execute("admin-challenge", { ...next, shortName, palette }, "Challenge saved.") && fresh) { form.reset(); setArt("custom"); setUploaded([]); }
  }}>
    <div className="admin-fields"><label>URL slug<input name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={challenge.slug} readOnly={!fresh} required/></label>
    <label>Challenge name<input name="name" maxLength={80} defaultValue={challenge.name} required/></label>
    <label>Display order<input type="number" min={0} max={1000} name="order" defaultValue={challenge.order} required/></label></div>
    {challenge.palette && <label>Short name in selector<input name="shortName" maxLength={80} defaultValue={challenge.shortName}/></label>}
    <label>Card summary<input name="summary" maxLength={170} defaultValue={challenge.summary} required/></label>
    {([["scenario", challenge.palette ? "Personality" : "Fictional scenario"], ["objectives", challenge.palette ? "Mission" : "Objectives"],
      ["features", challenge.palette ? "Palette guidance" : "Suggested features"], ["requirements", challenge.palette ? "Plot twist note" : "Functional requirements"]] as const).map(([key, label]) =>
      <label key={key}>{label}<textarea rows={3} name={key} defaultValue={challenge[key]} required/></label>)}
    {challenge.palette && <div className="admin-fields">
      {challenge.palette.map((color, index) => <label key={index}>Colour {index + 1}
        <input type="color" name={`color-${index}`} defaultValue={color}/>
      </label>)}
    </div>}
    <div className="admin-fields"><label>Built-in artwork<select disabled={uploading} value={art.startsWith("/") ? "custom" : art} onChange={e => { setArt(e.target.value); setUploaded([]); }}>
      {artNames.map(value => <option key={value}>{value}</option>)}
    </select></label><ImageInput ids={uploaded} onChange={setUploaded} onUploading={setUploading} label="Upload challenge artwork"/></div>
    <label className="check"><input type="checkbox" name="hidden" defaultChecked={challenge.hidden}/> Hide challenge from the public</label>
    <label className="check"><input type="checkbox" name="custom" defaultChecked={challenge.custom}/> Accept custom universe details</label>
    <MagneticButton variant="gold" disabled={busy || uploading} loading={busy} loadingLabel="Saving…">Save Challenge</MagneticButton>
  </form>;
}
function ChallengeRecord({ challenge, execute, busy, fresh = false }: { challenge: Challenge; execute: Execute; busy: boolean; fresh?: boolean }) {
  const [opened, setOpened] = useState(false);
  return <details className="workspace-record" onToggle={event => { if (event.currentTarget.open) setOpened(true); }}>
    {fresh
      ? <summary><strong><Plus size={16}/> New challenge</strong></summary>
      : <summary><strong>{challenge.name}</strong><span>{challenge.hidden ? "Hidden" : "Visible"} · order {challenge.order}</span></summary>}
    {opened && <ChallengeEditor challenge={challenge} fresh={fresh} execute={execute} busy={busy}/>}
  </details>;
}
function Challenges({ view, execute, busy }: Pick<AdminProps, "view" | "execute" | "busy">) {
  return <Section title="Challenge library">
    <ChallengeRecord challenge={blankChallenge} fresh execute={execute} busy={busy}/>
    {view.challenges.map(challenge => <ChallengeRecord key={challenge.slug} challenge={challenge} execute={execute} busy={busy}/>)}
  </Section>;
}

function Submissions({ admin, execute, busy }: Base) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [history, setHistory] = useState<Record<string, { version: number; date: string; data: Project }[]>>({});
  const relevant = admin.entries.filter(entry => (entry.team + " " + entry.data.title).toLowerCase().includes(query.toLowerCase())
    && (filter === "all" || (filter === "submitted" ? !!entry.submittedAt : !entry.submittedAt)));
  return <Section title="Competition submissions">
    <AnimatedTabIndicator className="cin-filter-pills" role="tablist" aria-label="Submission filters" activeKey={filter}>
      <button type="button" role="tab" aria-selected={filter === "all"} onClick={() => setFilter("all")}>All Submissions</button>
      <button type="button" role="tab" aria-selected={filter === "submitted"} onClick={() => setFilter("submitted")}>Final Submissions</button>
      <button type="button" role="tab" aria-selected={filter === "drafts"} onClick={() => setFilter("drafts")}>Drafts Only</button>
    </AnimatedTabIndicator>
    <div className="admin-toolbar">
      <SearchField title="Find submissions" query={query} setQuery={setQuery}/>
      <label>Status<select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All submissions</option><option value="submitted">Final submissions</option><option value="drafts">Drafts only</option></select></label>
      <CinematicButton variant="secondary" type="button" onClick={() => download("frame-submissions.json", relevant)}><Download size={15}/>Export Submissions</CinematicButton>
    </div>
    {!relevant.length && <p className="form-note">No matching submissions.</p>}
    {relevant.map(entry => {
      const project = entry.finalData ?? entry.data;
      return <details key={entry.id} className="workspace-record"><summary><strong>{project.title || "Untitled draft"}</strong> · {entry.team}
        <span>{entry.submittedAt ? entry.visible ? "Approved" : "Hidden" : "Draft"}</span></summary>
        <div className="form-stack">
          <p>{project.description}</p>
          <div className="button-row">
            {project.live && <a className="text-link" href={project.live} target="_blank" rel="noopener noreferrer">Visit website ↗</a>}
            {project.repo && <a className="text-link" href={project.repo} target="_blank" rel="noopener noreferrer">GitHub repository ↗</a>}
          </div>
          {project.thumbnail && /* eslint-disable-next-line @next/next/no-img-element */ <img className="project-hero admin-project-image" src={imageUrl(project.thumbnail)} alt="Submitted website screenshot" loading="lazy" decoding="async"/>}
          {project.demo && <p className="private-note"><strong>Private demo instructions</strong><br/>{project.demo}</p>}
          <div className="button-row">
            {entry.submittedAt && <CinematicButton type="button" variant="secondary" disabled={busy} onClick={() => void execute("admin-moderate", { entry: entry.id, visible: !entry.visible }, "Gallery visibility updated.")}>{entry.visible ? "Hide from Gallery" : "Approve for Gallery"}</CinematicButton>}
            <CinematicButton type="button" variant="secondary" disabled={busy} onClick={async () => {
              const data = await execute<{version: number; date: string; data: Project}[]>("admin-history", { entry: entry.id });
              if (data) setHistory(previous => ({ ...previous, [entry.id]: data }));
            }}>Load Revision History</CinematicButton>
          </div>
          {history[entry.id] && (history[entry.id].length ? <ul className="clean-list">{history[entry.id].map(revision => <li key={revision.version}>
            <strong>Revision {revision.version}</strong> · {formatDate(revision.date, admin.event.timezone)}<p>{revision.data.title}</p>
            <button className="text-link unstyled" onClick={() => download("frame-revision-" + revision.version + ".json", revision.data)}>Export revision <Download size={14}/></button></li>)}</ul> : <p className="form-note">No final revision yet.</p>)}
        </div>
      </details>;
    })}
  </Section>;
}

function Judging({ admin, execute, busy }: Base) {
  const entries = admin.entries.filter(entry => entry.finalData);
  const ranked = [...entries].sort((a, b) => (b.average ?? -1) - (a.average ?? -1));
  return <div className="workspace-columns wide">
    <Section title="Evaluation progress" subtitle="Scores average each active judge’s total. Projects are ranked once every assigned judge has submitted. Tied projects share a rank.">
      <div className="button-row"><CinematicButton type="button" variant="secondary" onClick={() => download("frame-results.json", {
        criteria: admin.event.criteria, scores: ranked.map(({ id, team, finalData, average, finished, assigned, rank }) => ({ id, team, title: finalData?.title, average, finished, assigned, rank })), winners: admin.awards
      })}><Download size={15}/>Export Results</CinematicButton><Link href="/workspace?section=event" className="text-link">Edit judging criteria <AnimatedIcon motion="right"><ArrowRight size={15}/></AnimatedIcon></Link></div>
      {!ranked.length && <p className="form-note">Final submissions will appear here.</p>}
      {ranked.map(entry => <details className="workspace-record" key={entry.id}><summary><strong>{entry.finalData?.title}</strong> · {entry.team}
        <span>{entry.average === null ? `${entry.finished}/${entry.assigned} complete` : `Rank ${entry.rank} · ${entry.average.toFixed(2)}${ranked.filter(item => item.rank === entry.rank).length > 1 ? " (tie)" : ""}`}</span></summary>
        {admin.assignments.filter(item => item.entry === entry.id).map(assignment => {
          const judge = admin.judges.find(item => item.id === assignment.judge)!;
          const result = admin.evaluations.find(item => item.judge === judge.id && item.entry === entry.id)?.data;
          return <div className="private-note" key={judge.id}><strong>{judge.email}</strong> · {result?.final ? "Final" : result ? "Draft" : "Pending"}
            {result && <><p>{admin.event.criteria.map(criterion => `${criterion.label} ${result.scores[criterion.key] ?? "–"}/${criterion.max}`).join(" · ")}</p><p>{result.feedback}</p></>}
            {!result && <button className="text-link unstyled" disabled={busy} onClick={() => void execute("admin-assign", { ...assignment, assigned: false }, "Assignment removed.")}>Remove assignment</button>}
          </div>;
        })}
      </details>)}
    </Section>
    <div className="form-stack">
      <Section title="Judge access">
        <form className="form-stack" onSubmit={async event => {
          event.preventDefault();
          const form = event.currentTarget;
          if (await execute("admin-judge-create", getAccount(new FormData(form)), "Judge account created.")) form.reset();
        }}><Credentials/><MagneticButton variant="gold" disabled={busy}><Plus size={16}/>Create Judge</MagneticButton></form>
        <ul className="clean-list">{admin.judges.map(judge => <li key={judge.id}>{judge.email} <button className="text-link unstyled" disabled={busy} onClick={() => void execute("admin-judge", { judge: judge.id, active: !judge.active }, "Judge access updated.")}>{judge.active ? "Disable" : "Enable"}</button></li>)}</ul>
      </Section>
      <Section title="Assign a project">
        <form className="form-stack" onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void execute("admin-assign", { judge: field(data, "judge"), entry: field(data, "entry"), assigned: true }, "Project assigned.");
        }}>
          <label>Judge<select aria-label="Judge" name="judge" required><option value="">Choose judge</option>{admin.judges.filter(judge => judge.active).map(judge => <option value={judge.id} key={judge.id}>{judge.email}</option>)}</select></label>
          <label>Project<select aria-label="Project" name="entry" required><option value="">Choose project</option>{entries.map(entry => <option value={entry.id} key={entry.id}>{entry.finalData?.title} · {entry.team}</option>)}</select></label>
          <MagneticButton variant="gold" disabled={busy}>Assign Project</MagneticButton>
        </form>
      </Section>
    </div>
  </div>;
}

function Winners({ admin, execute, busy }: Base) {
  return <Section title="Official awards" subtitle="Select winners and resolve tied scores using the judging records. Save each award before scheduling publication in Event Settings.">
    <div className="button-row"><CinematicButton variant="secondary" href="/workspace?section=ceremony"><AnimatedIcon motion="expand"><Expand size={15}/></AnimatedIcon>Private Ceremony</CinematicButton><Link href="/workspace?section=event" className="text-link">Publication settings <AnimatedIcon motion="right"><ArrowRight size={15}/></AnimatedIcon></Link></div>
    {admin.event.awards.map(award => <form className="award-editor" key={award.key} onSubmit={event => {
      event.preventDefault();
      void execute("admin-award", { key: award.key, entry: field(new FormData(event.currentTarget), "entry") }, "Award selection saved.");
    }}>
      <label>{award.label} · {money(award.amount)}<select name="entry" defaultValue={admin.awards[award.key] ?? ""}><option value="">No winner selected</option>
        {admin.entries.filter(entry => entry.finalData && entry.visible).map(entry => <option key={entry.id} value={entry.id}>{entry.finalData?.title} · {entry.team}{entry.rank ? " · rank " + entry.rank : ""}</option>)}</select></label>
      <MagneticButton variant="gold" disabled={busy || admin.event.resultsPublished}>Save Winner</MagneticButton>
    </form>)}
  </Section>;
}

export function AdminDashboard({ view, section, execute, busy }: AdminProps) {
  const admin = view.admin!;
  const props = { admin, execute, busy };
  if (section === "event") return <EventSettings {...props}/>;
  if (section === "teams") return <Teams {...props}/>;
  if (section === "challenges") return <Challenges view={view} execute={execute} busy={busy}/>;
  if (section === "submissions") return <Submissions {...props}/>;
  if (section === "judging") return <Judging {...props}/>;
  if (section === "awards") return <Winners {...props}/>;
  if (section === "audit") return <Section title="Competition audit log" subtitle="The most recent changes to competition operations.">
    {admin.audit.length ? <ul className="clean-list">{admin.audit.map((item, index) => <li key={index}><strong>{item.message}</strong><br/><time dateTime={item.date}>{formatDate(item.date, admin.event.timezone)}</time></li>)}</ul> : <p>No administrative changes have been recorded yet.</p>}
  </Section>;
  const stats = [
    ["Registered Teams", admin.teams.length], ["Final Submissions", view.event.stats.submissions],
    ["Awaiting Submission", admin.teams.length - view.event.stats.submissions], ["Fully Evaluated", admin.entries.filter(entry => entry.average !== null).length],
    ["Registered Judges", admin.judges.length], ["Showcase Views", view.event.stats.views]
  ] as const;
  return <div className="workspace-columns wide">
    <Section title="Competition overview">
      <div className="overview-stats">
        {stats.map(([label, value]) => (
          <ReactiveSpotlight as="div" intensity="subtle" border={["cursor"]} className="panel" key={label}>
            <strong><AnimatedCounter value={value}/></strong>
            <span>{label}</span>
          </ReactiveSpotlight>
        ))}
      </div>
    </Section>
    <Section title="Publish announcement" subtitle="Announcements appear in the public notification menu and team dashboards.">
      <form className="form-stack" onSubmit={async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        if (await execute("admin-announce", { title: field(data, "title"), message: field(data, "message") }, "Announcement published.")) form.reset();
      }}><label>Announcement title<input name="title" required maxLength={100}/></label><label>Message<textarea name="message" rows={5} required maxLength={3000}/></label>
        <MagneticButton variant="gold" disabled={busy}>Publish Announcement</MagneticButton></form>
    </Section>
  </div>;
}
