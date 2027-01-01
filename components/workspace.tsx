"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, CircleAlert, Clapperboard, ClipboardCheck, FileUp, Film, LogOut, Save, X } from "lucide-react";
import { type Project, type Workspace } from "@/lib/model";
import { emptyProject, formatDate, hasValidProjectUrl, imageUrl, tags } from "@/lib/display";
import { AdminDashboard } from "./admin";
import { ChallengeWheel } from "./challenge-wheel";
import { readTeamMembers, TeamMembers } from "./team-members";
import { api, Tags } from "./public";
import { publishEvent, useEvent } from "./shell";
import {
  AnimatedCheck,
  AnimatedIcon,
  AnimatedTabIndicator,
  CinematicButton,
  MagneticButton,
  ReactiveSpotlight
} from "./motion";

export type Execute = <T = Record<string, never>>(action: string, data: unknown, confirmation?: string, onSaved?: (result: T) => void) => Promise<T | undefined>;

const maxUploadBytes = 8 * 1024 * 1024;
const resizeThreshold = 4 * 1024 * 1024;

async function prepareUpload(file: File): Promise<Blob> {
  if (file.size <= resizeThreshold) return file;
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1700 / bitmap.width, 1440 / bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const image = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.92));
    return image && image.size < file.size ? image : file;
  } finally { bitmap.close(); }
}

export function ImageInput({ label, ids, onChange, onUploading, max = 1, thumbnail = false }: {
  label: string; ids: string[]; onChange: (ids: string[]) => void; onUploading: (uploading: boolean) => void; max?: number; thumbnail?: boolean;
}) {
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [crop, setCrop] = useState(thumbnail);
  const [preview, setPreview] = useState("");
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const full = max > 1 && ids.length >= max;

  const sending = useRef(false);
  async function send(file: File) {
    if (sending.current || full) return;
    if (file.size > maxUploadBytes) { setMessage("Select a file smaller than 8 MB."); return; }
    sending.current = true;
    onUploading(true);
    setProgress(0);
    setMessage("");
    let local = "";
    try {
      const image = await prepareUpload(file).catch(() => file);
      const form = new FormData();
      form.append("image", image, file.name);
      form.append("crop", String(crop));
      local = URL.createObjectURL(image);
      setPreview(local);
      const id = await new Promise<string>((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open("POST", "/api/media");
        request.responseType = "json";
        request.timeout = 45_000;
        request.upload.onprogress = event => {
          if (event.lengthComputable) setProgress(Math.round(event.loaded / event.total * 100));
        };
        request.onload = () => {
          if (request.status === 201 && request.response?.id) resolve(request.response.id);
          else reject(new Error(request.response?.error || (request.status === 413
            ? "This deployment could not accept the image. Try a smaller image."
            : "The upload failed.")));
        };
        request.onerror = () => reject(new Error("The upload failed. Check your connection and try again."));
        request.ontimeout = () => reject(new Error("The upload timed out. Try again."));
        request.send(form);
      });
      onChange(max === 1 ? [id] : [...ids, id]);
    } catch (error) { setMessage((error as Error).message); }
    finally {
      if (local) URL.revokeObjectURL(local);
      setPreview("");
      setProgress(null);
      sending.current = false;
      onUploading(false);
    }
  }

  return <div className="image-field">
    <p><strong>{label}</strong></p>
    {!!ids.length && <div className="uploaded-images">{ids.map((id, index) => <div key={id}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imageUrl(id)} alt={label + " " + (index + 1)}/><button type="button" className="icon-button" disabled={progress !== null} aria-label={"Remove " + label + " " + (index + 1)} onClick={() => onChange(ids.filter(item => item !== id))}><X size={15}/></button></div>)}</div>}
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
    <TeamMembers members={team?.members} limits={limits}/>
    <label>Institution <small>Optional</small><input name="institution" maxLength={140} defaultValue={team?.institution}/></label>
    <label>Team description <small>Optional</small><textarea name="description" rows={3} maxLength={2000} defaultValue={team?.description}/></label>
  </>;
}
export const field = (data: FormData, name: string) => String(data.get(name) ?? "");
export function teamFields(data: FormData) {
  return { name: field(data, "name"), leader: field(data, "leader"), members: readTeamMembers(data), institution: field(data, "institution"), description: field(data, "description") };
}

