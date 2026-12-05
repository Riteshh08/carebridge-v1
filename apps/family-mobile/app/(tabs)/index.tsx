import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { AlertTriangle, CalendarPlus, FileText, Star } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton, StatusPill, WarmCard } from '../../src/components/UiPrimitives';
import { familyFetch } from '../../src/lib/api';
import { useFamilyAuth } from '../../src/lib/auth';
import { formatIstDate, getVisitCountdownLabel } from '../../src/lib/helpers';
import { COLORS } from '../../src/lib/theme';
import { useFamilyUiStore } from '../../src/store/uiStore';

interface FamilyMemberSummary {
  id: string;
  fullName: string;
  age: number;
  mobilityLevel: string;
  preferredAssociate?: { user: { fullName: string } } | null;
  addresses: Array<{ locality: string; city: string }>;
}

interface BookingItem {
  id: string;
  bookingNumber: string;
  status: string;
  scheduledDate: string;
  slotWindow: string;
  careService: { name: string };
  visit?: { id: string; status: string } | null;
}

interface VisitItem {
  id: string;
  status: string;
  scheduledDate: string;
  isReportPublished?: boolean;
  summaryReportText?: string | null;
  familyMember: { fullName: string };
  associate?: { user: { fullName: string } } | null;
}

export default function FamilyHomeDashboard() {
  const router = useRouter();
  const { user } = useFamilyAuth();
  const { selectedFamilyMemberId, setSelectedFamilyMemberId } = useFamilyUiStore();

  const membersQuery = useQuery({
    queryKey: ['family-members'],
    queryFn: () => familyFetch<{ items: FamilyMemberSummary[] }>('/family-members', { query: { limit: 10 } }),
  });

  const bookingsQuery = useQuery({
    queryKey: ['family-bookings-home'],
    queryFn: () => familyFetch<{ items: BookingItem[] }>('/bookings', { query: { limit: 10 } }),
  });

  const visitsQuery = useQuery({
    queryKey: ['family-visits-home'],
    queryFn: () => familyFetch<{ items: VisitItem[] }>('/visits', { query: { limit: 10 } }),
  });

  const members = membersQuery.data?.items ?? [];
  const activeMember =
    members.find((m) => m.id === selectedFamilyMemberId) ?? members[0] ?? null;

  useEffect(() => {
    if (!selectedFamilyMemberId && members[0]) {
      setSelectedFamilyMemberId(members[0].id);
    }
  }, [members, selectedFamilyMemberId, setSelectedFamilyMemberId]);

  const upcomingBooking = (bookingsQuery.data?.items ?? []).find((b) =>
    ['PENDING_PAYMENT', 'PENDING_REVIEW', 'ASSIGNED', 'CONFIRMED', 'IN_PROGRESS'].includes(b.status)
  );

  const latestCompletedVisit = (visitsQuery.data?.items ?? []).find(
    (v) => v.status === 'COMPLETED'
  );

  const refreshing = membersQuery.isRefetching || bookingsQuery.isRefetching || visitsQuery.isRefetching;

  const onRefresh = () => {
    void membersQuery.refetch();
    void bookingsQuery.refetch();
    void visitsQuery.refetch();
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.greeting}>Namaste, {user?.fullName?.split(' ')[0] ?? 'Family'}</Text>
          <Text style={styles.subGreeting}>Pune CareBridge Family Dashboard</Text>
        </View>
        <Pressable
          onPress={() => router.push('/sos')}
          accessibilityRole="button"
          accessibilityLabel="Trigger Emergency SOS"
          style={styles.sosChip}
        >
          <AlertTriangle size={16} color={COLORS.white} />
          <Text style={styles.sosChipText}>SOS</Text>
        </Pressable>
      </View>

      {/* Elderly Parent Card with Preferred Associate Badge */}
      {activeMember ? (
        <WarmCard style={styles.parentCard}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.parentName}>
                {activeMember.fullName} ({activeMember.age} yrs)
              </Text>
              <Text style={styles.metaText}>
                {activeMember.addresses[0]?.locality ?? 'Pune'} · {activeMember.mobilityLevel}
              </Text>
            </View>
            <Pressable onPress={() => router.push('/(tabs)/elder')}>
              <Text style={styles.linkText}>Open Hub</Text>
            </Pressable>
          </View>

          <View style={styles.preferredBadge}>
            <Star size={14} color={COLORS.primaryDark} />
            <Text style={styles.preferredBadgeText}>
              Preferred Associate:{' '}
              {activeMember.preferredAssociate?.user.fullName ?? 'Will be matched on 1st visit'}
            </Text>
          </View>
        </WarmCard>
      ) : (
        <WarmCard style={styles.parentCard}>
          <Text style={styles.parentName}>Add your parent&apos;s profile</Text>
          <Text style={styles.metaText}>
            Set up Pune address, medical conditions, and local neighbor emergency contact.
          </Text>
          <PrimaryButton label="Add Elderly Parent" onPress={() => router.push('/(tabs)/elder')} />
        </WarmCard>
      )}

      {/* Next Upcoming Visit Countdown & Active Booking */}
      <WarmCard style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Next Upcoming Visit</Text>
        {upcomingBooking ? (
          <View style={styles.gap8}>
            <View style={styles.rowBetween}>
              <Text style={styles.countdownText}>
                {getVisitCountdownLabel(upcomingBooking.scheduledDate)}
              </Text>
              <StatusPill status={upcomingBooking.status} />
            </View>
            <Text style={styles.bodyText}>{upcomingBooking.careService.name}</Text>
            <Text style={styles.metaText}>
              {formatIstDate(upcomingBooking.scheduledDate)} ·{' '}
              {upcomingBooking.slotWindow.replaceAll('_', ' ')}
            </Text>
          </View>
        ) : (
          <Text style={styles.metaText}>No upcoming visit scheduled right now.</Text>
        )}
      </WarmCard>

      {/* Quick Book CTA */}
      <Pressable
        onPress={() => router.push('/booking/new')}
        accessibilityRole="button"
        style={styles.bookCta}
      >
        <CalendarPlus size={20} color={COLORS.white} />
        <Text style={styles.bookCtaText}>Book Visit / Monthly Care Pack</Text>
      </Pressable>

      {/* Latest Visit Report Highlight */}
      <WarmCard style={styles.sectionCard}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Latest Visit Report</Text>
          <FileText size={18} color={COLORS.primary} />
        </View>
        {latestCompletedVisit ? (
          <View style={styles.gap8}>
            <Text style={styles.metaText}>
              {formatIstDate(latestCompletedVisit.scheduledDate)} · Associate:{' '}
              {latestCompletedVisit.associate?.user.fullName ?? 'CareBridge Associate'}
            </Text>
            <Text style={styles.bodyText} numberOfLines={3}>
              {latestCompletedVisit.summaryReportText ??
                'Visit completed. Tap below to inspect vitals, checklist, and notes.'}
            </Text>
            <PrimaryButton
              label="View Consolidated Visit Report"
              variant="outline"
              onPress={() => router.push(`/visit/${latestCompletedVisit.id}`)}
            />
          </View>
        ) : (
          <Text style={styles.metaText}>
            Your first completed visit report and vitals summary will appear here.
          </Text>
        )}
      </WarmCard>

      {/* Prominent Emergency SOS Card */}
      <WarmCard style={styles.sosBanner}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sosTitle}>24×7 Emergency SOS</Text>
            <Text style={styles.sosSub}>
              Alerts local neighbor contact, family & Pune Ops with GPS, plus 112 dialer fallback.
            </Text>
          </View>
        </View>
        <PrimaryButton
          label="Open Emergency SOS"
          variant="danger"
          onPress={() => router.push('/sos')}
        />
      </WarmCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greeting: { fontSize: 22, fontWeight: '800', color: COLORS.text },
  subGreeting: { fontSize: 13, color: COLORS.textMuted },
  sosChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.danger,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
  },
  sosChipText: { color: COLORS.white, fontWeight: '800', fontSize: 13 },
  parentCard: { gap: 10, backgroundColor: COLORS.cardSoft },
  parentName: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  preferredBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  preferredBadgeText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryDark },
  sectionCard: { gap: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  countdownText: { fontSize: 20, fontWeight: '800', color: COLORS.primary },
  bodyText: { fontSize: 14, lineHeight: 20, color: COLORS.text },
  metaText: { fontSize: 13, color: COLORS.textMuted },
  linkText: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  gap8: { gap: 6 },
  bookCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    minHeight: 52,
    paddingHorizontal: 16,
  },
  bookCtaText: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  sosBanner: { gap: 12, borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
  sosTitle: { fontSize: 16, fontWeight: '800', color: COLORS.danger },
  sosSub: { fontSize: 13, color: '#7F1D1D', marginTop: 2 },
});
