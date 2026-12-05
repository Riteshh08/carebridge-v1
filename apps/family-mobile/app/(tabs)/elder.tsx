import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PrimaryButton, StatusPill, WarmCard } from '../../src/components/UiPrimitives';
import { familyFetch } from '../../src/lib/api';
import { formatIstDateTime } from '../../src/lib/helpers';
import { COLORS } from '../../src/lib/theme';
import { useFamilyUiStore } from '../../src/store/uiStore';

interface FamilyMemberDetail {
  id: string;
  fullName: string;
  age: number;
  gender: string;
  relationshipToCustomer: string;
  mobilityLevel: string;
  localEmergencyContactName: string;
  localEmergencyContactPhone: string;
  primaryPhysicianName?: string | null;
  primaryPhysicianPhone?: string | null;
  medicalConditionsSummary?: string | null;
  allergies?: string[];
  preferredLanguage: string;
  addresses: Array<{ id: string; label: string; addressLine1: string; locality: string; pincode: string }>;
}

interface CarePlanItem {
  id: string;
  title: string;
  status: string;
  goalsSummary?: string | null;
  scheduledMedicationsJson?: Array<{ name: string; dosage: string; schedule: string }>;
  tasks: Array<{ id: string; title: string; category: string; isMandatory: boolean }>;
}

interface GapSnapshot {
  recentVitalsTrend: Array<{
    id: string;
    systolicBp?: number | null;
    diastolicBp?: number | null;
    heartRateBpm?: number | null;
    spo2Percent?: number | null;
    bloodGlucoseMgDl?: string | null;
    recordedAt: string;
  }>;
  openActionFlags: string[];
}

