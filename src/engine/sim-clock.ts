/**
 * Sim time.
 *
 * The clock only moves when the analyst presses "End day". There are no timers:
 * pressure in this simulator comes from stakeholders and missing information,
 * the way it does at a real desk.
 */
import type { Inject, Scenario } from "./scenario-schema";

export interface VisibleInject extends Inject {
  day: number;
  date: string;
}

/** All injects released up to and including `currentDay`, newest day first. */
export function visibleInjects(scenario: Scenario, currentDay: number): VisibleInject[] {
  return scenario.days
    .filter((d) => d.day <= currentDay)
    .sort((a, b) => b.day - a.day)
    .flatMap((d) => d.injects.map((i) => ({ ...i, day: d.day, date: d.date })));
}

export function lastDay(scenario: Scenario): number {
  return scenario.days.length;
}

export function canEndDay(scenario: Scenario, currentDay: number): boolean {
  return currentDay < lastDay(scenario);
}

export function canSubmit(scenario: Scenario, currentDay: number): boolean {
  return currentDay >= scenario.deliverable.due_day;
}

export function dateForDay(scenario: Scenario, day: number): string | undefined {
  return scenario.days.find((d) => d.day === day)?.date;
}
