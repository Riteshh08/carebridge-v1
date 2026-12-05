import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton, StatusPill, WarmCard } from '../../src/components/UiPrimitives';
import { familyFetch } from '../../src/lib/api';
import { formatInr, formatIstDate } from '../../src/lib/helpers';
import { COLORS } from '../../src/lib/theme';

interface BookingRow {
  id: string;
  bookingNumber: string;
  carePackType: string;
  status: string;
  scheduledDate: string;
  slotWindow: string;
  totalAmount: string;
  familyMember: { fullName: string };
  careService: { name: string };
  assignments: Array<{ isPreferredMatch: boolean; associate: { user: { fullName: string } } }>;
  visit?: { id: string; status: string } | null;
}

const PAST_STATUSES = new Set([
  'COMPLETED',
  'CANCELLED_BY_CUSTOMER',
  'CANCELLED_BY_ADMIN',
  'REFUNDED',
]);

export default function FamilyBookingsScreen() {
  const router = useRouter();
  const [filter, setFilter] = useState<'UPCOMING' | 'PAST'>('UPCOMING');

  const { data, isRefetching, refetch } = useQuery({
    queryKey: ['family-bookings-list'],
    queryFn: () => familyFetch<{ items: BookingRow[] }>('/bookings', { query: { limit: 50 } }),
  });

  const rows = (data?.items ?? []).filter((b) =>
    filter === 'UPCOMING' ? !PAST_STATUSES.has(b.status) : PAST_STATUSES.has(b.status)
  );

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
    >
      <PrimaryButton label="+ Book New Visit or Monthly Pack" onPress={() => router.push('/booking/new')} />

      <View style={styles.tabBar}>
        {(['UPCOMING', 'PAST'] as const).map((t) => (
          <Pressable
            key={t}
            onPress={() => setFilter(t)}
            style={[styles.tabBtn, filter === t && styles.tabBtnActive]}
          >
            <Text style={[styles.tabLabel, filter === t && styles.tabLabelActive]}>
              {t === 'UPCOMING' ? 'Upcoming & Active' : 'Past Visits'}
            </Text>
          </Pressable>
        ))}
      </View>

      {rows.length === 0 ? (
        <WarmCard>
          <Text style={styles.meta}>No {filter.toLowerCase()} bookings found.</Text>
        </WarmCard>
      ) : (
        rows.map((b) => (
          <WarmCard key={b.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.bookingNo}>{b.bookingNumber}</Text>
              <StatusPill status={b.status} />
            </View>
            <Text style={styles.title}>{b.careService.name}</Text>
            <Text style={styles.meta}>
              {b.familyMember.fullName} · {formatIstDate(b.scheduledDate)} ·{' '}
              {b.slotWindow.replaceAll('_', ' ')}
            </Text>
            <Text style={styles.meta}>
              Associate: {b.assignments[0]?.associate.user.fullName ?? 'Pending assignment'}{' '}
              {b.assignments[0]?.isPreferredMatch ? '★ Preferred' : ''}
            </Text>
            <View style={styles.rowBetween}>
              <Text style={styles.price}>{formatInr(b.totalAmount)}</Text>
              {b.visit && (
                <Pressable
                  onPress={() => router.push(`/visit/${b.visit!.id}`)}
                  style={styles.reportLink}
                >
                  <Text style={styles.reportLinkText}>
                    {b.status === 'COMPLETED' ? 'View Visit Report' : 'Live Visit Status'}
                  </Text>
                </Pressable>
              )}
            </View>
          </WarmCard>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 32 },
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
  tabLabel: { fontSize: 13, fontWeight: '700', color: COLORS.textMuted },
  tabLabelActive: { color: COLORS.white },
  card: { gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bookingNo: { fontSize: 12, fontWeight: '700', color: COLORS.textLight },
  title: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  meta: { fontSize: 13, color: COLORS.textMuted },
  price: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  reportLink: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  reportLinkText: { fontSize: 12, fontWeight: '800', color: COLORS.primaryDark },
});
