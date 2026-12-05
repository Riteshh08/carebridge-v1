import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ActionButton, FieldCard, StatusPill } from '../../src/components/UiPrimitives';
import { associateFetch } from '../../src/lib/api';
import { formatIstDate } from '../../src/lib/helpers';
import { COLORS } from '../../src/lib/theme';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function AssociateScheduleAndHistoryScreen() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'AVAILABILITY' | 'HISTORY'>('AVAILABILITY');
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('19:00');
  const [blockedDate, setBlockedDate] = useState('');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const visitsQuery = useQuery({
    queryKey: ['associate-past-visits'],
    queryFn: () =>
      associateFetch<{ items: Array<any> }>('/visits', {
        query: { status: 'COMPLETED', limit: 30 },
      }),
  });

  const saveAvailabilityMutation = useMutation({
    mutationFn: () => {
      const slots: Array<Record<string, unknown>> = selectedDays.map((d) => ({
        dayOfWeek: d,
        startTime,
        endTime,
        isAvailable: true,
      }));
      if (/^\d{4}-\d{2}-\d{2}$/.test(blockedDate.trim())) {
        slots.push({
          overrideDate: blockedDate.trim(),
          startTime: '00:00',
          endTime: '23:59',
          isAvailable: false,
          note: 'Blocked date',
        });
      }
      return associateFetch('/associates/me/availability', {
        method: 'PUT',
        body: { slots },
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['associate-me'] });
      setSavedMsg('Weekly schedule & date overrides updated.');
    },
  });

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.tabBar}>
        {(['AVAILABILITY', 'HISTORY'] as const).map((t) => (
          <Pressable
            key={t}
            onPress={() => setTab(t)}
            style={[styles.tabBtn, tab === t && styles.tabBtnActive]}
          >
            <Text style={[styles.tabLabel, tab === t && styles.tabLabelActive]}>
              {t === 'AVAILABILITY' ? 'Weekly Availability' : 'Past Visits History'}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'AVAILABILITY' ? (
        <FieldCard style={styles.card}>
          <Text style={styles.title}>Working Days & Shift Hours</Text>
          <View style={styles.daysRow}>
            {DAYS.map((name, idx) => {
              const active = selectedDays.includes(idx);
              return (
                <Pressable
                  key={name}
                  onPress={() =>
                    setSelectedDays((prev) =>
                      prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx]
                    )
                  }
                  style={[styles.dayChip, active && styles.dayChipActive]}
                >
                  <Text style={[styles.dayText, active && styles.dayTextActive]}>{name}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.label}>Shift Start (HH:MM)</Text>
          <TextInput style={styles.input} value={startTime} onChangeText={setStartTime} />
          <Text style={styles.label}>Shift End (HH:MM)</Text>
          <TextInput style={styles.input} value={endTime} onChangeText={setEndTime} />
          <Text style={styles.label}>Optional Blocked Date (YYYY-MM-DD)</Text>
          <TextInput
            style={styles.input}
            value={blockedDate}
            onChangeText={setBlockedDate}
            placeholder="2026-12-25"
          />
          <ActionButton
            label="Save Schedule"
            loading={saveAvailabilityMutation.isPending}
            onPress={() => saveAvailabilityMutation.mutate()}
          />
          {savedMsg && <Text style={styles.okText}>{savedMsg}</Text>}
        </FieldCard>
      ) : (
        <View style={styles.gap10}>
          {(visitsQuery.data?.items ?? []).length === 0 ? (
            <FieldCard><Text style={styles.meta}>No completed visits yet.</Text></FieldCard>
          ) : (
            (visitsQuery.data?.items ?? []).map((v) => (
              <FieldCard key={v.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.title}>{v.familyMember.fullName}</Text>
                  <StatusPill status={v.status} />
                </View>
                <Text style={styles.meta}>
                  {formatIstDate(v.scheduledDate)} · {v.booking.address.locality}
                </Text>
              </FieldCard>
            ))
          )}
        </View>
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
  card: { gap: 10 },
  title: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  meta: { fontSize: 13, color: COLORS.textMuted },
  daysRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dayChip: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: COLORS.white,
  },
  dayChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  dayText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  dayTextActive: { color: COLORS.white },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 11,
    backgroundColor: COLORS.white,
  },
  okText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryDark },
  gap10: { gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
