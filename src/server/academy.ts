import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "./db/client";
import { lessonProgress } from "./db/schema";
import { getLessons } from "@/engine/load-scenarios";

export type LessonProgress = typeof lessonProgress.$inferSelect;

export async function allProgress(): Promise<Map<string, LessonProgress>> {
  const db = await getDb();
  const rows = await db.select().from(lessonProgress);
  return new Map(rows.map((r) => [r.lessonId, r]));
}

export async function getProgress(lessonId: string): Promise<LessonProgress | undefined> {
  const db = await getDb();
  return db.query.lessonProgress.findFirst({ where: eq(lessonProgress.lessonId, lessonId) });
}

export async function saveProgress(lessonId: string, p: { section: number; answers: Record<string, unknown>; correct: number; total: number; completed: boolean }) {
  const db = await getDb();
  const now = new Date().toISOString();
  const values = {
    section: p.section,
    answers: JSON.stringify(p.answers),
    correct: p.correct,
    total: p.total,
    status: p.completed ? ("completed" as const) : ("started" as const),
    updatedAt: now,
    ...(p.completed ? { completedAt: now } : {}),
  };
  await db.insert(lessonProgress).values({ lessonId, ...values }).onConflictDoUpdate({ target: lessonProgress.lessonId, set: values });
}

/** The first lesson not yet completed, in path order: what Home suggests next. */
export async function nextLesson() {
  const [lessons, progress] = [getLessons(), await allProgress()];
  return lessons.find((l) => progress.get(l.id)?.status !== "completed") ?? null;
}
