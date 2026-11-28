"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CircleAlert, Clapperboard, ClipboardCheck, FileUp, Film, LogOut, Save, X } from "lucide-react";
import { type Project, type Workspace } from "@/lib/model";
import { emptyProject, formatDate, imageUrl, lines, tags } from "@/lib/display";
import { AdminDashboard } from "./admin";
import { api, Tags } from "./public";
import { useEvent } from "./shell";
import {
  AnimatedCheck,
  AnimatedIcon,
  AnimatedTabIndicator,
  CinematicButton,
  MagneticButton,
  ReactiveSpotlight
} from "./motion";

export type Execute = <T = Record<string, never>>(action: string, data: unknown, confirmation?: string) => Promise<T | undefined>;

export function ImageInput({ label, ids, onChange, max = 1, thumbnail = false }: {
  label: string; ids: string[]; onChange: (ids: string[]) => void; max?: number; thumbnail?: boolean;
}) {
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [crop, setCrop] = useState(thumbnail);
  const [preview, setPreview] = useState("");
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const full = max > 1 && ids.length >= max;

  function send(file: File) {
    if (progress !== null || full) return;
    if (file.size > 8 * 1024 * 1024) { setMessage("Select a file smaller than 8 MB."); return; }
    const form = new FormData();
    form.append("image", file);
    form.append("crop", String(crop));
    const local = URL.createObjectURL(file);
    setPreview(local); setProgress(0); setMessage("");
    const request = new XMLHttpRequest();
    request.open("POST", "/api/media");
    request.responseType = "json";
    request.upload.onprogress = event => { if (event.lengthComputable) setProgress(Math.round(event.loaded / event.total * 100)); };
    request.onload = () => {
      if (request.status === 201 && request.response?.id) onChange(max === 1 ? [request.response.id] : [...ids, request.response.id]);
      else setMessage(request.response?.error || "The upload failed.");
    };
    request.onerror = () => setMessage("The upload failed. Check your connection and try again.");
    request.onloadend = () => { URL.revokeObjectURL(local); setPreview(""); setProgress(null); };
    request.send(form);
  }

  return <div className="image-field">
    <p><strong>{label}</strong></p>
    {!!ids.length && <div className="uploaded-images">{ids.map((id, index) => <div key={id}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imageUrl(id)} alt={label + " " + (index + 1)}/><button type="button" className="icon-button" aria-label={"Remove " + label + " " + (index + 1)} onClick={() => onChange(ids.filter(item => item !== id))}><X size={15}/></button></div>)}</div>}
    {!full && <label
      className="drop-area"
      data-dragging={dragging ? "true" : undefined}
      onDragEnter={e => { e.preventDefault(); dragDepth.current += 1; setDragging(true); }}
      onDragOver={e => e.preventDefault()}
      onDragLeave={() => { dragDepth.current = Math.max(0, dragDepth.current - 1); if (dragDepth.current === 0) setDragging(false); }}
      onDrop={e => { e.preventDefault(); dragDepth.current = 0; setDragging(false); if (e.dataTransfer.files[0]) send(e.dataTransfer.files[0]); }}
    >
      {preview ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={preview} alt="Upload preview"/> : <FileUp size={22}/>}
      <span>{dragging ? "Release to frame this shot" : max === 1 && ids.length ? "Replace screenshot" : "Choose or drop an image"}</span>
      <small>JPEG, PNG, WebP or AVIF · up to 8 MB</small>
      <input type="file" aria-label={label} accept="image/jpeg,image/png,image/webp,image/avif" disabled={progress !== null} onChange={e => { if (e.target.files?.[0]) send(e.target.files[0]); e.target.value = ""; }}/>
    </label>}
    {thumbnail && <label className="check form-note"><input type="checkbox" checked={crop} onChange={e => setCrop(e.target.checked)}/>Centre crop to 16:9</label>}
    {progress !== null && <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
      <progress max={100} value={progress} aria-label="Upload progress" style={{ flex: 1 }}/>
      <small className="form-note">{progress}%</small>
    </div>}
    {message && <p className="error" role="alert"><CircleAlert size={16}/> {message}</p>}
  </div>;
}

