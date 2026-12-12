import { notFound } from "next/navigation";
import { getLessons, getScenario } from "@/engine/load-scenarios";
import { TIERS } from "@/engine/lesson-schema";
import { getProgress } from "@/server/academy";
import { LessonPlayer } from "@/components/academy/lesson-player";

export const dynamic = "force-dynamic";

export default async function LessonPage({ params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  const lessons = getLessons();
  const i = lessons.findIndex((l) => l.id === lessonId);
  const lesson = lessons[i];
  if (!lesson) notFound();
  const progress = await getProgress(lesson.id);
  const next = lessons[i + 1];
  const practice = lesson.practice_scenario ? getScenario(lesson.practice_scenario) : undefined;

  return (
    <LessonPlayer
      lesson={lesson}
      tierName={TIERS[lesson.tier].name}
      initial={
        progress
          ? { section: progress.section, answers: JSON.parse(progress.answers || "{}") as Record<string, unknown>, completed: progress.status === "completed" }
          : null
      }
      next={next ? { id: next.id, title: next.title } : null}
      practice={practice ? { id: practice.id, title: practice.title } : null}
    />
  );
}
