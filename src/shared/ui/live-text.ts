/**
 * Set the text of an announced region only when it changes. Screen readers
 * (Narrator in Firefox, for one) announce every rewrite of a live region,
 * even with the same words, and the writing page re-renders on a timer.
 */
export function setLiveText(region: HTMLElement, text: string): void {
  if (region.textContent !== text) region.textContent = text;
}
