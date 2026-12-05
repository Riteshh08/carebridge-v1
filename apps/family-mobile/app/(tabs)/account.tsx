import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { PrimaryButton, StatusPill, WarmCard } from '../../src/components/UiPrimitives';
import { familyFetch } from '../../src/lib/api';
import { useFamilyAuth } from '../../src/lib/auth';
import { formatInr, formatIstDateTime } from '../../src/lib/helpers';
import { COLORS } from '../../src/lib/theme';

export default function FamilyAccountScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const { user, logout } = useFamilyAuth();
  const [section, setSection] = useState<'INVOICES' | 'NOTIFICATIONS' | 'SETTINGS'>('INVOICES');

  const invoicesQuery = useQuery({
    queryKey: ['family-invoices'],
    queryFn: () => familyFetch<{ items: Array<any> }>('/invoices', { query: { limit: 20 } }),
  });

  const notificationsQuery = useQuery({
    queryKey: ['family-notifications'],
    queryFn: () => familyFetch<{ items: Array<any>; unreadCount: number }>('/notifications', { query: { limit: 20 } }),
  });

  const prefsQuery = useQuery({
    queryKey: ['family-notif-prefs'],
    queryFn: () => familyFetch<{ pushEnabled: boolean; smsEnabled: boolean; emailEnabled: boolean }>('/notifications/preferences'),
  });

  const updatePrefMutation = useMutation({
    mutationFn: (patch: Record<string, boolean>) =>
      familyFetch('/notifications/preferences', { method: 'PUT', body: patch }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['family-notif-prefs'] }),
  });

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <WarmCard style={styles.card}>
        <Text style={styles.name}>{user?.fullName}</Text>
        <Text style={styles.meta}>
          {user?.email} · {user?.phone}
        </Text>
      </WarmCard>

      <View style={styles.tabBar}>
        {(['INVOICES', 'NOTIFICATIONS', 'SETTINGS'] as const).map((t) => (
          <Pressable
            key={t}
            onPress={() => setSection(t)}
            style={[styles.tabBtn, section === t && styles.tabBtnActive]}
          >
            <Text style={[styles.tabLabel, section === t && styles.tabLabelActive]}>{t}</Text>
          </Pressable>
        ))}
      </View>

      {section === 'INVOICES' && (
        <View style={styles.gap10}>
          {(invoicesQuery.data?.items ?? []).length === 0 ? (
            <WarmCard><Text style={styles.meta}>No GST invoices issued yet.</Text></WarmCard>
          ) : (
            (invoicesQuery.data?.items ?? []).map((inv) => (
              <WarmCard key={inv.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.bold}>{inv.invoiceNumber}</Text>
                  <StatusPill status="CAPTURED" />
                </View>
                <Text style={styles.meta}>
                  Subtotal: {formatInr(inv.subtotalAmount)} · GST (18%): {formatInr(inv.taxAmount)}
                </Text>
                <Text style={styles.bold}>Total: {formatInr(inv.totalAmount)}</Text>
                <Text style={styles.meta}>SAC {inv.sacCode} · Issued {formatIstDateTime(inv.issuedAt)}</Text>
              </WarmCard>
            ))
          )}
        </View>
      )}

      {section === 'NOTIFICATIONS' && (
        <View style={styles.gap10}>
          {(notificationsQuery.data?.items ?? []).length === 0 ? (
            <WarmCard><Text style={styles.meta}>No notifications yet.</Text></WarmCard>
          ) : (
            (notificationsQuery.data?.items ?? []).map((n) => (
              <WarmCard key={n.id} style={styles.card}>
                <Text style={styles.bold}>{n.title}</Text>
                <Text style={styles.body}>{n.body}</Text>
                <Text style={styles.meta}>{formatIstDateTime(n.createdAt)}</Text>
              </WarmCard>
            ))
          )}
        </View>
      )}

      {section === 'SETTINGS' && (
        <View style={styles.gap10}>
          <WarmCard style={styles.card}>
            <Text style={styles.bold}>Notification Channels</Text>
            <View style={styles.rowBetween}>
              <Text style={styles.body}>Push Alerts</Text>
              <Switch
                value={prefsQuery.data?.pushEnabled ?? true}
                onValueChange={(v) => updatePrefMutation.mutate({ pushEnabled: v })}
              />
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.body}>SMS Alerts</Text>
              <Switch
                value={prefsQuery.data?.smsEnabled ?? true}
                onValueChange={(v) => updatePrefMutation.mutate({ smsEnabled: v })}
              />
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.body}>Email Summaries & Invoices</Text>
              <Switch
                value={prefsQuery.data?.emailEnabled ?? true}
                onValueChange={(v) => updatePrefMutation.mutate({ emailEnabled: v })}
              />
            </View>
          </WarmCard>

          <PrimaryButton label="Open Emergency SOS" variant="danger" onPress={() => router.push('/sos')} />
          <PrimaryButton label="Sign Out" variant="outline" onPress={() => void logout()} />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  card: { gap: 6 },
  name: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  bold: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  body: { fontSize: 14, color: COLORS.text },
  meta: { fontSize: 13, color: COLORS.textMuted },
  gap10: { gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 4,
    gap: 4,
  },
  tabBtn: { flex: 1, borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
  tabBtnActive: { backgroundColor: COLORS.primary },
  tabLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  tabLabelActive: { color: COLORS.white },
});
