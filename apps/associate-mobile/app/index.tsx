import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useAssociateAuth } from '../src/lib/auth';
import { COLORS } from '../src/lib/theme';

export default function AssociateSplashIndex() {
  const { user, isLoading } = useAssociateAuth();

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.title}>CareBridge Associate</Text>
        <Text style={styles.sub}>Field Care & Wellness App · Pune</Text>
      </View>
    );
  }

  if (user) {
    return <Redirect href="/(tabs)" />;
  }

  return <Redirect href="/(auth)/login" />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.primaryDark, marginTop: 10 },
  sub: { fontSize: 14, color: COLORS.textMuted },
});
