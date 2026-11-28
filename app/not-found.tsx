import Link from "next/link";
export default function NotFound() {
  return <div className="inner-page"><div className="panel state-message"><p className="eyebrow">FRAME</p><h1>This scene is unavailable.</h1><p>The page may have moved or may still be awaiting release.</p><Link className="button gold" href="/">Back to Home</Link></div></div>;
}
