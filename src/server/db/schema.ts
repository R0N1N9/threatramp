/**
 * Database tables (SQLite via Drizzle).
 *
 * Two ideas drive this design:
 * 1. Autosave: every action writes immediately, so closing the tab never loses work.
 * 2. An append-only event log per run. Analysts are judged on their reasoning over
 *    time, not only on the final product, so the debrief replays this log as a
 *    timeline of what you saw, flagged and concluded, and when.
 */
import { integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = () => new Date().toISOString();

export const runs = sqliteTable("runs", {
  id: text("id").primaryKey(),
  scenarioId: text("scenario_id").notNull(),
  status: text("status", { enum: ["active", "submitted"] }).notNull().default("active"),
  /**
   * Coach mode scaffolds (walkthrough, hints, nudges); Assessment mode doesn't, and is
   * what counts for phase gates. Chosen per run, like a practice exam vs the real one.
   */
  mode: text("mode", { enum: ["coach", "assessment"] }).notNull().default("coach"),
  /** Index of the next walkthrough step; -1 once dismissed. */
  tourStep: integer("tour_step").notNull().default(0),
  currentDay: integer("current_day").notNull().default(1),
  /** Where you left off, so Continue drops you back in place. */
  activeTab: text("active_tab").notNull().default("notebook"),
  selectedInjectId: text("selected_inject_id"),
  createdAt: text("created_at").notNull().$defaultFn(now),
  updatedAt: text("updated_at").notNull().$defaultFn(now),
  submittedAt: text("submitted_at"),
});

export const events = sqliteTable("events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  runId: text("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
  simDay: integer("sim_day").notNull(),
  type: text("type").notNull(),
  /** JSON payload, shape depends on type. */
  payload: text("payload").notNull().default("{}"),
  createdAt: text("created_at").notNull().$defaultFn(now),
});

export const injectState = sqliteTable(
  "inject_state",
  {
    runId: text("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
    injectId: text("inject_id").notNull(),
    read: integer("read", { mode: "boolean" }).notNull().default(false),
    flagged: integer("flagged", { mode: "boolean" }).notNull().default(false),
    flagNote: text("flag_note").notNull().default(""),
  },
  (t) => [primaryKey({ columns: [t.runId, t.injectId] })],
);

/** Free text the analyst writes: notebook, each deliverable part, each stakeholder reply. */
export const documents = sqliteTable(
  "documents",
  {
    runId: text("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
    /** "notebook" | "part:<partId>" | "reply:<stakeholderId>" */
    key: text("key").notNull(),
    content: text("content").notNull().default(""),
    updatedAt: text("updated_at").notNull().$defaultFn(now),
  },
  (t) => [primaryKey({ columns: [t.runId, t.key] })],
);

export const judgments = sqliteTable(
  "judgments",
  {
    runId: text("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
    judgmentId: text("judgment_id").notNull(),
    probability: real("probability").notNull(),
    /**
     * Confidence is not probability. Probability: how likely the statement is.
     * Confidence: how much you trust the evidence and reasoning behind that number.
     */
    confidence: text("confidence", { enum: ["low", "moderate", "high"] }),
    basis: text("basis").notNull().default(""),
    updatedAt: text("updated_at").notNull().$defaultFn(now),
  },
  (t) => [primaryKey({ columns: [t.runId, t.judgmentId] })],
);

/** Small key/value app settings (fun mode, theme). */
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/** Academy lesson progress. */
export const lessonProgress = sqliteTable("lesson_progress", {
  lessonId: text("lesson_id").primaryKey(),
  status: text("status", { enum: ["started", "completed"] }).notNull().default("started"),
  /** Index of the section you reached, so a lesson resumes where you stopped. */
  section: integer("section").notNull().default(0),
  correct: integer("correct").notNull().default(0),
  total: integer("total").notNull().default(0),
  /** JSON: answers keyed by question id. */
  answers: text("answers").notNull().default("{}"),
  updatedAt: text("updated_at").notNull().$defaultFn(now),
  completedAt: text("completed_at"),
});

/**
 * Evidence board and ACH matrix for a run: one JSON document validated by the Analysis
 * schema in src/engine/ach.ts. Kept whole because the matrix is edited and scored as a unit.
 */
export const analyses = sqliteTable("analyses", {
  runId: text("run_id").primaryKey().references(() => runs.id, { onDelete: "cascade" }),
  data: text("data").notNull(),
  updatedAt: text("updated_at").notNull().$defaultFn(now),
});
