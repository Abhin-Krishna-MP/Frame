"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { artwork } from "@/lib/display";
import type { Workspace } from "@/lib/model";
import { isReducedMotion, MagneticButton } from "./motion";
import type { Execute } from "./workspace";

const spinDuration = 2600;

export function ChallengeWheel({ view, execute, busy }: { view: Workspace; execute: Execute; busy: boolean }) {
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [drawn, setDrawn] = useState<string>();
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const revealTimer = useRef<number>(0);
  const mounted = useRef(false);
  const options = view.spinOptions ?? [];
  const slice = 360 / options.length;
  const assigned = drawn ?? view.team?.selected;
  const choice = options.find(option => option.slug === assigned);
  const background = options.map((option, index) => {
    const accent = option.palette?.[0] ?? "#e8bc78";
    return `color-mix(in srgb, ${accent} 64%, #12151d) ${index * slice}deg ${(index + 1) * slice}deg`;
  }).join(", ");

  useEffect(() => {
    if (drawn && !spinning) resultHeading.current?.focus();
  }, [drawn, spinning]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      window.clearTimeout(revealTimer.current);
    };
  }, []);

  async function spin() {
    if (spinning || assigned || !view.canSpin) return;
    setSpinning(true);
    const result = await execute<{ slug: string }>("spin", {}, undefined, saved => {
      if (!mounted.current) return;
      const reveal = () => {
        setDrawn(saved.slug);
        setSpinning(false);
      };
      const index = options.findIndex(option => option.slug === saved.slug);
      if (index < 0 || isReducedMotion()) return reveal();
      setRotation(6 * 360 - (index + 0.5) * slice);
      revealTimer.current = window.setTimeout(reveal, spinDuration);
    });
    if (!result && mounted.current) setSpinning(false);
  }

  if (assigned && !spinning) {
    const name = view.assignedChallenge?.name ?? choice?.name ?? assigned;
    return <div className="wheel-result" aria-live="polite">
      {choice && /* eslint-disable-next-line @next/next/no-img-element */ <img src={artwork(choice.art)} alt="" />}
      <div>
        <p className="eyebrow"><LockKeyhole size={14}/> Assigned character pair</p>
        <h3 ref={resultHeading} tabIndex={-1}>{name}</h3>
        <p>This pairing is locked for your team.</p>
        <div className="button-row">
          <MagneticButton variant="gold" href="/workspace?section=submission">{view.entry ? "Open Submission" : "Start Submission"} <ArrowRight size={16}/></MagneticButton>
          {view.challenges.some(challenge => challenge.slug === assigned) &&
            <Link className="text-link" href={"/challenges/" + assigned}>Read the challenge</Link>}
        </div>
      </div>
    </div>;
  }

  return <div className="character-wheel-layout">
    <div className="character-wheel" aria-hidden="true">
      <div className="wheel-pointer"/>
      <div className="wheel-disc" style={{
        background: `conic-gradient(${background})`,
        transform: `rotate(${rotation}deg)`,
        "--wheel-duration": `${spinDuration}ms`
      } as CSSProperties}>
        {options.map((option, index) => <span className="wheel-number" key={option.slug} style={{
          "--slice-angle": `${(index + 0.5) * slice}deg`
        } as CSSProperties}><span>{index + 1}</span></span>)}
        <span className="wheel-hub">×</span>
      </div>
    </div>
    <div className="form-stack">
      <p>The team leader gets one spin. The result is saved for the whole team.</p>
      <ol className="wheel-options">
        {options.map(option => <li key={option.slug} style={{ "--option-colour": option.palette?.[0] } as CSSProperties}>
          {option.shortName ?? option.name}
        </li>)}
      </ol>
      <MagneticButton type="button" variant="gold" disabled={busy || spinning || !view.canSpin} loading={spinning}
        loadingLabel="Drawing your character pair…" onClick={() => void spin()}>Spin the Wheel</MagneticButton>
      {!view.canSpin && !spinning && <p className="form-note">The character draw has closed.</p>}
    </div>
  </div>;
}
