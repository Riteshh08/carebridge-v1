import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFamilyAuth } from '../src/lib/auth';
import { COLORS } from '../src/lib/theme';
import { useFamilyUiStore } from '../src/store/uiStore';

export default function SplashIndex() {
  const { user, isLoading } = useFamilyAuth();
  const hasCompletedOnboarding = useFamilyUiStore((s) => s.hasCompletedOnboarding);

  if (isLoading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.title}>CareBridge Family</Text>
        <Text style={styles.sub}>Warm eldercare for your parents in Pune</Text>
      </View>
    );
  }

  if (user) {
    return <Redirect href="/(tabs)" />;
  }

  if (!hasCompletedOnboarding) {
    return <Redirect href="/(auth)/onboarding" />;
  }

  return <Redirect href="/(auth)/login" />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.primaryDark, marginTop: 12 },
  sub: { fontSize: 14, color: COLORS.textMuted, textAlign: 'center' },
});
