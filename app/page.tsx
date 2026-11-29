import { Home } from "@/components/home";
import { publicChallenges } from "@/lib/competition";

export default function HomePage() {
  return <Home challenges={publicChallenges()}/>;
}