function Submission({ view, assigned, execute, busy }: { view: Workspace; assigned: string; execute: Execute; busy: boolean }) {
  const [project, setProject] = useState<Project>(() => ({ ...(view.entry?.data ?? emptyProject), challenge: assigned }));
  const [step, setStep] = useState(0);
  const [thumbnailUploading, setThumbnailUploading] = useState(false);
  const [screenshotsUploading, setScreenshotsUploading] = useState(false);
  const uploading = thumbnailUploading || screenshotsUploading;
  const [formError, setFormError] = useState("");
  const [technologyText, setTechnologyText] = useState(project.technologies.join(", "));
  const [receipt, setReceipt] = useState<{ id: string; submittedAt: string; title: string } | null>(null);
  const event = useEvent();
  const exceptionOpen = !!view.editable && !!view.team?.exceptionUntil && view.team.exceptionUntil > event.now && !event.galleryOpen;
  const editable = event.open || exceptionOpen;
  const challenge = view.assignedChallenge;
  const update = <K extends keyof Project,>(key: K, value: Project[K]) => setProject(previous => ({ ...previous, [key]: value }));
  const savedFinal = view.entry?.finalData;
  async function save(final: boolean) {
    if (!editable || uploading) return;
    setFormError("");
    if (final) {
      if (!project.title.trim() || !project.description.trim() || (challenge?.custom && (!project.customUniverse.trim() || !project.scenario.trim()))) {
        setStep(0);
        setFormError("Complete the required project information before submitting.");
        return;
      }
      if (!hasValidProjectUrl(project.live) || (project.repo ? !hasValidProjectUrl(project.repo, true) : event.requireRepo) ||
          (project.video && !hasValidProjectUrl(project.video)) || !project.thumbnail) {
        setStep(1);
        setFormError("Check the project links and add a website thumbnail before submitting.");
        return;
      }
    }
    const result = await execute<{ id: string; submittedAt: string | null }>("submission", {
      project: { ...project, technologies: tags(technologyText) },
      final,
      updatedAt: view.entry?.updatedAt ?? null
    }, final ? "Final project submitted." : "Draft saved.");
    if (final && result?.submittedAt) setReceipt({ id: result.id, submittedAt: result.submittedAt, title: project.title });
  }
  return <Section title="Project submission" subtitle={savedFinal ? "A final version is on file. Saved drafts stay separate until you submit a new revision." : "Save your progress at any step. Only a final submission enters the competition."}>
    {!editable && <p className="form-note"><CircleAlert size={17}/> This submission is read-only.</p>}
    <AnimatedTabIndicator className="workspace-steps" aria-label="Submission steps" activeKey={step}>
      {["Project information", "Links & assets", "Preview & submit"].map((label, index) =>
        <button type="button" key={label} disabled={uploading} aria-current={step === index ? "step" : undefined} onClick={() => setStep(index)}><span>{index + 1}</span>{label}</button>)}
    </AnimatedTabIndicator>
    <form className="form-stack" onSubmit={e => { e.preventDefault(); if (step < 2 && !uploading) setStep(step + 1); }}>
      {step === 0 && <fieldset key="step-0" disabled={!editable || busy} className="form-stack cin-step-pane">
        <label>Team name<input readOnly value={view.team?.name}/></label>
        <label>Project title<input required maxLength={100} value={project.title} onChange={e => update("title", e.target.value)}/></label>
        <label>Assigned character pair<input readOnly value={challenge?.name ?? project.challenge}/></label>
        {challenge?.custom && <label>Custom movie or character<input maxLength={120} value={project.customUniverse} onChange={e => update("customUniverse", e.target.value)}/></label>}
        <label>{challenge?.palette ? "Character inspiration" : "Fictional scenario"}<textarea rows={4} maxLength={2500} value={project.scenario} onChange={e => update("scenario", e.target.value)}/></label>
        <label>Project description<textarea required rows={5} maxLength={4500} value={project.description} onChange={e => update("description", e.target.value)}/></label>
      </fieldset>}
      {step === 1 && <fieldset key="step-1" disabled={!editable || busy} className="form-stack cin-step-pane">
        <label>Live website URL<input type="url" required value={project.live} onChange={e => update("live", e.target.value)} placeholder="https://"/></label>
        <label>GitHub repository URL <small>{event.requireRepo ? "Required" : "Optional"} · use a public GitHub repo</small><input type="url" required={event.requireRepo} value={project.repo} onChange={e => update("repo", e.target.value)} placeholder="https://github.com/username/repository"/></label>
        <label>Technologies used <small>Separate technologies with commas.</small><input value={technologyText} onChange={e => setTechnologyText(e.target.value)}/></label>
        <ImageInput label="Website thumbnail" ids={project.thumbnail ? [project.thumbnail] : []} thumbnail onUploading={setThumbnailUploading} onChange={ids => update("thumbnail", ids[0] || "")}/>
        <label>Git commit hash <small>Optional</small><input maxLength={64} value={project.commit} onChange={e => update("commit", e.target.value)}/></label>
        <small className="form-note">Additional screenshots are optional. Add up to five, one at a time.</small>
        <ImageInput label="Additional screenshots" ids={project.screenshots ?? []} max={5}
          onUploading={setScreenshotsUploading} onChange={ids => update("screenshots", ids)}/>
        <label>Demo video URL <small>Optional · public if provided</small><input type="url" value={project.video} onChange={e => update("video", e.target.value)}/></label>
        <label>Judge-only access instructions <small>Optional · visible to assigned judges and administrators</small><textarea rows={4} maxLength={2000} value={project.demo} onChange={e => update("demo", e.target.value)}/></label>
      </fieldset>}
      {step === 2 && <div key="step-2" className="form-stack cin-step-pane">
        <div className="submission-preview panel">
          {project.thumbnail && /* eslint-disable-next-line @next/next/no-img-element */ <img src={imageUrl(project.thumbnail)} alt="Project thumbnail preview"/>}
          <div><p className="eyebrow">{challenge?.custom ? project.customUniverse : challenge?.name}</p><h3>{project.title || "Project title"}</h3><p>{view.team?.name}</p>
            <p>{project.description || "Add a description to preview your project here."}</p>{project.scenario && <p>{project.scenario}</p>}<Tags values={tags(technologyText)}/>
            <p className="form-note">{project.live}</p>{project.repo && <p className="form-note">{project.repo}</p>}{project.video && <p className="form-note">{project.video}</p>}
            {project.commit && <p className="form-note">Commit <code>{project.commit}</code></p>}
            {!!project.screenshots?.length && <p className="form-note">Additional screenshots {project.screenshots.length}</p>}
          </div>
        </div>
        <label className="check"><input type="checkbox" disabled={!editable || busy} checked={project.agreed} onChange={e => update("agreed", e.target.checked)}/><span>I have read and agree to the <Link href="/rules" className="text-link" target="_blank" rel="noopener">competition rules</Link>.</span></label>
      </div>}
      {formError && <p role="alert" className="error">{formError}</p>}
      <div className="button-row">
        {step > 0 && <CinematicButton type="button" variant="secondary" disabled={uploading} onClick={() => setStep(step - 1)}><AnimatedIcon motion="left"><ArrowLeft size={15}/></AnimatedIcon> Back</CinematicButton>}
        {step < 2 && <CinematicButton variant="secondary" disabled={uploading}>Continue <AnimatedIcon motion="right"><ArrowRight size={15}/></AnimatedIcon></CinematicButton>}
        {editable && <><CinematicButton type="button" variant="secondary" disabled={busy || uploading} onClick={() => void save(false)}><Save size={16}/>Save Draft</CinematicButton>
        {step === 2 && <MagneticButton type="button" variant="gold" disabled={busy || uploading || !project.agreed} loading={busy} onClick={() => void save(true)}><ClipboardCheck size={17}/> Submit Final Project</MagneticButton>}</>}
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

function TeamDashboard({ view, section, execute, busy }: { view: Workspace; section: string; execute: Execute; busy: boolean }) {
  const { team, entry } = view;
  const event = useEvent();
  const profileEditable = event.now < event.deadline || (!!view.teamProfileEditable && !!team?.exceptionUntil && team.exceptionUntil > event.now && !event.galleryOpen);
  if (!team) return <p className="error">Your account is missing a team. Contact an organiser.</p>;
  if (section === "submission" && team.selected) return <Submission view={view} assigned={team.selected} execute={execute} busy={busy}/>;
  if (section === "team") return <Section title="Team information">
    <form className="form-stack" onSubmit={e => { e.preventDefault(); void execute("team", teamFields(new FormData(e.currentTarget)), "Team information updated."); }}>
      <fieldset className="form-stack" disabled={busy || !profileEditable}><TeamFields team={team} limits={[view.event.minTeam, view.event.maxTeam]}/></fieldset>
      <p className="form-note">Team ID <code>{team.id}</code> · {view.actor.email}</p>
      {profileEditable ? <MagneticButton variant="gold" loading={busy} loadingLabel="Saving…">Save Team</MagneticButton> : <p className="form-note">Team information is read-only after the deadline.</p>}
    </form>
  </Section>;
  return <div className="form-stack">
    <Section title="Character Draw"><ChallengeWheel view={view} execute={execute} busy={busy}/></Section>
    <div className="workspace-columns">
    <Section title={team.name} subtitle={view.event.phase}>
      <dl className="record"><dt>Team leader</dt><dd>{team.leader}</dd>
      <dt>Submission status</dt><dd>{entry?.submittedAt ? "Final project submitted" : entry ? "Draft saved" : "No submission yet"}</dd>
      <dt>Deadline</dt><dd>{formatDate(view.event.deadline, view.event.timezone)}</dd></dl>
      <Link className="text-link" href="/workspace?section=team">Manage Team Members <ArrowRight size={15}/></Link>
    </Section>
    <Section title="Competition updates">
      {view.event.announcements.length ? <ul className="clean-list">{view.event.announcements.map(item => <li key={item.title + item.date}><strong>{item.title}</strong><p>{item.message}</p></li>)}</ul> : <p className="form-note">No announcements yet.</p>}
      <p><Link href="/rules" className="text-link">Review competition rules <AnimatedIcon motion="right"><ArrowRight size={15}/></AnimatedIcon></Link></p>
    </Section>
    </div>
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
            {project.repo && <a className="text-link" href={project.repo} target="_blank" rel="noopener noreferrer">GitHub repository</a>}
            {project.video && <a className="text-link" href={project.video} target="_blank" rel="noopener noreferrer">Demo video</a>}</div>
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
  admin: [["timeline", "Timeline"], ["submissions", "Submissions"], ["teams", "Teams"]]
};
export function WorkspaceView({ initial, section }: { initial: Workspace; section: string }) {
  const [updated, setUpdated] = useState<{ source: Workspace; view: Workspace }>();
  const view = updated?.source === initial ? updated.view : initial;
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const inFlight = useRef(false);
  const currentSection = useSearchParams().get("section") ?? section;
  const effectiveSection = tabs[view.actor.role].some(([key]) => key === currentSection) ? currentSection : tabs[view.actor.role][0][0];
  async function refreshWorkspace() {
    try {
      const fresh = await api<Workspace>("workspace");
      setUpdated({ source: initial, view: fresh });
      publishEvent(fresh.event);
      setNeedsRefresh(false);
    } catch {
      setNeedsRefresh(true);
    }
  }
  async function execute<T,>(action: string, data: unknown, confirmation?: string, onSaved?: (result: T) => void) {
    if (inFlight.current || (needsRefresh && action !== "logout")) return;
    inFlight.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const result = await api<T>(action, data);
      if (action === "logout") { window.location.replace("/"); return result; }
      if (confirmation) setNotice({ text: confirmation, ok: true });
      onSaved?.(result);
      if (action !== "admin-history") await refreshWorkspace();
      return result;
    } catch (error) {
      setNotice({ text: (error as Error).message, ok: false });
      return undefined;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  async function retryRefresh() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try { await refreshWorkspace(); }
    finally { inFlight.current = false; setBusy(false); }
  }
  const title = view.actor.role === "admin" ? "Competition Control" : view.actor.role === "judge" ? "Judging Room" : "Team Dashboard";
  return <div className="workspace">
    <header className="page-heading workspace-heading"><div><p className="eyebrow"><Film size={14}/> FRAME Workspace</p><h1>{title}.</h1><p>{view.event.phase}</p></div>
      <CinematicButton variant="secondary" disabled={busy} onClick={() => void execute("logout", {})}>Sign Out <LogOut size={15}/></CinematicButton>
    </header>
    <AnimatedTabIndicator as="nav" className="workspace-tabs" aria-label="Workspace sections" activeKey={effectiveSection}>
      {tabs[view.actor.role].map(([key, label]) => <Link key={key} href={"/workspace?section=" + key} prefetch={view.actor.role !== "admin"} aria-current={effectiveSection === key ? "page" : undefined} onNavigate={event => {
        setNotice(null);
        if (view.actor.role === "admin") {
          event.preventDefault();
          if (effectiveSection !== key) window.history.pushState(null, "", "/workspace?section=" + key);
        }
      }}>{label}</Link>)}
    </AnimatedTabIndicator>
    {notice && <p className={notice.ok ? "success" : "error"} role={notice.ok ? "status" : "alert"}>{notice.ok ? <AnimatedCheck size={16}/> : <CircleAlert size={16}/>}{notice.text}</p>}
    {needsRefresh && <div className="error" role="alert">Your changes were saved. Reload workspace data to continue.
      <CinematicButton variant="secondary" disabled={busy} onClick={() => void retryRefresh()}>{busy ? "Reloading…" : "Reload workspace data"}</CinematicButton>
    </div>}
    {view.actor.role === "team" && <TeamDashboard key={effectiveSection} view={view} section={effectiveSection} execute={execute} busy={busy || needsRefresh}/>}
    {view.actor.role === "judge" && <JudgeDashboard view={view} execute={execute} busy={busy || needsRefresh}/>}
    {view.actor.role === "admin" && <AdminDashboard key={effectiveSection} view={view} section={effectiveSection} execute={execute} busy={busy || needsRefresh}/>}
  </div>;
}
