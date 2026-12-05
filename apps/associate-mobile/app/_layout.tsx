import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AssociateAuthProvider } from '../src/lib/auth';
import { COLORS } from '../src/lib/theme';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, retry: 1 },
  },
});

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <AssociateAuthProvider>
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
          <Stack.Screen name="visit/[id]/briefing" options={{ title: 'Pre-Visit Briefing & Gap Snapshot' }} />
          <Stack.Screen name="visit/[id]/workspace" options={{ title: 'Active Visit Workspace' }} />
          <Stack.Screen name="sos" options={{ title: 'Emergency SOS', headerTintColor: COLORS.danger }} />
        </Stack>
      </AssociateAuthProvider>
    </QueryClientProvider>
  );
}