export function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return <ReactiveSpotlight as="section" intensity="subtle" border={["cursor"]} className="workspace-panel panel">
    <header><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</header>
    {children}
  </ReactiveSpotlight>;
}

export function TeamFields({ team, limits }: { team?: Workspace["team"]; limits?: [number, number] }) {
  return <>
    <label>Team name<input name="name" required maxLength={90} defaultValue={team?.name}/></label>
    <label>Team leader<input name="leader" required maxLength={90} defaultValue={team?.leader}/></label>
    <label>Additional members <small>{limits ? `One per line. Team size ${limits[0]}–${limits[1]}, including the leader.` : "One per line"}</small><textarea rows={3} name="members" defaultValue={team?.members.join("\n")}/></label>
    <label>Institution <small>Optional</small><input name="institution" maxLength={140} defaultValue={team?.institution}/></label>
  </>;
}
export const field = (data: FormData, name: string) => String(data.get(name) ?? "");
export function teamFields(data: FormData) {
  return { name: field(data, "name"), leader: field(data, "leader"), members: lines(field(data, "members")), institution: field(data, "institution") };
}

function Submission({ view, chosen, execute, busy }: { view: Workspace; chosen: string; execute: Execute; busy: boolean }) {
  const [project, setProject] = useState<Project>(() => {
    const current = view.entry?.data ?? { ...emptyProject, challenge: view.team?.selected || view.challenges.find(item => item.custom)?.slug || view.challenges[0]?.slug || emptyProject.challenge };
    return view.challenges.some(item => item.slug === chosen) ? { ...current, challenge: chosen } : current;
  });
  const [step, setStep] = useState(0);
  const [technologyText, setTechnologyText] = useState(project.technologies.join(", "));
  const [receipt, setReceipt] = useState<{ id: string; submittedAt: string; title: string } | null>(null);
  const event = useEvent();
  const editable = !!view.editable && (event.open || (!!view.team?.exceptionUntil && view.team.exceptionUntil > event.now && !event.galleryOpen));
  const challenge = view.challenges.find(item => item.slug === project.challenge);
  const update = <K extends keyof Project,>(key: K, value: Project[K]) => setProject(previous => ({ ...previous, [key]: value }));
  const savedFinal = view.entry?.finalData;
  async function save(final: boolean) {
    const result = await execute<{ id: string; submittedAt: string | null }>("submission", {
      project: { ...project, technologies: tags(technologyText) }, final, updatedAt: view.entry?.updatedAt ?? null
    }, final ? "Final project submitted." : "Draft saved.");
    if (final && result?.submittedAt) setReceipt({ id: result.id, submittedAt: result.submittedAt, title: project.title });
  }
  return <Section title="Project submission" subtitle={savedFinal ? "A final version is on file. Saved drafts stay separate until you submit a new revision." : "Save your progress at any step. Only a final submission enters the competition."}>
    {!editable && <p className="form-note"><CircleAlert size={17}/> This submission is read-only.</p>}
    <AnimatedTabIndicator className="workspace-steps" aria-label="Submission steps" activeKey={step}>
      {["Project information", "Links & assets", "Preview & submit"].map((label, index) =>
        <button type="button" key={label} aria-current={step === index ? "step" : undefined} onClick={() => setStep(index)}><span>{index + 1}</span>{label}</button>)}
    </AnimatedTabIndicator>
    <form className="form-stack" onSubmit={e => { e.preventDefault(); if (step < 2) setStep(step + 1); }}>
      {step === 0 && <fieldset key="step-0" disabled={!editable || busy} className="form-stack cin-step-pane">
        <label>Team name<input readOnly value={view.team?.name}/></label>
        <label>Project title<input maxLength={100} value={project.title} onChange={e => update("title", e.target.value)}/></label>
        <label>Selected challenge<select value={project.challenge} onChange={e => update("challenge", e.target.value)}>
          {!challenge && <option value={project.challenge}>{project.challenge}</option>}{view.challenges.map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}
        </select></label>
        {challenge?.custom && <label>Custom movie or character<input maxLength={120} value={project.customUniverse} onChange={e => update("customUniverse", e.target.value)}/></label>}
        <label>Fictional scenario<textarea rows={4} maxLength={2500} value={project.scenario} onChange={e => update("scenario", e.target.value)}/></label>
        <label>Project description<textarea rows={5} maxLength={4500} value={project.description} onChange={e => update("description", e.target.value)}/></label>
      </fieldset>}
      {step === 1 && <fieldset key="step-1" disabled={!editable || busy} className="form-stack cin-step-pane">
        <label>Live website URL<input type="url" value={project.live} onChange={e => update("live", e.target.value)} placeholder="https://"/></label>
        <label>Source repository URL {event.requireRepo ? <small>Required for final submission</small> : <small>Optional · public if provided</small>}<input type="url" value={project.repo} onChange={e => update("repo", e.target.value)}/></label>
        <label>Git commit hash <small>Optional</small><input maxLength={64} value={project.commit} onChange={e => update("commit", e.target.value)}/></label>
        <label>Technologies used <small>Separate technologies with commas.</small><input value={technologyText} onChange={e => setTechnologyText(e.target.value)}/></label>
        <ImageInput label="Website thumbnail" ids={project.thumbnail ? [project.thumbnail] : []} thumbnail onChange={ids => update("thumbnail", ids[0] || "")}/>
        <ImageInput label="Additional screenshots" ids={project.screenshots} max={5} onChange={ids => update("screenshots", ids)}/>
        <label>Demo video URL <small>Optional · public if provided</small><input type="url" value={project.video} onChange={e => update("video", e.target.value)}/></label>
        <label>Judge-only access instructions <small>Optional · visible to assigned judges and administrators</small><textarea rows={4} maxLength={2000} value={project.demo} onChange={e => update("demo", e.target.value)}/></label>
      </fieldset>}
      {step === 2 && <div key="step-2" className="form-stack cin-step-pane">
        <div className="submission-preview panel">
          {project.thumbnail && /* eslint-disable-next-line @next/next/no-img-element */ <img src={imageUrl(project.thumbnail)} alt="Project thumbnail preview"/>}
          <div><p className="eyebrow">{challenge?.custom ? project.customUniverse : challenge?.name}</p><h3>{project.title || "Project title"}</h3><p>{view.team?.name}</p>
            <p>{project.description || "Add a description to preview your project here."}</p>{project.scenario && <p>{project.scenario}</p>}<Tags values={tags(technologyText)}/>
            <p className="form-note">{project.live}</p>{project.repo && <p className="form-note">{project.repo}</p>}{project.video && <p className="form-note">{project.video}</p>}
            <div className="uploaded-images">{project.screenshots.map((image, index) =>
              // eslint-disable-next-line @next/next/no-img-element
              <img key={image} src={imageUrl(image)} alt={`Additional screenshot ${index + 1}`}/>)}</div>
          </div>
        </div>
        <label className="check"><input type="checkbox" disabled={!editable || busy} checked={project.agreed} onChange={e => update("agreed", e.target.checked)}/><span>I have read and agree to the <Link href="/rules" className="text-link" target="_blank" rel="noopener">competition rules</Link>.</span></label>
      </div>}
      <div className="button-row">
        {step > 0 && <CinematicButton type="button" variant="secondary" onClick={() => setStep(step - 1)}><AnimatedIcon motion="left"><ArrowLeft size={15}/></AnimatedIcon> Back</CinematicButton>}
        {step < 2 && <CinematicButton variant="secondary">Continue <AnimatedIcon motion="right"><ArrowRight size={15}/></AnimatedIcon></CinematicButton>}
        {editable && <><CinematicButton type="button" variant="secondary" disabled={busy} onClick={() => void save(false)}><Save size={16}/>Save Draft</CinematicButton>
        {step === 2 && <MagneticButton type="button" variant="gold" disabled={busy || !project.agreed} loading={busy} onClick={() => void save(true)}><ClipboardCheck size={17}/> Submit Final Project</MagneticButton>}</>}
      </div>
    </form>
    {(receipt || view.entry?.submittedAt) && <div className={receipt ? "receipt panel receipt--premiere" : "receipt panel"}>
      <div className="receipt-slate"><Clapperboard size={13}/> Official Premiere Entry</div>
      <h3><AnimatedCheck size={19} animate={!!receipt}/> Submission confirmation</h3>
      {(receipt?.title || view.entry?.finalData?.title) && <p>Project <strong>{receipt?.title || view.entry?.finalData?.title}</strong></p>}
      <p>Team <strong>{view.team?.name}</strong></p><p>Submission ID <code>{receipt?.id ?? view.entry?.id}</code></p>
      <p>Submitted <time>{formatDate((receipt?.submittedAt ?? view.entry?.submittedAt)!, event.timezone)}</time></p>
      <p className="form-note">Next steps: You may submit updated revisions before the deadline, or preview the showcase once The Premiere opens.</p>
      <CinematicButton variant="outlined" type="button" onClick={() => window.print()}>Print receipt</CinematicButton>
      {!!view.revisions?.length && <details><summary>Revision history</summary><ul>{view.revisions.map(item => <li key={item.version}>Revision {item.version} · {formatDate(item.date, event.timezone)}</li>)}</ul></details>}
    </div>}
  </Section>;
}

