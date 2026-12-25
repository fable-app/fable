/**
 * ReaderScreen
 * Bilingual story reader with audio narration
 * Port from Expo Router to React Navigation
 */

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RouteProp } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { typography } from '@fable/design-system';
import { useNarration, useReadingPosition } from '@fable/core';
import type { Story } from '@fable/core';
import { createThemedStyles, useTokens } from '../config/styles';
import { useSDKContext } from '../context/SDKContext';
import { useStories } from '../services/StoryProvider';
import {
  trackAudioEvent,
  trackLanguageOrderChange,
  trackReadingSpeedChange,
  trackScreenView,
  trackStoryComplete,
  trackStoryStart,
} from '../utils/analytics';
import type { RootStackParamList } from '../navigation/types';

type NavigationProp = StackNavigationProp<RootStackParamList, 'Reader'>;
type RoutePropType = RouteProp<RootStackParamList, 'Reader'>;

export function ReaderScreen() {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RoutePropType>();
  const { storyId } = route.params;

  const styles = useStyles();
  const { colors } = useTokens();
  const { analyticsProvider, onStoryStart, onStoryComplete } = useSDKContext();
  const { stories, loadStory } = useStories();

  const [story, setStory] = useState<Story | null>(null);
  const [loading, setLoading] = useState(true);
  const sentenceCount = story?.sentences.length ?? 0;

  // Settings state
  const [showSettings, setShowSettings] = useState(false);
  const [readingSpeed, setReadingSpeed] = useState(0.7);
  const [germanFirst, setGermanFirst] = useState(true);

  // Audio playback and position in the story
  const { playingSentence, isPlaying, play, stop, skipTo } = useNarration({
    sentences: story?.sentences ?? [],
    speed: readingSpeed,
    onSentence: (index) => goToSentence(index),
  });
  const { currentSentence, goToSentence, onSentenceLayout, scrollViewProps } =
    useReadingPosition({
      storyId: story?.id,
      sentenceCount,
      isPlaying,
      onComplete: (progress) =>
        trackStoryComplete(analyticsProvider, storyId, progress, onStoryComplete),
    });

  // Load story
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadStory(storyId)
      .then((loaded) => {
        if (!cancelled) setStory(loaded);
      })
      .catch((error) => console.error('Failed to load story:', error))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // Not on `loadStory`: a host app that passes a new array on every render
    // would make the open story load again each time.
  }, [storyId]);

  // Report the story as started once it is open
  useEffect(() => {
    if (!story) return;
    trackScreenView(analyticsProvider, 'Reader');
    trackStoryStart(analyticsProvider, story.id, onStoryStart);
  }, [story?.id]);

  // Configure StatusBar for Android
  useEffect(() => {
    if (Platform.OS === 'android') {
      RNStatusBar.setTranslucent(false);
      RNStatusBar.setBackgroundColor(colors.background.primary);
    }
  }, [colors]);

  // The chapters before and after this one
  const chapters = stories.find((book) => book.id === story?.bookId)?.chapters;
  const chapterIndex = chapters?.findIndex((chapter) => chapter.id === storyId) ?? -1;
  const previousChapterId = chapters?.[chapterIndex - 1]?.id;
  const nextChapterId = chapterIndex < 0 ? undefined : chapters?.[chapterIndex + 1]?.id;

  const handleNavigateChapter = (chapterId: string) => {
    stop();
    setShowSettings(false);
    navigation.push('Reader', { storyId: chapterId });
  };

  const handlePlayPause = () => {
    trackAudioEvent(analyticsProvider, isPlaying ? 'pause' : 'play', storyId, currentSentence);
    if (isPlaying) stop();
    else play(currentSentence);
  };

  const handleSkip = (action: 'next' | 'previous') => {
    const index = currentSentence + (action === 'next' ? 1 : -1);
    trackAudioEvent(analyticsProvider, action, storyId, index);
    skipTo(index);
  };

  const changeSpeed = (speed: number) => {
    setReadingSpeed(speed);
    trackReadingSpeedChange(analyticsProvider, speed);
  };

  const changeLanguageOrder = (value: boolean) => {
    if (value === germanFirst) return;
    setGermanFirst(value);
    trackLanguageOrderChange(analyticsProvider, value);
  };

  if (loading || !story) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Loading story...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.headerButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.headerButtonText}>←</Text>
        </TouchableOpacity>

        <Text style={styles.headerTitle} numberOfLines={1}>
          {story.titleGerman}
        </Text>

        <TouchableOpacity
          onPress={() => setShowSettings(!showSettings)}
          style={styles.headerButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.headerButtonText}>⚙</Text>
        </TouchableOpacity>
      </View>

      {/* Scrollable Content */}
      <ScrollView
        {...scrollViewProps}
        style={styles.scrollView}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={true}
      >
        {story.sentences.map((sentence, index) => {
          const isCurrentlyPlaying = playingSentence === index;

          return (
            <View
              key={sentence.id}
              style={[
                styles.sentencePair,
                isCurrentlyPlaying && styles.sentencePairHighlighted,
              ]}
              onLayout={(event) => onSentenceLayout(index, event.nativeEvent.layout.y)}
            >
              {germanFirst ? (
                <>
                  <Text
                    style={[
                      styles.germanText,
                      isCurrentlyPlaying && styles.germanTextHighlighted,
                    ]}
                  >
                    {sentence.german}
                  </Text>
                  <Text style={styles.englishText}>{sentence.english}</Text>
                </>
              ) : (
                <>
                  <Text style={styles.englishText}>{sentence.english}</Text>
                  <Text
                    style={[
                      styles.germanText,
                      isCurrentlyPlaying && styles.germanTextHighlighted,
                    ]}
                  >
                    {sentence.german}
                  </Text>
                </>
              )}
            </View>
          );
        })}
      </ScrollView>

      {/* Floating Controls Bar */}
      <View style={styles.floatingControlsBar}>
        {isPlaying && (
          <TouchableOpacity
            onPress={() => handleSkip('previous')}
            style={[
              styles.floatingControlButton,
              currentSentence === 0 && styles.floatingControlButtonDisabled,
            ]}
            activeOpacity={0.8}
            disabled={currentSentence === 0}
          >
            <Text
              style={[
                styles.floatingControlButtonText,
                currentSentence === 0 && styles.floatingControlButtonTextDisabled,
              ]}
            >
              ←
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          onPress={handlePlayPause}
          style={styles.floatingAudioButton}
          activeOpacity={0.8}
        >
          <Text style={styles.floatingAudioButtonText}>{isPlaying ? '⏸' : '▶'}</Text>
        </TouchableOpacity>

        {isPlaying && (
          <TouchableOpacity
            onPress={() => handleSkip('next')}
            style={[
              styles.floatingControlButton,
              currentSentence === sentenceCount - 1 && styles.floatingControlButtonDisabled,
            ]}
            activeOpacity={0.8}
            disabled={currentSentence === sentenceCount - 1}
          >
            <Text
              style={[
                styles.floatingControlButtonText,
                currentSentence === sentenceCount - 1 &&
                  styles.floatingControlButtonTextDisabled,
              ]}
            >
              →
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Settings Panel */}
      {showSettings && (
        <View style={styles.settingsOverlay}>
          <TouchableOpacity
            style={styles.settingsBackdrop}
            activeOpacity={1}
            onPress={() => setShowSettings(false)}
          />
          <View style={styles.settingsPanel}>
            <Text style={styles.settingsTitle}>Reader Settings</Text>

            {/* Reading Speed Control */}
            <View style={styles.settingSection}>
              <Text style={styles.settingLabel}>Reading Speed</Text>
              <View style={styles.settingControl}>
                <TouchableOpacity
                  onPress={() => changeSpeed(Math.max(0.5, readingSpeed - 0.1))}
                  style={styles.settingButton}
                >
                  <Text style={styles.settingButtonText}>−</Text>
                </TouchableOpacity>
                <Text style={styles.settingValue}>{readingSpeed.toFixed(1)}x</Text>
                <TouchableOpacity
                  onPress={() => changeSpeed(Math.min(1.5, readingSpeed + 0.1))}
                  style={styles.settingButton}
                >
                  <Text style={styles.settingButtonText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Language Order Toggle */}
            <View style={styles.settingSection}>
              <Text style={styles.settingLabel}>Language Order</Text>
              <View style={styles.settingControl}>
                <TouchableOpacity
                  onPress={() => changeLanguageOrder(true)}
                  style={[styles.toggleButton, germanFirst && styles.toggleButtonActive]}
                >
                  <Text
                    style={[
                      styles.toggleButtonText,
                      germanFirst && styles.toggleButtonTextActive,
                    ]}
                  >
                    German First
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => changeLanguageOrder(false)}
                  style={[styles.toggleButton, !germanFirst && styles.toggleButtonActive]}
                >
                  <Text
                    style={[
                      styles.toggleButtonText,
                      !germanFirst && styles.toggleButtonTextActive,
                    ]}
                  >
                    English First
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Chapter Navigation */}
            {(previousChapterId || nextChapterId) && (
              <View style={styles.settingSection}>
                <Text style={styles.settingLabel}>Chapter Navigation</Text>
                <View style={styles.navigationControl}>
                  {previousChapterId ? (
                    <TouchableOpacity
                      onPress={() => handleNavigateChapter(previousChapterId)}
                      style={styles.navigationButton}
                    >
                      <Text style={styles.navigationButtonText}>← Previous Chapter</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.navigationButtonDisabled} />
                  )}
                  {nextChapterId ? (
                    <TouchableOpacity
                      onPress={() => handleNavigateChapter(nextChapterId)}
                      style={styles.navigationButton}
                    >
                      <Text style={styles.navigationButtonText}>Next Chapter →</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.navigationButtonDisabled} />
                  )}
                </View>
              </View>
            )}

            {/* Close Button */}
            <TouchableOpacity
              onPress={() => setShowSettings(false)}
              style={styles.settingsCloseButton}
            >
              <Text style={styles.settingsCloseButtonText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ colors, spacing, fonts }) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontFamily: fonts.medium,
    fontSize: typography.sizes.body,
    color: colors.text.secondary,
  },
  header: {
    height: 56,
    backgroundColor: colors.background.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  headerButton: {
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 24,
  },
  headerButtonText: {
    fontFamily: fonts.medium,
    fontSize: 32,
    color: colors.text.accent,
  },
  headerTitle: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: typography.sizes.bodyLarge,
    color: colors.text.primary,
    textAlign: 'center',
    marginHorizontal: spacing.sm,
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl * 2,
  },
  sentencePair: {
    marginBottom: spacing.xl,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 8,
  },
  sentencePairHighlighted: {
    backgroundColor: colors.background.accent,
  },
  germanText: {
    fontFamily: fonts.reading,
    fontSize: typography.sizes.bodyLarge,
    lineHeight: typography.sizes.bodyLarge * typography.lineHeights.loose,
    color: colors.text.primary,
    marginBottom: spacing.sm,
  },
  germanTextHighlighted: {
    color: colors.text.accent,
    fontWeight: '600',
  },
  englishText: {
    fontFamily: fonts.reading,
    fontSize: typography.sizes.body,
    lineHeight: typography.sizes.body * typography.lineHeights.loose,
    color: colors.text.secondary,
  },
  floatingControlsBar: {
    position: 'absolute',
    bottom: spacing.xl * 2,
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.base,
  },
  floatingControlButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.background.elevated,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  floatingControlButtonDisabled: {
    backgroundColor: colors.background.secondary,
    opacity: 0.5,
  },
  floatingControlButtonText: {
    fontSize: 24,
    color: colors.text.accent,
  },
  floatingControlButtonTextDisabled: {
    color: colors.text.tertiary,
  },
  floatingAudioButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.interactive.default,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  floatingAudioButtonText: {
    fontSize: 28,
    color: colors.background.primary,
  },
  settingsOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'flex-end',
  },
  settingsBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(44, 44, 44, 0.5)',
  },
  settingsPanel: {
    backgroundColor: colors.background.elevated,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: spacing.xl,
    paddingBottom: spacing.xl * 2,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
  },
  settingsTitle: {
    fontFamily: fonts.semibold,
    fontSize: typography.sizes.heading,
    color: colors.text.primary,
    marginBottom: spacing.lg,
  },
  settingSection: {
    marginBottom: spacing.lg,
  },
  settingLabel: {
    fontFamily: fonts.medium,
    fontSize: typography.sizes.body,
    color: colors.text.secondary,
    marginBottom: spacing.sm,
  },
  settingControl: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.base,
  },
  settingButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.background.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  settingButtonText: {
    fontFamily: fonts.semibold,
    fontSize: 24,
    color: colors.text.accent,
  },
  settingValue: {
    fontFamily: fonts.semibold,
    fontSize: typography.sizes.bodyLarge,
    color: colors.text.primary,
    minWidth: 60,
    textAlign: 'center',
  },
  toggleButton: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.background.accent,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  toggleButtonActive: {
    backgroundColor: colors.interactive.default,
    borderColor: colors.interactive.default,
  },
  toggleButtonText: {
    fontFamily: fonts.medium,
    fontSize: typography.sizes.body,
    color: colors.text.secondary,
  },
  toggleButtonTextActive: {
    fontFamily: fonts.semibold,
    color: colors.background.primary,
  },
  settingsCloseButton: {
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.background.accent,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.base,
  },
  settingsCloseButtonText: {
    fontFamily: fonts.semibold,
    fontSize: typography.sizes.body,
    color: colors.text.accent,
  },
  navigationControl: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  navigationButton: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.interactive.default,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navigationButtonText: {
    fontFamily: fonts.semibold,
    fontSize: typography.sizes.body,
    color: colors.background.primary,
  },
  navigationButtonDisabled: {
    flex: 1,
  },
}));
