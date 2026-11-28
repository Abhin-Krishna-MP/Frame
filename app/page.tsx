import { Home } from "@/components/home";
import { publicChallenges, publicEvent } from "@/lib/competition";

export default function HomePage() {
  return <Home event={publicEvent()} challenges={publicChallenges()}/>;
}
