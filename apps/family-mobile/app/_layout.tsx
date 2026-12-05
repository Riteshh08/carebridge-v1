import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { FamilyAuthProvider } from '../src/lib/auth';
import { COLORS } from '../src/lib/theme';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <FamilyAuthProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: COLORS.bg },
            headerTintColor: COLORS.text,
            contentStyle: { backgroundColor: COLORS.bg },
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="booking/new" options={{ title: 'Book Care Visit / Pack' }} />
          <Stack.Screen name="visit/[id]" options={{ title: 'Consolidated Visit Report' }} />
          <Stack.Screen name="sos" options={{ title: 'Emergency SOS', headerTintColor: COLORS.danger }} />
        </Stack>
      </FamilyAuthProvider>
    </QueryClientProvider>
  );
}
