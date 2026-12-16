import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { getActor } from "@/lib/auth";
import { workspace } from "@/lib/competition";
import { WorkspaceView } from "@/components/workspace";
import { Ceremony } from "@/components/public";
import type { Award } from "@/lib/model";

export const metadata: Metadata = { title: "Workspace", robots: { index: false, follow: false } };
export default async function WorkspacePage({ searchParams }: { searchParams: Promise<{ section?: string; challenge?: string }> }) {
  const params = await searchParams;
  const actor = await getActor();
  if (!actor) {
    const next = new URLSearchParams();
    if (typeof params.section === "string") next.set("section", params.section);
    if (typeof params.challenge === "string") next.set("challenge", params.challenge);
    redirect("/login?next=" + encodeURIComponent("/workspace" + (next.size ? "?" + next.toString() : "")));
  }
  if (params.section === "ceremony" && actor.role !== "admin") notFound();
  const view = await workspace(actor);
  if (params.section === "ceremony") {
    const awards: Award[] = view.admin!.event.awards.map(award => {
      const entry = view.admin!.entries.find(item => item.id === view.admin!.awards[award.key] && item.finalData);
      if (!entry) return award;
      const data = entry.finalData!;
      const { demo: _demo, agreed: _agreed, ...project } = data;
      return { ...award, project: { ...project, id: entry.id, team: entry.team, universe: project.customUniverse || view.challenges.find(item => item.slug === project.challenge)?.name || "", submittedAt: entry.submittedAt! } };
    });
    return <div className="inner-page"><Ceremony privateAwards={awards}/></div>;
  }
  return <WorkspaceView initial={view} section={typeof params.section === "string" ? params.section : "overview"} chosen={typeof params.challenge === "string" ? params.challenge : ""}/>;
}
