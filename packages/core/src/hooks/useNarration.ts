/**
 * useNarration Hook
 * Reads a story aloud in German, one sentence at a time
 */

import { useEffect, useRef, useState } from 'react';
import * as Speech from 'expo-speech';
import type { Sentence } from '../types';

const PAUSE_MS = 500;
// The speech engine needs a moment between stopping and starting again
const RESTART_MS = 150;

interface Options {
  sentences: Sentence[];
  speed: number;
  /** Called with the index of each sentence as it starts */
  onSentence: (index: number) => void;
}

export function useNarration({ sentences, speed, onSentence }: Options) {
  const [playingSentence, setPlayingSentence] = useState<number | null>(null);

  // Playback outlives a render, so it reads the current values from here
  const latest = useRef({ sentences, speed, onSentence });
  latest.current = { sentences, speed, onSentence };

  // Each start or stop gets a new number. Callbacks and timers from an older
  // run see that theirs is out of date and do nothing.
  const run = useRef(0);

  const speak = (index: number, id: number, retry = true) => {
    if (run.current !== id) return;
    const sentence = latest.current.sentences[index];
    if (!sentence) {
      setPlayingSentence(null);
      return;
    }

    setPlayingSentence(index);
    latest.current.onSentence(index);
    Speech.speak(sentence.german, {
      language: 'de-DE',
      rate: latest.current.speed,
      pitch: 1.0,
      onDone: () => {
        setTimeout(() => speak(index + 1, id), PAUSE_MS);
      },
      onStopped: () => {
        if (run.current === id) setPlayingSentence(null);
      },
      onError: (error) => {
        if (run.current !== id) return;
        if (retry) {
          setTimeout(() => speak(index, id, false), RESTART_MS);
        } else {
          console.error('[Narration] Speech failed', error);
          setPlayingSentence(null);
        }
      },
    });
  };

  const play = (index: number) => speak(index, ++run.current);

  const stop = () => {
    run.current++;
    Speech.stop();
    setPlayingSentence(null);
  };

  /** Jump to another sentence while playing */
  const skipTo = (index: number) => {
    const id = ++run.current;
    Speech.stop();
    setPlayingSentence(index);
    latest.current.onSentence(index);
    setTimeout(() => speak(index, id), RESTART_MS);
  };

  useEffect(
    () => () => {
      run.current++;
      Speech.stop();
    },
    []
  );

  return { playingSentence, isPlaying: playingSentence !== null, play, stop, skipTo };
}
