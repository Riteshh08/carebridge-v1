import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusPill, WarmCard } from '../../src/components/UiPrimitives';
import { familyFetch } from '../../src/lib/api';
import { formatIstDateTime } from '../../src/lib/helpers';
import { COLORS } from '../../src/lib/theme';

interface ConsolidatedVisitDetail {
  id: string;
  status: string;
  scheduledDate: string;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
  summaryReportText?: string | null;
  isReportPublished: boolean;
  familyMember: { fullName: string };
  associate?: { user: { fullName: string } } | null;
  tasks: Array<{ id: string; title: string; isCompleted: boolean; notes?: string | null }>;
  vitalRecords: Array<{
    id: string;
    systolicBp?: number | null;
    diastolicBp?: number | null;
    heartRateBpm?: number | null;
    spo2Percent?: number | null;
    bloodGlucoseMgDl?: string | null;
  }>;
  medicationRecords: Array<{
    id: string;
    medicationName: string;
    dosageLabel: string;
    status: string;
    documentationNote?: string | null;
  }>;
  notes: Array<{ id: string; category: string; content: string }>;
  photos: Array<{ id: string; caption?: string | null }>;
  aiSummary?: {
    summaryText: string;
    highlightsJson: string[];
    followUpObservationsJson: string[];
    disclaimerLabel: string;
  } | null;
}

export default function ConsolidatedVisitReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});

  const { data: visit, isLoading } = useQuery({
    queryKey: ['visit-detail', id],
    enabled: Boolean(id),
    queryFn: () => familyFetch<ConsolidatedVisitDetail>(`/visits/${id}`),
  });

  const loadPresignedPhoto = async (photoId: string) => {
    const res = await familyFetch<{ url: string }>('/storage/presign-download', {
      method: 'POST',
      body: { entityType: 'VISIT_PHOTO', recordId: photoId },
    });
    setPhotoUrls((prev) => ({ ...prev, [photoId]: res.url }));
  };

  if (isLoading || !visit) {
    return (
      <View style={styles.center}>
        <Text style={styles.meta}>Loading visit report...</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <WarmCard style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>{visit.familyMember.fullName}</Text>
          <StatusPill status={visit.status} />
        </View>
        <Text style={styles.meta}>
          Associate: {visit.associate?.user.fullName ?? 'Pending assignment'}
        </Text>
        <Text style={styles.meta}>Checked In: {formatIstDateTime(visit.checkedInAt)}</Text>
        <Text style={styles.meta}>Checked Out: {formatIstDateTime(visit.checkedOutAt)}</Text>
      </WarmCard>

      {visit.aiSummary && (
        <WarmCard style={{ ...styles.card, backgroundColor: COLORS.cardSoft }}>
          <Text style={styles.sectionTitle}>Family Care Update</Text>
          <Text style={styles.body}>{visit.aiSummary.summaryText}</Text>
          {(visit.aiSummary.highlightsJson ?? []).map((h, i) => (
            <Text key={i} style={styles.bullet}>• {h}</Text>
          ))}
          <Text style={styles.disclaimer}>{visit.aiSummary.disclaimerLabel}</Text>
        </WarmCard>
      )}

      <WarmCard style={styles.card}>
        <Text style={styles.sectionTitle}>Vitals Recorded</Text>
        {visit.vitalRecords.length === 0 ? (
          <Text style={styles.meta}>No vitals recorded yet.</Text>
        ) : (
          visit.vitalRecords.map((vr) => (
            <Text key={vr.id} style={styles.body}>
              BP: {vr.systolicBp ?? '—'}/{vr.diastolicBp ?? '—'} mmHg · Pulse: {vr.heartRateBpm ?? '—'} bpm · SpO2:{' '}
              {vr.spo2Percent ?? '—'}% · Glucose: {vr.bloodGlucoseMgDl ?? '—'} mg/dL
            </Text>
          ))
        )}
      </WarmCard>

      <WarmCard style={styles.card}>
        <Text style={styles.sectionTitle}>Checklist & Medication Documentation</Text>
        {visit.tasks.map((t) => (
          <Text key={t.id} style={styles.bullet}>
            {t.isCompleted ? '✓' : '○'} {t.title} {t.notes ? `(${t.notes})` : ''}
          </Text>
        ))}
        {visit.medicationRecords.map((m) => (
          <Text key={m.id} style={styles.bullet}>
            • {m.medicationName} ({m.dosageLabel}): {m.status.replaceAll('_', ' ')}
          </Text>
        ))}
      </WarmCard>

      {visit.notes.length > 0 && (
        <WarmCard style={styles.card}>
          <Text style={styles.sectionTitle}>Associate Notes</Text>
          {visit.notes.map((n) => (
            <Text key={n.id} style={styles.body}>
              [{n.category}] {n.content}
            </Text>
          ))}
        </WarmCard>
      )}

      {visit.photos.length > 0 && (
        <WarmCard style={styles.card}>
          <Text style={styles.sectionTitle}>Private Visit Photos</Text>
          {visit.photos.map((p) => (
            <View key={p.id} style={styles.photoBox}>
              {photoUrls[p.id] ? (
                <Image source={{ uri: photoUrls[p.id] }} style={styles.photo} />
              ) : (
                <Pressable onPress={() => void loadPresignedPhoto(p.id)} style={styles.photoBtn}>
                  <Text style={styles.photoBtnText}>Load Encrypted Visit Photo</Text>
                </Pressable>
              )}
              {p.caption && <Text style={styles.meta}>{p.caption}</Text>}
            </View>
          ))}
        </WarmCard>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  card: { gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.primaryDark },
  body: { fontSize: 14, lineHeight: 20, color: COLORS.text },
  bullet: { fontSize: 13, lineHeight: 20, color: COLORS.text },
  meta: { fontSize: 13, color: COLORS.textMuted },
  disclaimer: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.amber,
    backgroundColor: COLORS.amberBg,
    padding: 8,
    borderRadius: 8,
  },
  photoBox: { gap: 6 },
  photo: { width: '100%', height: 180, borderRadius: 10 },
  photoBtn: {
    backgroundColor: COLORS.primaryLight,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  photoBtnText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryDark },
});
