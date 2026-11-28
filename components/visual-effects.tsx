"use client";

import { useRef, type ReactNode } from "react";
import Link from "next/link";
import { Film } from "lucide-react";
import { useEvent } from "./shell";

export function HeroMotion() {
  const scene = useRef<HTMLDivElement>(null);
  return <div className="hero-scene" ref={scene} aria-hidden="true"
    onPointerMove={event => {
      if (event.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      scene.current?.style.setProperty("--dx", ((event.clientX - bounds.left) / bounds.width - .5) * 7 + "px");
      scene.current?.style.setProperty("--dy", ((event.clientY - bounds.top) / bounds.height - .5) * 5 + "px");
    }}
    onPointerLeave={() => { scene.current?.style.removeProperty("--dx"); scene.current?.style.removeProperty("--dy"); }}>
    <div className="hero-picture"/><div className="hero-atmosphere"/><div className="hero-particles"><i/><i/><i/><i/><i/><i/><i/></div>
  </div>;
}
export function PremierePreview({ icon }: { icon: ReactNode }) {
  const event = useEvent();
  return <Link href="/gallery" className="gallery-preview">{event.galleryOpen ? <Film/> : icon}<h3>{event.galleryOpen ? "The Premiere Is Live." : "The Premiere Awaits."}</h3><p>{event.galleryOpen ? "Explore the competition’s submitted projects." : "Project gallery unlocks after the submission deadline."}</p></Link>;
}
