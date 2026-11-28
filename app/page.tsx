import { Home } from "@/components/home";
import { publicChallenges, publicEvent } from "@/lib/competition";

export default function HomePage() {
  return <>
    <link rel="preload" href="/art/hero-small.webp" as="image" fetchPriority="high" media="(max-width: 1000px)"/>
    <link rel="preload" href="/art/hero.webp" as="image" fetchPriority="high" media="(min-width: 1001px)"/>
    <Home event={publicEvent()} challenges={publicChallenges()}/>
  </>;
}
