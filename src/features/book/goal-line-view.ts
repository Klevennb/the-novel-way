import { goalLineText } from "./writing-goal";
import type { WritingSession } from "./writing-session";

/**
 * The optional goal line above the text. It is not a live region: it
 * changes with every word, and the Writing goal section announces the goal.
 */
export function renderGoalLine(
  line: HTMLElement,
  session: WritingSession,
  shown: boolean,
) {
  line.hidden = !shown || !session.hasActiveChapter;
  if (line.hidden) return;
  const text = goalLineText(session.goalProgress, session.wordsToday);
  if (line.textContent !== text) line.textContent = text;
}
