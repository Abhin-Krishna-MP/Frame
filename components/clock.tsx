"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Upload } from "lucide-react";
import { useEvent } from "./shell";
import { AnimatedIcon, DigitRoll, MagneticButton } from "./motion";

export function useServerTime() {
  const event = useEvent();
  const [time, setTime] = useState(() => Date.parse(event.now));
  useEffect(() => {
    const server = Date.parse(event.now);
    const baseline = performance.now();
    setTime(server);
    const timer = window.setInterval(() => setTime(server + Math.floor((performance.now() - baseline) / 1000) * 1000), 250);
    return () => clearInterval(timer);
  }, [event.now]);
  return time;
}

export function Clock({ date }: { date: string }) {
  return <ClockDisplay date={date} time={useServerTime()} />;
}

function ClockDisplay({ date, time }: { date: string; time: number }) {
  const seconds = Math.max(0, Math.ceil((Date.parse(date) - time) / 1000));
  const urgency = seconds > 0 && seconds <= 3600 ? "critical" : seconds > 0 && seconds <= 86400 ? "soon" : undefined;
  const parts = [
    ["Days", Math.floor(seconds / 86400)],
    ["Hours", Math.floor(seconds / 3600) % 24],
    ["Minutes", Math.floor(seconds / 60) % 60],
    ["Seconds", seconds % 60]
  ] as const;

  return (
    <div className="countdown" role="timer" aria-label="Time remaining" data-urgency={urgency}>
      {parts.map(([unit, value]) => {
        const text = String(value).padStart(2, "0");
        return (
          <div key={unit}>
            <b>
              {text.split("").map((digit, index) => (
                <DigitRoll key={index} value={digit} />
              ))}
            </b>
            <span>{unit}</span>
          </div>
        );
      })}
    </div>
  );
}

export function HeroActions() {
  const event = useEvent();
  const time = useServerTime();
  const deadlineReached = time >= Date.parse(event.deadline);
  return (
    <div className="hero-deadline">
      <p className="eyebrow">{deadlineReached ? "Submission closed" : "Submission deadline"}</p>
      <ClockDisplay date={event.deadline} time={time} />
      {event.open && !deadlineReached ? (
        <MagneticButton variant="gold" className="submit" href="/workspace?section=submission">
          <AnimatedIcon motion="upload"><Upload size={18} /></AnimatedIcon>
          Submit Project
          <AnimatedIcon motion="right"><ArrowRight size={17} /></AnimatedIcon>
        </MagneticButton>
      ) : (
        <MagneticButton variant="gold" className="submit" href="/gallery" prefetch>
          <AnimatedIcon motion="right"><ArrowRight size={17} /></AnimatedIcon>
          {event.galleryOpen ? "Explore Gallery" : "View Premiere"}
        </MagneticButton>
      )}
    </div>
  );
}

export function RegistrationLink() {
  return (
    <>
      <MagneticButton variant="secondary" href="/register">Register Team</MagneticButton>
      <Link className="text-link hero-team-sign-in" href="/login">Team Sign In</Link>
    </>
  );
}
