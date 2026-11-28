import { MagneticButton } from "@/components/motion";
export default function NotFound() {
  return <div className="inner-page"><div className="panel state-message"><p className="eyebrow">FRAME</p><h1>This scene is unavailable.</h1><p>The page may have moved or may still be awaiting release.</p><MagneticButton variant="gold" href="/">Back to Home</MagneticButton></div></div>;
}
