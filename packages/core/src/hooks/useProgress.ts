/**
 * Hooks and helpers for showing reading progress
 */

import { useCallback, useEffect, useState } from 'react';
import type { Progress } from '../types';
import { getAllProgress } from '../services/progress.service';
import { subscribeToProgress } from '../services/progress.logic';

/**
 * All stored progress. Updates whenever progress is saved, so screens that stay
 * mounted under the reader are current when the user returns to them.
 */
export function useAllProgress() {
  const [progressMap, setProgressMap] = useState<Record<string, Progress>>({});

  const refreshProgress = useCallback(async () => {
    setProgressMap({ ...(await getAllProgress()) });
  }, []);

  useEffect(() => {
    refreshProgress();
    return subscribeToProgress(refreshProgress);
  }, [refreshProgress]);

  return { progressMap, refreshProgress };
}

/**
 * Average progress across a book's chapters (0-100).
 * Gives 100 only when every chapter is complete.
 */
export function calculateBookProgress(
  chapterIds: string[],
  progressMap: Record<string, Progress>
): number {
  if (chapterIds.length === 0) return 0;

  const total = chapterIds.reduce((sum, id) => sum + (progressMap[id]?.percentage ?? 0), 0);
  const average = total / chapterIds.length;
  return average === 100 ? 100 : Math.min(99, Math.round(average));
}