export default function ElderlyPersonHubScreen() {
  const qc = useQueryClient();
  const { selectedFamilyMemberId, setSelectedFamilyMemberId } = useFamilyUiStore();
  const [activeTab, setActiveTab] = useState<'PROFILE' | 'CARE_PLAN' | 'VITALS'>('PROFILE');
  const [showAddForm, setShowAddForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const [newMember, setNewMember] = useState({
    fullName: '',
    age: '72',
    gender: 'FEMALE' as 'FEMALE' | 'MALE' | 'OTHER',
    relationshipToCustomer: 'Mother',
    localEmergencyContactName: '',
    localEmergencyContactPhone: '',
    addressLine1: '',
    locality: 'Kothrud',
    pincode: '411038',
    latitude: '18.5074',
    longitude: '73.8077',
    medicalConditionsSummary: '',
  });

  const membersQuery = useQuery({
    queryKey: ['family-members'],
    queryFn: () => familyFetch<{ items: FamilyMemberDetail[] }>('/family-members', { query: { limit: 10 } }),
  });

  const members = membersQuery.data?.items ?? [];
  const member = members.find((m) => m.id === selectedFamilyMemberId) ?? members[0] ?? null;

  const carePlansQuery = useQuery({
    queryKey: ['care-plans', member?.id],
    enabled: Boolean(member?.id),
    queryFn: () => familyFetch<CarePlanItem[]>('/care-plans', { query: { familyMemberId: member!.id } }),
  });

  const gapQuery = useQuery({
    queryKey: ['gap-snapshot', member?.id],
    enabled: Boolean(member?.id),
    queryFn: () => familyFetch<GapSnapshot>(`/family-members/${member!.id}/gap-snapshot`),
  });

  const createMemberMutation = useMutation({
    mutationFn: async () => {
      const cleanName = newMember.fullName.trim();
      const parsedAge = Number(newMember.age);
      const cleanEmergencyName = newMember.localEmergencyContactName.trim();
      const cleanPhone = newMember.localEmergencyContactPhone.replace(/[\s-]/g, '');
      const cleanAddress = newMember.addressLine1.trim();
      const cleanLocality = newMember.locality.trim();
      const cleanPincode = newMember.pincode.trim();

      if (cleanName.length < 2) {
        throw new Error('Parent full name must be at least 2 characters.');
      }
      if (!Number.isInteger(parsedAge) || parsedAge < 50 || parsedAge > 120) {
        throw new Error('Age must be a whole number between 50 and 120.');
      }
      if (cleanEmergencyName.length < 2) {
        throw new Error('Local neighbor / emergency contact name is required.');
      }
      if (!/^(\+91)?[6-9]\d{9}$/.test(cleanPhone)) {
        throw new Error('Enter a valid 10-digit Indian mobile number (or +91XXXXXXXXXX).');
      }
      if (cleanAddress.length < 5) {
        throw new Error('Pune street address must be at least 5 characters.');
      }
      if (cleanLocality.length < 2) {
        throw new Error('Locality (e.g. Kothrud, Baner) is required.');
      }
      if (!/^[1-9]\d{5}$/.test(cleanPincode)) {
        throw new Error('Enter a valid 6-digit Pune pincode (e.g. 411038).');
      }

      return familyFetch<FamilyMemberDetail>('/family-members', {
        method: 'POST',
        body: {
          fullName: cleanName,
          age: parsedAge,
          gender: newMember.gender,
          relationshipToCustomer: newMember.relationshipToCustomer.trim() || 'Parent',
          mobilityLevel: 'ASSISTED',
          localEmergencyContactName: cleanEmergencyName,
          localEmergencyContactPhone: cleanPhone.startsWith('+91') ? cleanPhone : `+91${cleanPhone}`,
          medicalConditionsSummary: newMember.medicalConditionsSummary.trim() || undefined,
          primaryAddress: {
            label: 'Pune Home',
            addressLine1: cleanAddress,
            locality: cleanLocality,
            city: 'Pune',
            state: 'Maharashtra',
            pincode: cleanPincode,
            latitude: Number(newMember.latitude) || 18.5074,
            longitude: Number(newMember.longitude) || 73.8077,
            isPrimary: true,
          },
        },
      });
    },
    onMutate: () => setFormError(null),
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: ['family-members'] });
      if (created?.id) {
        setSelectedFamilyMemberId(created.id);
      }
      setNewMember({
        fullName: '',
        age: '72',
        gender: 'FEMALE',
        relationshipToCustomer: 'Mother',
        localEmergencyContactName: '',
        localEmergencyContactPhone: '',
        addressLine1: '',
        locality: 'Kothrud',
        pincode: '411038',
        latitude: '18.5074',
        longitude: '73.8077',
        medicalConditionsSummary: '',
      });
      setGpsStatus(null);
      setFormError(null);
      setShowAddForm(false);
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Unable to save elderly profile.');
    },
  });

  const fillCurrentGps = async () => {
    setGpsStatus(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGpsStatus('Location permission denied. Using default Pune coordinates.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setNewMember((p) => ({
        ...p,
        latitude: pos.coords.latitude.toFixed(6),
        longitude: pos.coords.longitude.toFixed(6),
      }));
      setGpsStatus(
        `GPS updated (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
      );
    } catch {
      setGpsStatus('Could not fetch GPS right now. Using Pune coordinates.');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {members.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.memberSwitchRow}>
          {members.map((m) => (
            <Pressable
              key={m.id}
              onPress={() => setSelectedFamilyMemberId(m.id)}
              style={[styles.chip, member?.id === m.id && styles.chipActive]}
            >
              <Text style={[styles.chipText, member?.id === m.id && styles.chipTextActive]}>
                {m.fullName}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {/* 3-Tab Switcher */}
      <View style={styles.tabBar}>
        {(
          [
            { key: 'PROFILE', label: 'Profile & Medical' },
            { key: 'CARE_PLAN', label: 'Care Plan & Meds' },
            { key: 'VITALS', label: 'Vitals History' },
          ] as const
        ).map((t) => (
          <Pressable
            key={t.key}
            onPress={() => setActiveTab(t.key)}
            style={[styles.tabBtn, activeTab === t.key && styles.tabBtnActive]}
          >
            <Text style={[styles.tabLabel, activeTab === t.key && styles.tabLabelActive]}>
              {t.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {!member || showAddForm ? (
        <WarmCard style={styles.card}>
          <Text style={styles.cardTitle}>Add Elderly Parent (Pune V1)</Text>
          <TextInput
            style={styles.input}
            placeholder="Parent Full Name"
            value={newMember.fullName}
            onChangeText={(v) => setNewMember({ ...newMember, fullName: v })}
          />
          <TextInput
            style={styles.input}
            placeholder="Age (50+)"
            keyboardType="number-pad"
            value={newMember.age}
            onChangeText={(v) => setNewMember({ ...newMember, age: v })}
          />
          <View style={styles.memberSwitchRow}>
            {(['FEMALE', 'MALE', 'OTHER'] as const).map((g) => (
              <Pressable
                key={g}
                onPress={() =>
                  setNewMember({
                    ...newMember,
                    gender: g,
                    relationshipToCustomer: g === 'MALE' ? 'Father' : g === 'FEMALE' ? 'Mother' : 'Parent',
                  })
                }
                style={[styles.chip, newMember.gender === g && styles.chipActive]}
              >
                <Text style={[styles.chipText, newMember.gender === g && styles.chipTextActive]}>
                  {g}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            style={styles.input}
            placeholder="Relationship (e.g. Mother, Father)"
            value={newMember.relationshipToCustomer}
            onChangeText={(v) => setNewMember({ ...newMember, relationshipToCustomer: v })}
          />
          <TextInput
            style={styles.input}
            placeholder="Local Neighbor / Relative Name"
            value={newMember.localEmergencyContactName}
            onChangeText={(v) => setNewMember({ ...newMember, localEmergencyContactName: v })}
          />
          <TextInput
            style={styles.input}
            placeholder="Local Emergency Phone (10 digits or +91...)"
            keyboardType="phone-pad"
            value={newMember.localEmergencyContactPhone}
            onChangeText={(v) => setNewMember({ ...newMember, localEmergencyContactPhone: v })}
          />
          <TextInput
            style={styles.input}
            placeholder="Pune Street Address (min 5 chars)"
            value={newMember.addressLine1}
            onChangeText={(v) => setNewMember({ ...newMember, addressLine1: v })}
          />
          <TextInput
            style={styles.input}
            placeholder="Locality (e.g. Kothrud, Baner)"
            value={newMember.locality}
            onChangeText={(v) => setNewMember({ ...newMember, locality: v })}
          />
          <TextInput
            style={styles.input}
            placeholder="Pune Pincode (e.g. 411038)"
            keyboardType="number-pad"
            value={newMember.pincode}
            onChangeText={(v) => setNewMember({ ...newMember, pincode: v })}
          />
          <TextInput
            style={styles.input}
            placeholder="Medical Conditions (optional)"
            value={newMember.medicalConditionsSummary}
            onChangeText={(v) => setNewMember({ ...newMember, medicalConditionsSummary: v })}
          />
          <PrimaryButton label="Use Current GPS Coordinates" variant="outline" onPress={fillCurrentGps} />
          {gpsStatus && <Text style={styles.meta}>{gpsStatus}</Text>}
          {formError && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{formError}</Text>
            </View>
          )}
          <PrimaryButton
            label="Save Elderly Profile"
            loading={createMemberMutation.isPending}
            onPress={() => createMemberMutation.mutate()}
          />
          {member && (
            <PrimaryButton
              label="Cancel"
              variant="outline"
              onPress={() => {
                setFormError(null);
                setShowAddForm(false);
              }}
            />
          )}
        </WarmCard>
      ) : activeTab === 'PROFILE' ? (
        <View style={styles.gap12}>
          <WarmCard style={styles.card}>
            <Text style={styles.cardTitle}>
              {member.fullName} ({member.age} yrs · {member.relationshipToCustomer})
            </Text>
            <Text style={styles.meta}>
              Mobility: {member.mobilityLevel} · Language: {member.preferredLanguage}
            </Text>
            <Text style={styles.subHead}>Medical Conditions</Text>
            <Text style={styles.body}>{member.medicalConditionsSummary ?? 'None noted'}</Text>
            <Text style={styles.subHead}>Allergies</Text>
            <Text style={styles.body}>
              {member.allergies && member.allergies.length > 0 ? member.allergies.join(', ') : 'None recorded'}
            </Text>
          </WarmCard>

          <WarmCard style={styles.card}>
            <Text style={styles.cardTitle}>Safety & Physician Contacts</Text>
            <Text style={styles.body}>
              Local Emergency Contact: {member.localEmergencyContactName} ({member.localEmergencyContactPhone})
            </Text>
            <Text style={styles.body}>
              Primary Physician: {member.primaryPhysicianName ?? 'Not set'}{' '}
              {member.primaryPhysicianPhone ? `(${member.primaryPhysicianPhone})` : ''}
            </Text>
            {member.addresses[0] && (
              <Text style={styles.meta}>
                Home: {member.addresses[0].addressLine1}, {member.addresses[0].locality}, Pune -{' '}
                {member.addresses[0].pincode}
              </Text>
            )}
          </WarmCard>

          <PrimaryButton label="+ Add Another Parent" variant="outline" onPress={() => setShowAddForm(true)} />
        </View>
      ) : activeTab === 'CARE_PLAN' ? (
        <View style={styles.gap12}>
          {(carePlansQuery.data ?? []).length === 0 ? (
            <WarmCard style={styles.card}>
              <Text style={styles.meta}>No active care plan configured yet.</Text>
            </WarmCard>
          ) : (
            (carePlansQuery.data ?? []).map((plan) => (
              <WarmCard key={plan.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{plan.title}</Text>
                  <StatusPill status={plan.status} />
                </View>
                {plan.goalsSummary && <Text style={styles.body}>{plan.goalsSummary}</Text>}

                <Text style={styles.subHead}>Visit Tasks Checklist</Text>
                {plan.tasks.map((t) => (
                  <Text key={t.id} style={styles.bullet}>
                    • {t.title} ({t.category})
                  </Text>
                ))}

                <Text style={styles.subHead}>Scheduled Medication Reference (Read-Only)</Text>
                {(plan.scheduledMedicationsJson ?? []).map((m, idx) => (
                  <Text key={idx} style={styles.bullet}>
                    • {m.name} — {m.dosage} ({m.schedule})
                  </Text>
                ))}
              </WarmCard>
            ))
          )}
        </View>
      ) : (
        <View style={styles.gap12}>
          {(gapQuery.data?.openActionFlags ?? []).length > 0 && (
            <WarmCard style={{ ...styles.card, backgroundColor: COLORS.amberBg }}>
              <Text style={styles.cardTitle}>Follow-Up Reminders</Text>
              {gapQuery.data!.openActionFlags.map((flag, i) => (
                <Text key={i} style={styles.body}>
                  • {flag}
                </Text>
              ))}
            </WarmCard>
          )}

          {(gapQuery.data?.recentVitalsTrend ?? []).length === 0 ? (
            <WarmCard style={styles.card}>
              <Text style={styles.meta}>Vitals trend readings will appear after the first visit.</Text>
            </WarmCard>
          ) : (
            (gapQuery.data?.recentVitalsTrend ?? []).map((v) => (
              <WarmCard key={v.id} style={styles.card}>
                <Text style={styles.subHead}>{formatIstDateTime(v.recordedAt)}</Text>
                <Text style={styles.body}>
                  BP: {v.systolicBp ?? '—'}/{v.diastolicBp ?? '—'} mmHg · HR: {v.heartRateBpm ?? '—'} bpm
                </Text>
                <Text style={styles.body}>
                  SpO2: {v.spo2Percent ?? '—'}% · Glucose: {v.bloodGlucoseMgDl ?? '—'} mg/dL
                </Text>
              </WarmCard>
            ))
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14, paddingBottom: 32 },
  memberSwitchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: COLORS.white },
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
  tabLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  tabLabelActive: { color: COLORS.white },
  card: { gap: 8 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  subHead: { fontSize: 13, fontWeight: '700', color: COLORS.primaryDark, marginTop: 6 },
  body: { fontSize: 14, lineHeight: 20, color: COLORS.text },
  meta: { fontSize: 13, color: COLORS.textMuted },
  bullet: { fontSize: 13, lineHeight: 20, color: COLORS.text },
  gap12: { gap: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 12,
    backgroundColor: COLORS.white,
    fontSize: 14,
  },
  errorBanner: {
    backgroundColor: COLORS.dangerBg,
    borderRadius: 10,
    padding: 10,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
  },
});
