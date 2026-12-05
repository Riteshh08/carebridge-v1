import { Stack } from 'expo-router';
import { COLORS } from '../../src/lib/theme';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.bg },
        headerTintColor: COLORS.text,
        contentStyle: { backgroundColor: COLORS.bg },
      }}
    >
      <Stack.Screen name="login" options={{ title: 'Associate Sign In' }} />
      <Stack.Screen name="register" options={{ title: 'Associate Onboarding' }} />
    </Stack>
  );
}
