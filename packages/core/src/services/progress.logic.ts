/**
 * Progress rules and change notifications, shared by the native and web services
 */

import type { Progress, ProgressUpdate } from '../types';

/**
 * Work out the record to store for a new reading position.
 *
 * `sentenceIndex` is zero-based. Only the last sentence gives 100%.
 * Scrolling back moves `lastSentenceIndex`, but never lowers the percentage or
 * undoes completion.
 */
export function nextProgress(
  previous: Progress | null | undefined,
  { storyId, sentenceIndex, totalSentences }: ProgressUpdate,
  now: string = new Date().toISOString()
): Progress {
  const lastIndex = Math.max(0, totalSentences - 1);
  const index = Math.min(Math.max(0, sentenceIndex), lastIndex);
  const finished = totalSentences > 0 && index === lastIndex;
  const reached = finished
    ? 100
    : totalSentences > 0
      ? Math.min(99, Math.round(((index + 1) / totalSentences) * 100))
      : 0;

  return {
    storyId,
    lastSentenceIndex: index,
    percentage: Math.max(reached, previous?.percentage ?? 0),
    lastReadAt: now,
    completedAt: previous?.completedAt ?? (finished ? now : undefined),
  };
}

const listeners = new Set<() => void>();

/**
 * Call `listener` after any stored progress changes. Returns an unsubscribe function.
 */
export function subscribeToProgress(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyProgressChanged(): void {
  listeners.forEach((listener) => listener());
}
