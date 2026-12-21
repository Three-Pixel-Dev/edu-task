import { Redirect } from 'expo-router';
import { HIDE_QUIZZES } from '@/constants/app';
import { routes } from '@/constants/routes';
import { QuizHomeScreen } from '@/features/quiz/QuizHomeScreen';

export default function QuizTab() {
  if (HIDE_QUIZZES) return <Redirect href={routes.home} />;
  return <QuizHomeScreen />;
}
