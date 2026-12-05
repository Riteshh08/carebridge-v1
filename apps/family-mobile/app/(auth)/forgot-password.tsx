import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { PrimaryButton, WarmCard } from '../../src/components/UiPrimitives';
import { familyFetch } from '../../src/lib/api';
import { COLORS } from '../../src/lib/theme';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setLoading(true);
    try {
      const res = await familyFetch<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: { email },
        skipAuth: true,
      });
      setMessage(res.message);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <WarmCard style={styles.card}>
        <Text style={styles.title}>Reset your password</Text>
        <Text style={styles.sub}>Enter your registered email to receive reset instructions.</Text>
        <TextInput
          style={styles.input}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="rohan.sharma@example.com"
          value={email}
          onChangeText={setEmail}
        />
        <PrimaryButton label="Send Reset Link" loading={loading} onPress={handleSubmit} />
        {message && <Text style={styles.msg}>{message}</Text>}
      </WarmCard>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  card: { gap: 12 },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.text },
  sub: { fontSize: 14, color: COLORS.textMuted },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12, backgroundColor: COLORS.white },
  msg: { fontSize: 13, color: COLORS.primaryDark, fontWeight: '600' },
});
