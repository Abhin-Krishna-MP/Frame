import { Home } from "@/components/home";
import { publicChallenges } from "@/lib/competition";

export default async function HomePage() {
  return <Home challenges={await publicChallenges()}/>;
}
