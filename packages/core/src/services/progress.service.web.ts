/**
 * Progress Service (Web)
 * Stores reading progress in AsyncStorage
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Progress, ProgressUpdate } from '../types';
import { nextProgress, notifyProgressChanged } from './progress.logic';

const PROGRESS_KEY = '@fable:progress';

type ProgressMap = Record<string, Progress>;

/**
 * Initialize database (no-op on web)
 */
export function initializeDatabase(): void {}

async function readAll(): Promise<ProgressMap> {
  const data = await AsyncStorage.getItem(PROGRESS_KEY);
  return data ? JSON.parse(data) : {};
}

// All records share one key, so changes run one at a time. Two at once would
// each write back the map they read and lose the other's change.
let queue: Promise<unknown> = Promise.resolve();

function change(action: string, edit: (all: ProgressMap) => void): Promise<boolean> {
  const result = queue.then(async () => {
    try {
      const all = await readAll();
      edit(all);
      await AsyncStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
    } catch (error) {
      console.error(`[Progress Service] Failed to ${action}`, error);
      return false;
    }
    notifyProgressChanged();
    return true;
  });
  queue = result.catch(() => undefined);
  return result;
}

/**
 * Save or update reading progress
 */
export function saveProgress(update: ProgressUpdate): Promise<boolean> {
  return change('save progress', (all) => {
    all[update.storyId] = nextProgress(all[update.storyId], update);
  });
}

/**
 * Get progress for a specific story
 */
export async function getProgress(storyId: string): Promise<Progress | null> {
  return (await getAllProgress())[storyId] ?? null;
}

/**
 * Get all progress records, keyed by story ID
 */
export async function getAllProgress(): Promise<ProgressMap> {
  try {
    return await readAll();
  } catch (error) {
    console.error('[Progress Service] Failed to get all progress', error);
    return {};
  }
}

/**
 * Delete progress for a story
 */
export function deleteProgress(storyId: string): Promise<boolean> {
  return change('delete progress', (all) => {
    delete all[storyId];
  });
}

/**
 * Clear all progress
 */
export function clearAllProgress(): Promise<boolean> {
  return change('clear all progress', (all) => {
    for (const storyId of Object.keys(all)) delete all[storyId];
  });
}
