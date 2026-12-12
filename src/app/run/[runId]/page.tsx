import { notFound, redirect } from "next/navigation";
import { getWorkspace } from "@/server/runs";
import { Workspace } from "@/components/workspace/workspace";

export const dynamic = "force-dynamic";

export default async function RunPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const ws = await getWorkspace(runId);
  if (!ws) notFound();
  if (ws.run.status === "submitted") redirect(`/run/${runId}/debrief`);
  // key on the day so End day remounts with the new injects but keeps nothing stale.
  return <Workspace key={ws.run.currentDay} initial={ws} />;
}
