/**
 * @fable/core - Shared business logic and data
 * Core package for Fable language learning platform
 */

// Types
export * from './types';
export * from './types/story.types';
export * from './types/progress.types';

// Services
export {
  loadStory,
  getAllStoryMetadata,
  getStoryMetadata
} from './services/story.service';

export {
  getProgress,
  saveProgress,
  getAllProgress,
  deleteProgress,
  clearAllProgress,
  initializeDatabase
} from './services/progress.service';

export { nextProgress, subscribeToProgress } from './services/progress.logic';

// Hooks
export { useAllProgress, calculateBookProgress } from './hooks/useProgress';
export { useNarration } from './hooks/useNarration';
export { useReadingPosition } from './hooks/useReadingPosition';

// Data
export { default as manifest } from './data/manifest.json';
