import { Redirect } from 'expo-router';
import { HIDE_TRUE_FALSE } from '@/constants/app';
import { routes } from '@/constants/routes';
import { QuizHomeScreen } from '@/features/quiz/QuizHomeScreen';

/** "Quiz" tab — True / False practice. */
export default function TrueFalseTab() {
  if (HIDE_TRUE_FALSE) return <Redirect href={routes.home} />;
  return <QuizHomeScreen type="trueFalse" />;
}
