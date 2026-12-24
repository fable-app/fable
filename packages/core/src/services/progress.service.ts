/**
 * Progress Service (iOS and Android)
 * Stores reading progress in SQLite. The web version is progress.service.web.ts.
 */

import type { Progress, ProgressUpdate } from '../types';
import { nextProgress, notifyProgressChanged } from './progress.logic';

let db: any = null;

/**
 * Initialize database and create progress table
 */
export function initializeDatabase(): void {
  try {
    const SQLite = require('expo-sqlite');
    db = SQLite.openDatabaseSync('fable.db');

    db.execSync(`
      CREATE TABLE IF NOT EXISTS progress (
        storyId TEXT PRIMARY KEY,
        lastSentenceIndex INTEGER NOT NULL,
        percentage INTEGER NOT NULL,
        lastReadAt TEXT NOT NULL,
        completedAt TEXT
      );
    `);
  } catch (error) {
    console.error('[Progress Service] Failed to initialize database', error);
  }
}

function readProgress(storyId: string): Progress | null {
  const row = db.getFirstSync('SELECT * FROM progress WHERE storyId = ?', [storyId]);
  return (row as Progress | null) ?? null;
}

/**
 * Save or update reading progress
 */
export async function saveProgress(update: ProgressUpdate): Promise<boolean> {
  try {
    const progress = nextProgress(readProgress(update.storyId), update);
    db.runSync(
      `INSERT INTO progress (storyId, lastSentenceIndex, percentage, lastReadAt, completedAt)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(storyId) DO UPDATE SET
         lastSentenceIndex = excluded.lastSentenceIndex,
         percentage = excluded.percentage,
         lastReadAt = excluded.lastReadAt,
         completedAt = excluded.completedAt;`,
      [
        progress.storyId,
        progress.lastSentenceIndex,
        progress.percentage,
        progress.lastReadAt,
        progress.completedAt ?? null,
      ]
    );
  } catch (error) {
    console.error('[Progress Service] Failed to save progress', error);
    return false;
  }
  notifyProgressChanged();
  return true;
}

/**
 * Get progress for a specific story
 */
export async function getProgress(storyId: string): Promise<Progress | null> {
  try {
    return readProgress(storyId);
  } catch (error) {
    console.error('[Progress Service] Failed to get progress', error);
    return null;
  }
}

/**
 * Get all progress records, keyed by story ID
 */
export async function getAllProgress(): Promise<Record<string, Progress>> {
  try {
    const rows = db.getAllSync('SELECT * FROM progress') as Progress[];
    return Object.fromEntries(rows.map((row) => [row.storyId, row]));
  } catch (error) {
    console.error('[Progress Service] Failed to get all progress', error);
    return {};
  }
}

/**
 * Delete progress for a story
 */
export async function deleteProgress(storyId: string): Promise<boolean> {
  try {
    db.runSync('DELETE FROM progress WHERE storyId = ?', [storyId]);
  } catch (error) {
    console.error('[Progress Service] Failed to delete progress', error);
    return false;
  }
  notifyProgressChanged();
  return true;
}

/**
 * Clear all progress
 */
export async function clearAllProgress(): Promise<boolean> {
  try {
    db.runSync('DELETE FROM progress');
  } catch (error) {
    console.error('[Progress Service] Failed to clear all progress', error);
    return false;
  }
  notifyProgressChanged();
  return true;
}

// Initialize database on module load
initializeDatabase();
