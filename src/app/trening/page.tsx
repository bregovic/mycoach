import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { BlockPlanner } from "@/components/trainer/block-planner";
import { getUserCues } from "@/lib/sounds-server";
import { recentBlockRuns } from "@/lib/block-history";

export default async function TreningPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const userName = session.user.name ?? session.user.email ?? "sportovče";
  const [cues, recentRuns] = await Promise.all([getUserCues(session.user.id), recentBlockRuns(session.user.id)]);
  return <BlockPlanner userName={userName} cues={cues} recentRuns={recentRuns} />;
}
