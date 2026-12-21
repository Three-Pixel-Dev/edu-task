import { Link } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';
import { AppText, Button, InlineAlert, Input } from '@/components';
import { HIDE_QUIZZES } from '@/constants/app';
import { routes } from '@/constants/routes';
import { useAuth } from '@/hooks';
import { messageOf } from '@/services/errors';
import { spacing } from '@/theme';
import { hasErrors, validateLogin } from '@/utils/validation';
import { AuthLayout } from './AuthLayout';

export function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);

  const submit = async () => {
    const found = validateLogin(email, password);
    setErrors(found);
    setFormError(null);
    if (hasErrors(found)) return;
    setSubmitting(true);
    try {
      await login({ email, password });
      // Stack.Protected in app/_layout.tsx moves to the main app automatically.
    } catch (e) {
      setFormError(messageOf(e));
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <View style={styles.heading}>
        <AppText variant="title" accessibilityRole="header">
          Welcome back
        </AppText>
        <AppText variant="body" color="textSecondary">
          {HIDE_QUIZZES ? 'Log in to manage your tasks and deadlines.' : 'Log in to continue your quizzes and tasks.'}
        </AppText>
      </View>

      {formError ? <InlineAlert message={formError} /> : null}

      <Input
        label="Email"
        leftIcon="mail"
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        placeholder="you@student.ceit.edu"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <Input
        ref={passwordRef}
        label="Password"
        leftIcon="lock"
        revealable
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        placeholder="Enter your password"
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />

      <Button title="Log in" onPress={submit} loading={submitting} />

      <View style={styles.footer}>
        <AppText variant="body" color="textSecondary">
          Don’t have an account?{' '}
        </AppText>
        <Link href={routes.register} replace accessibilityRole="link" style={styles.link}>
          <AppText variant="bodyStrong" color="primaryDark">
            Sign up
          </AppText>
        </Link>
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  heading: { gap: spacing.xs + 2 },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 'auto', paddingTop: spacing.lg, flexWrap: 'wrap' },
  link: { paddingVertical: spacing.sm },
});
