import { loginSchema, type LoginInput } from '@carebridge/shared-validation';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PrimaryButton, WarmCard } from '../../src/components/UiPrimitives';
import { useFamilyAuth } from '../../src/lib/auth';
import { COLORS } from '../../src/lib/theme';

export default function FamilyLoginScreen() {
  const router = useRouter();
  const { login } = useFamilyAuth();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const emailField = useController({ control, name: 'email' });
  const passwordField = useController({ control, name: 'password' });

  const onSubmit = async (values: LoginInput) => {
    setErrorMsg(null);
    try {
      await login(values);
      router.replace('/(tabs)');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>Welcome back</Text>
      <Text style={styles.sub}>Check on your parents&apos; wellness visits in Pune.</Text>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      <WarmCard style={styles.formCard}>
        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="rohan.sharma@example.com"
          value={emailField.field.value}
          onChangeText={emailField.field.onChange}
        />
        {errors.email && <Text style={styles.fieldError}>{errors.email.message}</Text>}

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          secureTextEntry
          placeholder="••••••••"
          value={passwordField.field.value}
          onChangeText={passwordField.field.onChange}
        />
        {errors.password && <Text style={styles.fieldError}>{errors.password.message}</Text>}

        <PrimaryButton label="Sign In" loading={isSubmitting} onPress={handleSubmit(onSubmit)} />

        <View style={styles.linksRow}>
          <Link href="/(auth)/forgot-password" style={styles.linkText}>
            Forgot password?
          </Link>
          <Link href="/(auth)/register" style={styles.linkText}>
            Create account
          </Link>
        </View>
      </WarmCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 14 },
  heading: { fontSize: 26, fontWeight: '800', color: COLORS.text },
  sub: { fontSize: 15, color: COLORS.textMuted },
  formCard: { gap: 12 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    backgroundColor: COLORS.white,
  },
  fieldError: { fontSize: 12, color: COLORS.danger },
  errorBox: { backgroundColor: COLORS.dangerBg, padding: 12, borderRadius: 10 },
  errorText: { color: COLORS.danger, fontSize: 13, fontWeight: '600' },
  linksRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  linkText: { color: COLORS.primary, fontSize: 14, fontWeight: '700' },
});