function TeamDashboard({ view, section, chosen, execute, busy }: { view: Workspace; section: string; chosen: string; execute: Execute; busy: boolean }) {
  const { team, entry } = view;
  if (!team) return <p className="error">Your account is missing a team. Contact an organiser.</p>;
  if (section === "submission") return <Submission view={view} chosen={chosen} execute={execute} busy={busy}/>;
  if (section === "team") return <Section title="Team information">
    <form className="form-stack" onSubmit={e => { e.preventDefault(); void execute("team", teamFields(new FormData(e.currentTarget)), "Team information updated."); }}>
      <fieldset className="form-stack" disabled={busy || !view.editable}><TeamFields team={team} limits={[view.event.minTeam, view.event.maxTeam]}/></fieldset>
      <p className="form-note">Team ID <code>{team.id}</code> · {view.actor.email}</p>
      {view.editable && <MagneticButton variant="gold" loading={busy} loadingLabel="Saving…">Save Team</MagneticButton>}
    </form>
  </Section>;
  const challenge = view.challenges.find(item => item.slug === team.selected);
  return <div className="workspace-columns">
    <Section title={team.name} subtitle={view.event.phase}>
      <dl className="record"><dt>Team leader</dt><dd>{team.leader}</dd><dt>Challenge</dt><dd>{challenge?.name || "Choose your universe"}</dd>
      <dt>Submission status</dt><dd>{entry?.submittedAt ? "Final project submitted" : entry ? "Draft saved" : "No submission yet"}</dd>
      <dt>Deadline</dt><dd>{formatDate(view.event.deadline, view.event.timezone)}</dd></dl>
      {view.editable && !!view.challenges.length && <form className="form-stack team-choice" onSubmit={e => {
        e.preventDefault();
        void execute("choose", { challenge: field(new FormData(e.currentTarget), "challenge") }, "Team challenge set.");
      }}><label>Choose a team challenge<select name="challenge" defaultValue={team.selected ?? ""} required>
        <option value="">Select a universe</option>{view.challenges.map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}
      </select></label><CinematicButton variant="secondary" disabled={busy}>Set Team Challenge</CinematicButton></form>}
      <div className="button-row"><MagneticButton variant="gold" href="/workspace?section=submission">{entry ? "Open Submission" : "Start Submission"}<AnimatedIcon motion="right"><ArrowRight size={16}/></AnimatedIcon></MagneticButton><Link href="/challenges" className="text-link">Explore challenges</Link></div>
    </Section>
    <Section title="Competition updates">
      {view.event.announcements.length ? <ul className="clean-list">{view.event.announcements.map(item => <li key={item.title + item.date}><strong>{item.title}</strong><p>{item.message}</p></li>)}</ul> : <p className="form-note">No announcements yet.</p>}
      <p><Link href="/rules" className="text-link">Review competition rules <AnimatedIcon motion="right"><ArrowRight size={15}/></AnimatedIcon></Link></p>
    </Section>
  </div>;
}

