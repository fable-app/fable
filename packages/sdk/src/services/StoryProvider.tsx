/**
 * Story Provider
 * Combines the host app's stories with the default ones
 */

import React, { createContext, useContext, useMemo, ReactNode } from 'react';
import { getAllStoryMetadata, loadStory as loadDefaultStory } from '@fable/core';
import type { Story, StoryMetadata } from '@fable/core';

interface StoryProviderValue {
  /** Custom stories first, then the default ones */
  stories: StoryMetadata[];
  loadStory: (storyId: string) => Promise<Story | null>;
}

const StoryContext = createContext<StoryProviderValue | null>(null);

interface StoryProviderProps {
  customStories?: Story[];
  useDefaultStories?: boolean;
  children: ReactNode;
}

function toMetadata({ sentences, ...story }: Story): StoryMetadata {
  return {
    ...story,
    author: story.author || 'Unknown',
    wordCount:
      story.wordCount ||
      sentences.reduce((n, s) => n + s.german.split(/\s+/).filter(Boolean).length, 0),
    sentenceCount: sentences.length,
    isMultiChapter: false,
  };
}

export function StoryProvider({
  customStories,
  useDefaultStories = true,
  children,
}: StoryProviderProps) {
  const value = useMemo<StoryProviderValue>(() => {
    const custom = customStories ?? [];
    const customIds = new Set(custom.map((story) => story.id));
    const defaults = useDefaultStories ? getAllStoryMetadata() : [];

    return {
      // A custom story replaces a default one that has the same ID
      stories: [...custom.map(toMetadata), ...defaults.filter((s) => !customIds.has(s.id))],
      loadStory: async (storyId) => {
        const story = custom.find((s) => s.id === storyId);
        if (story) return story;
        return useDefaultStories ? loadDefaultStory(storyId) : null;
      },
    };
  }, [customStories, useDefaultStories]);

  return <StoryContext.Provider value={value}>{children}</StoryContext.Provider>;
}

/**
 * Hook to access the stories
 */
export function useStories() {
  const context = useContext(StoryContext);
  if (!context) {
    throw new Error('useStories must be used within StoryProvider');
  }
  return context;
}
