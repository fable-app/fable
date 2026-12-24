/**
 * useReadingPosition Hook
 * Follows where the user is in a story, restores that place when the story is
 * opened again, and saves it as progress.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';
import type { Progress } from '../types';
import { getProgress, saveProgress } from '../services/progress.service';

const SAVE_DELAY_MS = 500;
const END_MARGIN_PX = 40;
// A story that fits on one screen never scrolls. It counts as read after this long.
const ONE_SCREEN_READ_MS = 5000;

interface Options {
  storyId: string | undefined;
  sentenceCount: number;
  /** While audio plays, the spoken sentence is the position and scrolling is ignored */
  isPlaying: boolean;
  /** Called once, when the story reaches 100% for the first time */
  onComplete?: (progress: Progress) => void;
}

export function useReadingPosition({ storyId, sentenceCount, isPlaying, onComplete }: Options) {
  const scrollViewRef = useRef<ScrollView>(null);
  const positions = useRef(new Map<number, number>());
  const [measured, setMeasured] = useState(false);

  // The sentence at the top of the screen, or the one being read aloud
  const [currentSentence, setCurrentSentence] = useState(0);
  // The last sentences can never scroll up to the top of the screen, so reaching
  // the bottom of the page is what counts as reaching the last sentence.
  const [atEnd, setAtEnd] = useState(false);

  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const fitsOnScreen = measured && viewportHeight > 0 && contentHeight <= viewportHeight;

  const position = atEnd ? sentenceCount - 1 : currentSentence;
  const latest = useRef({ position, saved: 0, completed: false, onComplete });
  latest.current.position = position;
  latest.current.onComplete = onComplete;

  const save = useCallback(async () => {
    const state = latest.current;
    if (!storyId || sentenceCount === 0 || state.position === state.saved) return;
    state.saved = state.position;

    const before = await getProgress(storyId);
    const saved = await saveProgress({
      storyId,
      sentenceIndex: state.position,
      totalSentences: sentenceCount,
    });
    if (!saved || before?.completedAt || state.completed) return;

    const after = await getProgress(storyId);
    if (after?.completedAt && !state.completed) {
      state.completed = true;
      state.onComplete?.(after);
    }
  }, [storyId, sentenceCount]);

  // Restore the saved place, once every sentence has been laid out
  useEffect(() => {
    if (!storyId || !measured) return;
    let cancelled = false;

    getProgress(storyId).then((progress) => {
      const index = progress?.lastSentenceIndex ?? 0;
      // Leave the page alone if the user has already started reading
      if (cancelled || index === 0 || latest.current.position !== 0) return;
      latest.current.saved = index;
      scrollViewRef.current?.scrollTo({ y: positions.current.get(index) ?? 0, animated: false });
      setCurrentSentence(index);
    });

    return () => {
      cancelled = true;
    };
  }, [storyId, measured]);

  useEffect(() => {
    if (!fitsOnScreen || isPlaying) return;
    const timer = setTimeout(() => setAtEnd(true), ONE_SCREEN_READ_MS);
    return () => clearTimeout(timer);
  }, [fitsOnScreen, isPlaying]);

  // Save shortly after the position settles
  useEffect(() => {
    const timer = setTimeout(save, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [position, save]);

  // Save on leaving the story
  useEffect(
    () => () => {
      save();
    },
    [save]
  );

  const onSentenceLayout = (index: number, y: number) => {
    positions.current.set(index, y);
    if (positions.current.size >= sentenceCount) setMeasured(true);
  };

  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (isPlaying) return;
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;

    let closest = 0;
    let minDistance = Infinity;
    positions.current.forEach((y, index) => {
      const distance = Math.abs(y - contentOffset.y);
      if (distance < minDistance) {
        minDistance = distance;
        closest = index;
      }
    });
    setCurrentSentence(closest);
    setAtEnd(contentOffset.y + layoutMeasurement.height >= contentSize.height - END_MARGIN_PX);
  };

  /** Move to a sentence that is about to be read aloud */
  const goToSentence = (index: number) => {
    setAtEnd(false);
    setCurrentSentence(index);
    const y = positions.current.get(index);
    if (y !== undefined) scrollViewRef.current?.scrollTo({ y: y - 100, animated: true });
  };

  return {
    currentSentence,
    goToSentence,
    onSentenceLayout,
    /** Spread onto the story's ScrollView */
    scrollViewProps: {
      ref: scrollViewRef,
      onScroll,
      scrollEventThrottle: 200,
      onLayout: (event: LayoutChangeEvent) => setViewportHeight(event.nativeEvent.layout.height),
      onContentSizeChange: (_width: number, height: number) => setContentHeight(height),
    },
  };
}