function JudgeDashboard({ view, execute, busy }: { view: Workspace; execute: Execute; busy: boolean }) {
  const [filter, setFilter] = useState<"all" | "pending" | "final">("all");
  const assignments = view.assignments ?? [];
  const filtered = assignments.filter(item =>
    filter === "all" ? true : filter === "final" ? !!item.evaluation?.final : !item.evaluation?.final
  );

  return <Section title="Assigned projects" subtitle={`${assignments.filter(item => item.evaluation?.final).length} of ${assignments.length} evaluations submitted.`}>
    {!view.editable && <p className="form-note">Evaluations can be edited during the judging window.</p>}
    {assignments.length > 0 && (
      <AnimatedTabIndicator className="cin-filter-pills" role="tablist" aria-label="Evaluation status filters" activeKey={filter}>
        <button type="button" role="tab" aria-selected={filter === "all"} onClick={() => setFilter("all")}>All Assigned ({assignments.length})</button>
        <button type="button" role="tab" aria-selected={filter === "pending"} onClick={() => setFilter("pending")}>Pending / Draft</button>
        <button type="button" role="tab" aria-selected={filter === "final"} onClick={() => setFilter("final")}>Finalized</button>
      </AnimatedTabIndicator>
    )}
    {!assignments.length && <p className="form-note">No projects assigned yet.</p>}
    {assignments.length > 0 && !filtered.length && <p className="form-note">No assignments in this status filter.</p>}
    {filtered.map(({ entry, team, evaluation }) => {
      const project = entry.finalData!;
      return <details key={entry.id} className="workspace-record">
        <summary><strong>{project.title}</strong> · {team} <span>{evaluation?.final ? "Final" : evaluation ? "Draft" : "Pending"}</span></summary>
        <div className="judge-project">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="project-hero" src={imageUrl(project.thumbnail)} alt={project.title + " website screenshot"}/>
          <p>{project.description}</p>{project.scenario && <p>{project.scenario}</p>}<Tags values={project.technologies}/>
          <div className="button-row"><CinematicButton variant="secondary" href={project.live} target="_blank" rel="noopener noreferrer">Launch Website</CinematicButton>
            {project.repo && <a className="text-link" href={project.repo} target="_blank" rel="noopener noreferrer">Source repository</a>}
            {project.video && <a className="text-link" href={project.video} target="_blank" rel="noopener noreferrer">Demo video</a>}
            {project.commit && <code>{project.commit}</code>}</div>
          <div className="uploaded-images">{project.screenshots.map((id, index) =>
            // eslint-disable-next-line @next/next/no-img-element
            <a key={id} href={imageUrl(id)} target="_blank" rel="noopener noreferrer"><img src={imageUrl(id)} alt={`Screenshot ${index + 1}`}/></a>)}</div>
          {project.demo && <p className="private-note"><strong>Private demo instructions</strong><br/>{project.demo}</p>}
          <form className="form-stack" onSubmit={e => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const final = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "final";
            const scores = Object.fromEntries((view.criteria ?? []).flatMap(criterion => field(data, criterion.key) === "" ? [] : [[criterion.key, Number(field(data, criterion.key))]]));
            void execute("evaluation", { entry: entry.id, scores, feedback: field(data, "feedback"), final }, final ? "Evaluation submitted." : "Evaluation draft saved.");
          }}>
            <fieldset disabled={busy || !view.editable || evaluation?.final} className="form-stack">
              <div className="score-grid">{view.criteria?.map(criterion => <label key={criterion.key}>{criterion.label} (out of {criterion.max})<input name={criterion.key} type="number" min={0} max={criterion.max} defaultValue={evaluation?.scores[criterion.key]}/></label>)}</div>
              <label>Private feedback<textarea name="feedback" maxLength={4500} rows={4} defaultValue={evaluation?.feedback}/></label>
              <div className="button-row"><CinematicButton variant="secondary" value="draft">Save Evaluation Draft</CinematicButton><MagneticButton variant="gold" value="final">Submit Evaluation</MagneticButton></div>
            </fieldset>
          </form>
        </div>
      </details>;
    })}
  </Section>;
}

