"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Upload } from "lucide-react";
import { useEvent } from "./shell";

export function useServerTime() {
  const event = useEvent();
  const [time, setTime] = useState(() => Date.parse(event.now));
  useEffect(() => {
    const server = Date.parse(event.now);
    const baseline = performance.now();
    setTime(server);
    const timer = window.setInterval(() => setTime(server + performance.now() - baseline), 250);
    return () => clearInterval(timer);
  }, [event.now]);
  return time;
}

export function Clock({ date }: { date: string }) {
  const time = useServerTime();
  const seconds = Math.max(0, Math.ceil((Date.parse(date) - time) / 1000));
  const parts = [["Days", Math.floor(seconds / 86400)], ["Hours", Math.floor(seconds / 3600) % 24],
    ["Minutes", Math.floor(seconds / 60) % 60], ["Seconds", seconds % 60]] as const;
  return <div className="countdown" role="timer" aria-label="Time remaining">{parts.map(([unit, value]) => <div key={unit}><b>{String(value).padStart(2, "0")}</b><span>{unit}</span></div>)}</div>;
}

export function HeroActions() {
  const event = useEvent();
  const time = useServerTime();
  const deadlineReached = time >= Date.parse(event.deadline);
  return <div className="hero-deadline">
    <p className="eyebrow">{deadlineReached ? "Submission closed" : "Submission deadline"}</p>
    <Clock date={event.deadline}/>
    {event.open && !deadlineReached ? <Link className="button gold submit" href="/workspace?section=submission"><Upload size={18}/>Submit Project<ArrowRight size={17}/></Link> :
      <Link className="button gold submit" href="/gallery"><ArrowRight size={17}/>{event.galleryOpen ? "Explore Gallery" : "View Premiere"}</Link>}
  </div>;
}

export function RegistrationLink() {
  const event = useEvent();
  return <Link href={event.registration ? "/register" : "/login"} className="button secondary">{event.registration ? "Register Team" : "Team Sign In"}</Link>;
}
