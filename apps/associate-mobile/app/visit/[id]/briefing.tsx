import { useQuery } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MapPin, Navigation } from 'lucide-react-native';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ActionButton, FieldCard, StatusPill } from '../../../src/components/UiPrimitives';
import { associateFetch } from '../../../src/lib/api';
import { formatIstDateTime } from '../../../src/lib/helpers';
import { COLORS } from '../../../src/lib/theme';

interface VisitBriefing {
  id: string;
  status: string;
  scheduledDate: string;
  slotWindow: string;
  familyMember: {
    fullName: string;
    age: number;
    mobilityLevel: string;
    allergies?: string[];
    medicalConditionsSummary?: string | null;
    localEmergencyContactName: string;
    localEmergencyContactPhone: string;
  };
  booking: {
    bookingNumber: string;
    specialInstructions?: string | null;
    address: {
      addressLine1: string;
      addressLine2?: string | null;
      locality: string;
      pincode: string;
      latitude: string;
      longitude: string;
      accessNotes?: string | null;
    };
  };
}

interface GapSnapshot {
  lastVisitDate?: string | null;
  lastAssociateName?: string | null;
  previousHandoverNote?: string | null;
  profileOrAllergiesUpdatedSinceLastVisit: boolean;
  carePlanUpdatedSinceLastVisit: boolean;
  openActionFlags: string[];
  recentVitalsTrend: Array<{
    id: string;
    systolicBp?: number | null;
    diastolicBp?: number | null;
    spo2Percent?: number | null;
    bloodGlucoseMgDl?: string | null;
    recordedAt: string;
  }>;
}

export default function PreVisitBriefingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const visitQuery = useQuery({
    queryKey: ['associate-visit', id],
    enabled: Boolean(id),
    queryFn: () => associateFetch<VisitBriefing>(`/visits/${id}`),
  });

  const gapQuery = useQuery({
    queryKey: ['associate-visit-gap', id],
    enabled: Boolean(id),
    queryFn: () => associateFetch<GapSnapshot>(`/visits/${id}/gap-snapshot`),
  });

  const visit = visitQuery.data;
  const gap = gapQuery.data;

  if (!visit) {
    return (
      <View style={styles.center}>
        <Text style={styles.meta}>Loading pre-visit briefing...</Text>
      </View>
    );
  }

  const addr = visit.booking.address;
  const openMaps = () => {
    void Linking.openURL(`https://maps.google.com/?q=${addr.latitude},${addr.longitude}`);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <FieldCard style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>{visit.familyMember.fullName} ({visit.familyMember.age}y)</Text>
          <StatusPill status={visit.status} />
        </View>
        <Text style={styles.meta}>
          Mobility: {visit.familyMember.mobilityLevel} · Booking {visit.booking.bookingNumber}
        </Text>
        <View style={styles.addrBox}>
          <MapPin size={16} color={COLORS.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.body}>
              {addr.addressLine1}, {addr.locality} ({addr.pincode})
            </Text>
            {addr.accessNotes && <Text style={styles.meta}>Access: {addr.accessNotes}</Text>}
          </View>
        </View>
        <ActionButton label="Open Navigation in Maps" variant="outline" onPress={openMaps} />
        {visit.booking.specialInstructions && (
          <Text style={styles.highlight}>Note: {visit.booking.specialInstructions}</Text>
        )}
      </FieldCard>

      {/* 15-Day Gap Snapshot */}
      <FieldCard style={{ ...styles.card, backgroundColor: COLORS.cardSoft }}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>15-Day Gap Snapshot</Text>
          <Navigation size={16} color={COLORS.primary} />
        </View>
        <Text style={styles.meta}>
          Last Visit: {gap?.lastVisitDate ? formatIstDateTime(gap.lastVisitDate) : 'First visit'}
          {gap?.lastAssociateName ? ` (${gap.lastAssociateName})` : ''}
        </Text>

        <Text style={styles.subHead}>Previous Visit Handover Note</Text>
        <Text style={styles.body}>
          {gap?.previousHandoverNote ?? 'No previous handover note recorded.'}
        </Text>

        {(gap?.profileOrAllergiesUpdatedSinceLastVisit || gap?.carePlanUpdatedSinceLastVisit) && (
          <Text style={styles.alertNote}>
            Family updated medical / care plan details since the last visit. Review allergies & tasks carefully.
          </Text>
        )}

        {(gap?.openActionFlags ?? []).length > 0 && (
          <View style={styles.gap6}>
            <Text style={styles.subHead}>Open Action Flags</Text>
            {gap!.openActionFlags.map((flag, i) => (
              <Text key={i} style={styles.flagText}>• {flag}</Text>
            ))}
          </View>
        )}

        <Text style={styles.subHead}>Recent Vitals Baseline</Text>
        {(gap?.recentVitalsTrend ?? []).slice(0, 3).map((vr) => (
          <Text key={vr.id} style={styles.meta}>
            {formatIstDateTime(vr.recordedAt)}: BP {vr.systolicBp ?? '—'}/{vr.diastolicBp ?? '—'}, SpO2{' '}
            {vr.spo2Percent ?? '—'}%, Glucose {vr.bloodGlucoseMgDl ?? '—'}
          </Text>
        ))}
      </FieldCard>

      <FieldCard style={styles.card}>
        <Text style={styles.sectionTitle}>Allergies & Local Safety Contact</Text>
        <Text style={styles.body}>
          Allergies:{' '}
          {visit.familyMember.allergies?.length
            ? visit.familyMember.allergies.join(', ')
            : 'None reported'}
        </Text>
        <Text style={styles.body}>
          Local Neighbor: {visit.familyMember.localEmergencyContactName} (
          {visit.familyMember.localEmergencyContactPhone})
        </Text>
      </FieldCard>

      <ActionButton
        label="Open Active Visit Workspace"
        onPress={() => router.push(`/visit/${visit.id}/workspace`)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  card: { gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.primaryDark },
  subHead: { fontSize: 13, fontWeight: '800', color: COLORS.text, marginTop: 4 },
  body: { fontSize: 14, lineHeight: 20, color: COLORS.text },
  meta: { fontSize: 13, color: COLORS.textMuted },
  addrBox: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginVertical: 4 },
  highlight: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primaryDark,
    backgroundColor: COLORS.primaryLight,
    padding: 8,
    borderRadius: 8,
  },
  alertNote: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.amber,
    backgroundColor: COLORS.amberBg,
    padding: 8,
    borderRadius: 8,
  },
  flagText: { fontSize: 13, fontWeight: '700', color: COLORS.danger },
  gap6: { gap: 4 },
});