const tabs = {
  team: [["overview", "Overview"], ["submission", "Submission"], ["team", "Team"]],
  judge: [["overview", "Evaluations"]],
  admin: [["overview", "Overview"], ["event", "Event Settings"], ["teams", "Teams"], ["challenges", "Challenges"], ["submissions", "Submissions"], ["judging", "Judging"], ["awards", "Awards"], ["audit", "Audit Log"]]
};
export function WorkspaceView({ initial, section, chosen }: { initial: Workspace; section: string; chosen: string }) {
  const [view, setView] = useState(initial);
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const effectiveSection = tabs[view.actor.role].some(([key]) => key === section) ? section : "overview";
  async function execute<T,>(action: string, data: unknown, confirmation?: string) {
    setBusy(true); setNotice(null);
    try {
      const result = await api<T>(action, data);
      if (action === "logout") { router.replace("/"); router.refresh(); return result; }
      if (confirmation) setNotice({ text: confirmation, ok: true });
      if (action !== "admin-history") {
        setView(await api<Workspace>("workspace"));
        router.refresh();
      }
      return result;
    } catch (error) { setNotice({ text: (error as Error).message, ok: false }); return undefined; }
    finally { setBusy(false); }
  }
  const title = view.actor.role === "admin" ? "Competition Control" : view.actor.role === "judge" ? "Judging Room" : "Team Dashboard";
  return <div className="workspace">
    <header className="page-heading workspace-heading"><div><p className="eyebrow"><Film size={14}/> FRAME Workspace</p><h1>{title}.</h1><p>{view.event.phase}</p></div>
      <CinematicButton variant="secondary" disabled={busy} onClick={() => void execute("logout", {})}>Sign Out <LogOut size={15}/></CinematicButton>
    </header>
    <AnimatedTabIndicator as="nav" className="workspace-tabs" aria-label="Workspace sections" activeKey={effectiveSection}>
      {tabs[view.actor.role].map(([key, label]) => <Link key={key} href={"/workspace?section=" + key} aria-current={effectiveSection === key ? "page" : undefined} onClick={() => setNotice(null)}>{label}</Link>)}
    </AnimatedTabIndicator>
    {notice && <p className={notice.ok ? "success" : "error"} role={notice.ok ? "status" : "alert"}>{notice.ok ? <AnimatedCheck size={16}/> : <CircleAlert size={16}/>}{notice.text}</p>}
    {view.actor.role === "team" && <TeamDashboard key={effectiveSection + chosen} view={view} section={effectiveSection} chosen={chosen} execute={execute} busy={busy}/>}
    {view.actor.role === "judge" && <JudgeDashboard view={view} execute={execute} busy={busy}/>}
    {view.actor.role === "admin" && <AdminDashboard key={effectiveSection} view={view} section={effectiveSection} execute={execute} busy={busy}/>}
  </div>;
}
