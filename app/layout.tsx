import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/inter/wght-italic.css";
import "@fontsource-variable/playfair-display";
import "@fontsource-variable/playfair-display/wght-italic.css";
import "./globals.css";
import "./motion.css";
import "./event-timeline.css";
import "./challenge-cards.css";
import "./multiverse.css";
import "./cinematic-hero.css";
import "./cinematic-intro.css";
import "./home-scenes.css";
import { FrameShell } from "@/components/shell";
import { getActor } from "@/lib/auth";
import { publicEvent } from "@/lib/competition";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { default: "FRAME — A Cinematic Web Development Competition", template: "%s | FRAME" },
  description: "Choose a cinematic world. Solve its problem. Build a web experience that brings it to life.",
  icons: { icon: "/frame.svg" }
};
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [actor, event] = await Promise.all([getActor(), publicEvent()]);
  return <html lang="en"><body><FrameShell initial={event} role={actor?.role}>{children}</FrameShell></body></html>;
}
