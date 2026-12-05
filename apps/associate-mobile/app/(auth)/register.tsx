import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema } from '@carebridge/shared-validation';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { z } from 'zod';
import { ActionButton, FieldCard } from '../../src/components/UiPrimitives';
import { useAssociateAuth } from '../../src/lib/auth';
import { COLORS } from '../../src/lib/theme';

const assocRegisterSchema = registerSchema.omit({ role: true, city: true });
type AssocRegisterForm = z.infer<typeof assocRegisterSchema>;

export default function AssociateRegisterScreen() {
  const router = useRouter();
  const { register } = useAssociateAuth();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AssocRegisterForm>({
    resolver: zodResolver(assocRegisterSchema),
    defaultValues: { fullName: '', email: '', phone: '', password: '' },
  });

  const fullNameField = useController({ control, name: 'fullName' });
  const emailField = useController({ control, name: 'email' });
  const phoneField = useController({ control, name: 'phone' });
  const passwordField = useController({ control, name: 'password' });

  const onSubmit = async (values: AssocRegisterForm) => {
    setErrorMsg(null);
    try {
      await register({ ...values, city: 'Pune' });
      router.replace('/(tabs)/profile');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>Join CareBridge Pune</Text>
      <Text style={styles.sub}>
        Register your caregiver account, then upload ID & Police Clearance for verification.
      </Text>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      <FieldCard style={styles.card}>
        <Text style={styles.label}>Full Name</Text>
        <TextInput
          style={styles.input}
          value={fullNameField.field.value}
          onChangeText={fullNameField.field.onChange}
          placeholder="Priya Nair"
        />
        {errors.fullName && <Text style={styles.fieldError}>{errors.fullName.message}</Text>}

        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          autoCapitalize="none"
          keyboardType="email-address"
          value={emailField.field.value}
          onChangeText={emailField.field.onChange}
          placeholder="priya.nair@carebridge.in"
        />
        {errors.email && <Text style={styles.fieldError}>{errors.email.message}</Text>}

        <Text style={styles.label}>Mobile Number (+91)</Text>
        <TextInput
          style={styles.input}
          keyboardType="phone-pad"
          value={phoneField.field.value}
          onChangeText={phoneField.field.onChange}
          placeholder="9822022201"
        />
        {errors.phone && <Text style={styles.fieldError}>{errors.phone.message}</Text>}

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          secureTextEntry
          value={passwordField.field.value}
          onChangeText={passwordField.field.onChange}
        />
        {errors.password && <Text style={styles.fieldError}>{errors.password.message}</Text>}

        <ActionButton label="Create Associate Account" loading={isSubmitting} onPress={handleSubmit(onSubmit)} />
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
});
