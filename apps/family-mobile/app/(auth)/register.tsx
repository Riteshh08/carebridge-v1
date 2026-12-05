import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema } from '@carebridge/shared-validation';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { z } from 'zod';
import { PrimaryButton, WarmCard } from '../../src/components/UiPrimitives';
import { useFamilyAuth } from '../../src/lib/auth';
import { COLORS } from '../../src/lib/theme';

const familyRegisterFormSchema = registerSchema.omit({ role: true, city: true });
type FamilyRegisterForm = z.infer<typeof familyRegisterFormSchema>;

export default function FamilyRegisterScreen() {
  const router = useRouter();
  const { register: registerCustomer } = useFamilyAuth();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FamilyRegisterForm>({
    resolver: zodResolver(familyRegisterFormSchema),
    defaultValues: { fullName: '', email: '', phone: '', password: '' },
  });

  const fullNameField = useController({ control, name: 'fullName' });
  const emailField = useController({ control, name: 'email' });
  const phoneField = useController({ control, name: 'phone' });
  const passwordField = useController({ control, name: 'password' });

  const onSubmit = async (values: FamilyRegisterForm) => {
    setErrorMsg(null);
    try {
      await registerCustomer({ ...values, city: 'Pune' });
      router.replace('/(tabs)');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>Create Family Account</Text>
      <Text style={styles.sub}>CareBridge V1 serves parents residing in Pune, Maharashtra.</Text>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      <WarmCard style={styles.formCard}>
        <Text style={styles.label}>Your Full Name</Text>
        <TextInput
          style={styles.input}
          value={fullNameField.field.value}
          onChangeText={fullNameField.field.onChange}
          placeholder="Rohan Sharma"
        />
        {errors.fullName && <Text style={styles.fieldError}>{errors.fullName.message}</Text>}

        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          autoCapitalize="none"
          keyboardType="email-address"
          value={emailField.field.value}
          onChangeText={emailField.field.onChange}
          placeholder="rohan@example.com"
        />
        {errors.email && <Text style={styles.fieldError}>{errors.email.message}</Text>}

        <Text style={styles.label}>Indian Mobile (+91)</Text>
        <TextInput
          style={styles.input}
          keyboardType="phone-pad"
          value={phoneField.field.value}
          onChangeText={phoneField.field.onChange}
          placeholder="9822011101"
        />
        {errors.phone && <Text style={styles.fieldError}>{errors.phone.message}</Text>}

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          secureTextEntry
          value={passwordField.field.value}
          onChangeText={passwordField.field.onChange}
          placeholder="Min 8 chars, upper, lower & digit"
        />
        {errors.password && <Text style={styles.fieldError}>{errors.password.message}</Text>}

        <PrimaryButton label="Create Account" loading={isSubmitting} onPress={handleSubmit(onSubmit)} />
      </WarmCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 14 },
  heading: { fontSize: 24, fontWeight: '800', color: COLORS.text },
  sub: { fontSize: 14, color: COLORS.textMuted },
  formCard: { gap: 10 },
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
});
