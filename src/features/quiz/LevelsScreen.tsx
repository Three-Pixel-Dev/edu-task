import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Button, ChapterRow, CodeChip, ErrorState, LevelCard, LoadingState, QuizTypeBadge, Screen, ScreenHeader } from '@/components';
import { QUIZ_TYPES } from '@/constants/app';
import { routes } from '@/constants/routes';
import { unitName, unitOf } from '@/data/chapters';
import { useLevelProgress, useQuizHistory, useQuizType, useResponsive, useSubject } from '@/hooks';
import { colors, spacing } from '@/theme';
import type { LevelProgress } from '@/types';
import { pluralise } from '@/utils/format';
import { durationFor } from '@/utils/quiz';

const GRID_GAP = spacing.md;

/** Default selection: the one in progress, else the first not yet completed. */
function defaultLevel(levels: LevelProgress[]) {
  return (levels.find((l) => l.status === 'current') ?? levels.find((l) => l.status !== 'completed') ?? levels[0])?.level ?? 1;
}

/** Pick a chapter — or a level, for subjects without a chapter list. */
export function LevelsScreen() {
  const { subjectId = '' } = useLocalSearchParams<{ subjectId: string }>();
  const unit = unitOf(subjectId);
  const type = useQuizType();
  const subject = useSubject(subjectId);
  const history = useQuizHistory();
  const levels = useLevelProgress(subjectId, type);
  const { levelColumns } = useResponsive();
  const [gridWidth, setGridWidth] = useState(0);
  const [userPick, setPicked] = useState<number | null>(null);
  const picked = userPick ?? (levels.length ? defaultLevel(levels) : null);

  const selected = useMemo(() => levels.find((l) => l.level === picked), [levels, picked]);
  const completedCount = levels.filter((l) => l.status === 'completed').length;
  const cardWidth = gridWidth ? Math.floor((gridWidth - GRID_GAP * (levelColumns - 1)) / levelColumns) : 0;

  const start = () => {
    if (!subject.data || !selected) return;
    // Resume an unfinished attempt; otherwise start a fresh attempt.
    router.push(routes.quizQuestions(subject.data.id, selected.level, selected.status !== 'current', type));
  };

  const cta = !selected
    ? `Choose a ${unit}`
    : selected.status === 'current'
      ? `Continue ${unitName(unit, selected.level).toLowerCase()}`
      : selected.status === 'completed'
        ? `Retake ${unitName(unit, selected.level).toLowerCase()}`
        : `Start ${unitName(unit, selected.level).toLowerCase()}`;

  return (
    <Screen
      footer={
        subject.data && selected ? (
          <>
            <AppText variant="caption" color="textSecondary" align="center">
              {`${pluralise(selected.questions, 'question')} · ${QUIZ_TYPES[type].format} · ${durationFor(selected.questions) / 60} min`}
            </AppText>
            <Button title={cta} rightIcon="arrow-right" onPress={start} />
          </>
        ) : null
      }
    >
      {subject.status === 'loading' || history.status === 'loading' ? (
        <LoadingState rows={4} label={`Loading ${unit}s`} />
      ) : subject.status === 'error' || !subject.data ? (
        <>
          <ScreenHeader back />
          <ErrorState title="Couldn’t load this subject" message={subject.error ?? undefined} onRetry={subject.reload} />
        </>
      ) : (
        <>
          <ScreenHeader back backLabel="Back to subjects" />
          <View style={styles.subject}>
            <QuizTypeBadge type={type} />
            <AppText variant="bodyStrong">{subject.data.name}</AppText>
            <CodeChip code={subject.data.code} />
          </View>
          <View style={styles.titleBlock}>
            <AppText variant="title" accessibilityRole="header">
              {unit === 'chapter' ? 'Choose a chapter' : 'Choose question level'}
            </AppText>
            <AppText variant="body" color="textSecondary">
              {`${completedCount} of ${levels.length} ${unit}s completed`}
            </AppText>
          </View>

          <View style={styles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <LegendItem label="Completed" swatch={{ backgroundColor: colors.successSurfaceStrong, borderColor: colors.success }} />
            <LegendItem label="In progress" swatch={{ backgroundColor: colors.card, borderColor: colors.primary, borderWidth: 2 }} />
            <LegendItem label="Available" swatch={{ backgroundColor: colors.card, borderColor: colors.borderStrong }} />
          </View>

          {unit === 'chapter' ? (
            <View accessibilityRole="radiogroup" accessibilityLabel="Chapter" style={styles.list}>
              {levels.map((progress) => (
                <ChapterRow key={progress.level} progress={progress} selected={progress.level === picked} onPress={() => setPicked(progress.level)} />
              ))}
            </View>
          ) : (
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Question level"
              style={styles.grid}
              onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
            >
              {cardWidth > 0
                ? levels.map((progress) => (
                    <LevelCard
                      key={progress.level}
                      progress={progress}
                      width={cardWidth}
                      selected={progress.level === picked}
                      onPress={() => setPicked(progress.level)}
                    />
                  ))
                : null}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

function LegendItem({ label, swatch }: { label: string; swatch: object }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.swatch, swatch]} />
      <AppText variant="caption" color="textSubtle">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  subject: { gap: spacing.xs, alignItems: 'flex-start' },
  titleBlock: { gap: spacing.xs },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  swatch: { width: 14, height: 14, borderRadius: 4, borderWidth: 1 },
  list: { gap: spacing.sm + 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP, minHeight: 72 * 5 },
});
