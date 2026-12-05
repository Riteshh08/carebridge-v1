import { loginSchema, type LoginInput } from '@carebridge/shared-validation';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ActionButton, FieldCard } from '../../src/components/UiPrimitives';
import { useAssociateAuth } from '../../src/lib/auth';
import { COLORS } from '../../src/lib/theme';

export default function AssociateLoginScreen() {
  const router = useRouter();
  const { login } = useAssociateAuth();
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
      <Text style={styles.heading}>Care Associate Sign In</Text>
      <Text style={styles.sub}>View Pune visit assignments, Gap Snapshots, and check-ins.</Text>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      <FieldCard style={styles.card}>
        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="priya.nair@carebridge.in"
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

        <ActionButton label="Sign In" loading={isSubmitting} onPress={handleSubmit(onSubmit)} />

        <Link href="/(auth)/register" style={styles.link}>
          New Care Associate? Register & Upload KYC
        </Link>
      </FieldCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 12 },
  heading: { fontSize: 24, fontWeight: '800', color: COLORS.text },
  sub: { fontSize: 14, color: COLORS.textMuted },
  card: { gap: 10 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 12,
    backgroundColor: COLORS.white,
  },
  fieldError: { fontSize: 12, color: COLORS.danger },
  errorBox: { backgroundColor: COLORS.dangerBg, padding: 12, borderRadius: 10 },
  errorText: { fontSize: 13, fontWeight: '700', color: COLORS.danger },
  link: { marginTop: 6, textAlign: 'center', color: COLORS.primary, fontWeight: '700', fontSize: 14 },
});
