"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Film } from "lucide-react";
import { useEvent } from "./shell";

export function PremierePreview({ icon }: { icon: ReactNode }) {
  const event = useEvent();
  return <Link href="/gallery" className="gallery-preview">{event.galleryOpen ? <Film/> : icon}<h3>{event.galleryOpen ? "The Premiere Is Live." : "The Premiere Awaits."}</h3><p>{event.galleryOpen ? "Explore the competition’s submitted projects." : "Project gallery unlocks after the submission deadline."}</p></Link>;
}
