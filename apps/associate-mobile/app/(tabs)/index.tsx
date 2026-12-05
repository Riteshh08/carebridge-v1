import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { AlertTriangle, Bell, CheckCircle2 } from 'lucide-react-native';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import {
  ActionButton,
  FieldCard,
  OfflineSyncBanner,
  StatusPill,
} from '../../src/components/UiPrimitives';
import { associateFetch } from '../../src/lib/api';
import { formatIstDate, getOfferSlaLabel } from '../../src/lib/helpers';
import { COLORS } from '../../src/lib/theme';

interface AssociateProfile {
  id: string;
  verificationStatus: string;
  isAvailableForWork: boolean;
  preferredAreas: string[];
  languagesSpoken: string[];
  specializations: string[];
  yearsExperience: number;
  completedVisitsCount: number;
  user: { fullName: string };
}

interface BookingOffer {
  id: string;
  bookingNumber: string;
  status: string;
  scheduledDate: string;
  slotWindow: string;
  version: number;
  familyMember: { fullName: string };
  address: { locality: string };
  careService: { name: string };
  assignments: Array<{ assignedAt: string; isPreferredMatch: boolean }>;
  visit?: { id: string; status: string } | null;
}

export default function AssociateHomeDashboard() {
  const router = useRouter();
  const qc = useQueryClient();

  const profileQuery = useQuery({
    queryKey: ['associate-me'],
    queryFn: () => associateFetch<AssociateProfile>('/associates/me'),
  });

  const bookingsQuery = useQuery({
    queryKey: ['associate-bookings'],
    queryFn: () => associateFetch<{ items: BookingOffer[] }>('/bookings', { query: { limit: 30 } }),
  });

  const notificationsQuery = useQuery({
    queryKey: ['associate-notifications'],
    queryFn: () =>
      associateFetch<{ unreadCount: number }>('/notifications', { query: { limit: 5 } }),
  });

  const toggleAvailabilityMutation = useMutation({
    mutationFn: (nextAvailable: boolean) => {
      const p = profileQuery.data!;
      return associateFetch('/associates/me', {
        method: 'PUT',
        body: {
          preferredAreas: p.preferredAreas?.length ? p.preferredAreas : ['Kothrud'],
          languagesSpoken: p.languagesSpoken?.length ? p.languagesSpoken : ['Marathi'],
          specializations: p.specializations ?? [],
          yearsExperience: p.yearsExperience ?? 0,
          isAvailableForWork: nextAvailable,
        },
      });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['associate-me'] }),
  });

  const respondOfferMutation = useMutation({
    mutationFn: (vars: { bookingId: string; expectedVersion: number; action: 'ACCEPT' | 'REJECT' }) =>
      associateFetch(`/bookings/${vars.bookingId}/associate-response`, {
        method: 'POST',
        body: { action: vars.action, expectedVersion: vars.expectedVersion },
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['associate-bookings'] }),
  });

  const profile = profileQuery.data;
  const allBookings = bookingsQuery.data?.items ?? [];
  const pendingOffers = allBookings.filter((b) => b.status === 'ASSIGNED');
  const activeUpcoming = allBookings.filter((b) =>
    ['CONFIRMED', 'IN_PROGRESS'].includes(b.status)
  );

  const refreshing = profileQuery.isRefetching || bookingsQuery.isRefetching;

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void profileQuery.refetch();
            void bookingsQuery.refetch();
          }}
        />
      }
    >
      <OfflineSyncBanner />

      <View style={styles.headerRow}>
        <View>
          <Text style={styles.greeting}>{profile?.user.fullName ?? 'Care Associate'}</Text>
          <Text style={styles.sub}>
            {profile?.completedVisitsCount ?? 0} visits completed ·{' '}
            {notificationsQuery.data?.unreadCount ?? 0} unread alerts
          </Text>
        </View>
        <Pressable onPress={() => router.push('/sos')} style={styles.sosBtn}>
          <AlertTriangle size={15} color={COLORS.white} />
          <Text style={styles.sosBtnText}>SOS</Text>
        </Pressable>
      </View>

      {profile && (
        <FieldCard style={styles.availCard}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Available for Pune Assignments</Text>
              <StatusPill status={profile.verificationStatus} />
            </View>
            <Switch
              value={profile.isAvailableForWork}
              disabled={profile.verificationStatus !== 'APPROVED'}
              onValueChange={(val) => toggleAvailabilityMutation.mutate(val)}
            />
          </View>
          {profile.verificationStatus !== 'APPROVED' && (
            <Pressable onPress={() => router.push('/(tabs)/profile')}>
              <Text style={styles.warnLink}>
                Complete KYC & Police Verification to accept visits →
              </Text>
            </Pressable>
          )}
        </FieldCard>
      )}

      {/* Pending Assignment Offers */}
      <Text style={styles.sectionHeader}>Pending Assignment Offers ({pendingOffers.length})</Text>
      {pendingOffers.length === 0 ? (
        <FieldCard>
          <Text style={styles.meta}>No pending assignment offers right now.</Text>
        </FieldCard>
      ) : (
        pendingOffers.map((offer) => (
          <FieldCard key={offer.id} style={styles.offerCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>{offer.familyMember.fullName}</Text>
              <Text style={styles.slaText}>
                {offer.assignments[0]?.assignedAt
                  ? getOfferSlaLabel(offer.assignments[0].assignedAt)
                  : 'Action needed'}
              </Text>
            </View>
            <Text style={styles.meta}>
              {offer.careService.name} · {offer.address.locality}, Pune
            </Text>
            <Text style={styles.meta}>
              {formatIstDate(offer.scheduledDate)} · {offer.slotWindow.replaceAll('_', ' ')}
            </Text>
            {offer.assignments[0]?.isPreferredMatch && (
              <Text style={styles.preferredTag}>★ Family Preferred Associate Match</Text>
            )}
            <View style={styles.btnRow}>
              <View style={{ flex: 1 }}>
                <ActionButton
                  label="Accept"
                  loading={respondOfferMutation.isPending}
                  onPress={() =>
                    respondOfferMutation.mutate({
                      bookingId: offer.id,
                      expectedVersion: offer.version,
                      action: 'ACCEPT',
                    })
                  }
                />
              </View>
              <View style={{ flex: 1 }}>
                <ActionButton
                  label="Reject"
                  variant="outline"
                  loading={respondOfferMutation.isPending}
                  onPress={() =>
                    respondOfferMutation.mutate({
                      bookingId: offer.id,
                      expectedVersion: offer.version,
                      action: 'REJECT',
                    })
                  }
                />
              </View>
            </View>
          </FieldCard>
        ))
      )}

      {/* Today's / Upcoming Visits */}
      <Text style={styles.sectionHeader}>Confirmed & Active Visits ({activeUpcoming.length})</Text>
      {activeUpcoming.length === 0 ? (
        <FieldCard>
          <Text style={styles.meta}>Accepted visits will appear here with Pre-Visit Gap Snapshot.</Text>
        </FieldCard>
      ) : (
        activeUpcoming.map((b) => (
          <FieldCard key={b.id} style={styles.visitCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>{b.familyMember.fullName}</Text>
              <StatusPill status={b.status} />
            </View>
            <Text style={styles.meta}>
              {b.address.locality} · {formatIstDate(b.scheduledDate)} ·{' '}
              {b.slotWindow.replaceAll('_', ' ')}
            </Text>
            {b.visit && (
              <View style={styles.btnRow}>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    label="15-Day Briefing"
                    variant="outline"
                    onPress={() => router.push(`/visit/${b.visit!.id}/briefing`)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    label={b.status === 'IN_PROGRESS' ? 'Resume Visit' : 'Start Visit'}
                    onPress={() => router.push(`/visit/${b.visit!.id}/workspace`)}
                  />
                </View>
              </View>
            )}
          </FieldCard>
        ))
      )}

      <FieldCard style={styles.statsFooter}>
        <View style={styles.rowBetween}>
          <View style={styles.rowGap}>
            <CheckCircle2 size={18} color={COLORS.primary} />
            <Text style={styles.meta}>Completed Visits: {profile?.completedVisitsCount ?? 0}</Text>
          </View>
          <View style={styles.rowGap}>
            <Bell size={18} color={COLORS.primary} />
            <Text style={styles.meta}>Alerts: {notificationsQuery.data?.unreadCount ?? 0}</Text>
          </View>
        </View>
      </FieldCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greeting: { fontSize: 20, fontWeight: '800', color: COLORS.text },
  sub: { fontSize: 13, color: COLORS.textMuted },
  sosBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.danger,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
  },
  sosBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 13 },
  availCard: { gap: 10, backgroundColor: COLORS.cardSoft },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  warnLink: { fontSize: 13, fontWeight: '700', color: COLORS.amber },
  sectionHeader: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginTop: 4 },
  offerCard: { gap: 8, borderColor: '#FDE68A' },
  visitCard: { gap: 8 },
  slaText: { fontSize: 11, fontWeight: '800', color: COLORS.amber },
  preferredTag: { fontSize: 12, fontWeight: '700', color: COLORS.primaryDark },
  meta: { fontSize: 13, color: COLORS.textMuted },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  statsFooter: { marginTop: 4 },
});
