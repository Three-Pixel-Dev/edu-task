import { Pressable, StyleSheet, View } from 'react-native';
import { colors, fonts, radius, shadows, spacing, type ColorToken } from '@/theme';
import type { LevelProgress } from '@/types';
import { pluralise } from '@/utils/format';
import { AppText, Icon } from '../ui';

interface ChapterRowProps {
  progress: LevelProgress;
  selected: boolean;
  onPress: () => void;
}

/** One chapter in the picker: number, full title, question count or best score. */
export function ChapterRow({ progress, selected, onPress }: ChapterRowProps) {
  const { level, title, questions, status, bestScore, currentQuestion } = progress;
  const done = status === 'completed';
  const current = status === 'current';

  const note = done
    ? `Best score ${bestScore ?? 0}/${questions}`
    : current
      ? `In progress · question ${currentQuestion ?? 1} of ${questions}`
      : pluralise(questions, 'question');
  const noteColor: ColorToken = selected ? 'onPrimaryMuted' : done ? 'successText' : current ? 'primaryDark' : 'textSecondary';

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={`Chapter ${level}, ${title ?? ''}, ${done ? 'completed, ' : ''}${note}`}
      onPress={onPress}
      style={[styles.row, done && styles.done, current && styles.current, selected && styles.selected, selected && shadows.raised]}
    >
      <View style={[styles.number, done && styles.numberDone, selected && styles.numberSelected]}>
        <AppText style={styles.numberText} color={selected ? 'onPrimary' : done ? 'successText' : 'primaryDark'}>
          {level}
        </AppText>
      </View>
      <View style={styles.text}>
        <AppText variant="bodyStrong" color={selected ? 'onPrimary' : 'text'}>
          {title}
        </AppText>
        <AppText variant="caption" color={noteColor}>
          {note}
        </AppText>
      </View>
      {done ? <Icon name="check-circle" size={20} color={selected ? 'onPrimary' : 'success'} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 68,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  done: { backgroundColor: colors.successSurface, borderColor: colors.successBorder },
  current: { borderColor: colors.primary },
  selected: { backgroundColor: colors.primary, borderColor: colors.primaryDark },
  number: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySurface },
  numberDone: { backgroundColor: colors.successSurfaceStrong },
  numberSelected: { backgroundColor: colors.onPrimaryOverlay },
  numberText: { fontFamily: fonts.monoBold, fontSize: 17, lineHeight: 22 },
  text: { flex: 1, gap: 2 },
});
