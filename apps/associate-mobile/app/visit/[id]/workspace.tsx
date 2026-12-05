import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AlertTriangle, Camera, CheckCircle2, MapPin } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  ActionButton,
  FieldCard,
  OfflineSyncBanner,
  StatusPill,
} from '../../../src/components/UiPrimitives';
import { associateFetch } from '../../../src/lib/api';
import { haversineDistanceMeters } from '../../../src/lib/helpers';
import { executeOrQueueVisitMutation, flushOfflineMutations } from '../../../src/lib/offlineQueue';
import { COLORS } from '../../../src/lib/theme';

interface VisitDetail {
  id: string;
  status: string;
  version: number;
  familyMemberId: string;
  familyMember: { fullName: string };
  booking: {
    address: { latitude: string; longitude: string; locality: string };
  };
  tasks: Array<{ id: string; title: string; isCompleted: boolean; notes?: string | null }>;
}

const STEPS = ['1. Check-In', '2. Tasks', '3. Vitals & Meds', '4. Notes & Photo', '5. Check-Out'];

export default function ActiveVisitWorkspaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();

  const [step, setStep] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // GPS state
  const [lastDistanceM, setLastDistanceM] = useState<number | null>(null);

  // Vitals & Meds state
  const [systolic, setSystolic] = useState('124');
  const [diastolic, setDiastolic] = useState('80');
  const [pulse, setPulse] = useState('72');
  const [spo2, setSpo2] = useState('98');
  const [glucose, setGlucose] = useState('');
  const [medName, setMedName] = useState('Metformin SR');
  const [medDosage, setMedDosage] = useState('500 mg');
  const [medStatus, setMedStatus] = useState<'TAKEN' | 'MISSED' | 'REFUSED' | 'REFILL_NEEDED'>('TAKEN');
  const [medNote, setMedNote] = useState('');

  // Notes & Camera state
  const [noteText, setNoteText] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraPerm, requestCameraPerm] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);

  // Check-Out handover note
  const [handoverNote, setHandoverNote] = useState('');

  const visitQuery = useQuery({
    queryKey: ['associate-visit-workspace', id],
    enabled: Boolean(id),
    queryFn: () => associateFetch<VisitDetail>(`/visits/${id}`),
  });

  const visit = visitQuery.data;

  const getCurrentGps = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      throw new Error('Location permission is required for 200m geofenced check-in/out.');
    }
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    if (visit) {
      const dist = haversineDistanceMeters(
        pos.coords.latitude,
        pos.coords.longitude,
        Number(visit.booking.address.latitude),
        Number(visit.booking.address.longitude)
      );
      setLastDistanceM(dist);
    }
    return pos.coords;
  };

  const handleCheckIn = async () => {
    if (!visit) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const coords = await getCurrentGps();
      await associateFetch(`/visits/${visit.id}/check-in`, {
        method: 'POST',
        body: {
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracyMeters: coords.accuracy ?? undefined,
          expectedVersion: visit.version,
        },
      });
      await qc.invalidateQueries({ queryKey: ['associate-visit-workspace', id] });
      setStatusMsg('Geofenced Check-In verified (<= 200m).');
      setStep(1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Check-in failed');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleTask = async (taskId: string, nextDone: boolean) => {
    if (!visit) return;
    setErrorMsg(null);
    try {
      const res = await executeOrQueueVisitMutation({
        label: `Task ${nextDone ? 'completed' : 'unchecked'}`,
        path: `/visits/${visit.id}/tasks/${taskId}`,
        method: 'PATCH',
        body: { isCompleted: nextDone },
      });
      setStatusMsg(res.queued ? 'Saved offline — will sync automatically.' : 'Task updated.');
      if (!res.queued) {
        void qc.invalidateQueries({ queryKey: ['associate-visit-workspace', id] });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update task');
    }
  };

  const handleSaveVitalsAndMed = async () => {
    if (!visit) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const vitalsRes = await executeOrQueueVisitMutation({
        label: 'Vitals reading',
        path: `/visits/${visit.id}/vitals`,
        method: 'POST',
        body: {
          systolicBp: systolic ? Number(systolic) : undefined,
          diastolicBp: diastolic ? Number(diastolic) : undefined,
          heartRateBpm: pulse ? Number(pulse) : undefined,
          spo2Percent: spo2 ? Number(spo2) : undefined,
          bloodGlucoseMgDl: glucose ? Number(glucose) : undefined,
        },
      });

      let medQueued = false;
      if (medName.trim()) {
        const medRes = await executeOrQueueVisitMutation({
          label: `Medication doc: ${medName}`,
          path: `/visits/${visit.id}/medications`,
          method: 'POST',
          body: {
            medicationName: medName.trim(),
            dosageLabel: medDosage.trim() || 'As scheduled',
            status: medStatus,
            documentationNote: medNote || undefined,
          },
        });
        medQueued = medRes.queued;
      }

      setStatusMsg(
        vitalsRes.queued || medQueued
          ? 'Vitals & medication documentation queued offline.'
          : 'Vitals & medication intake documented.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to log vitals/medication');
    } finally {
      setBusy(false);
    }
  };

  const handleAddNote = async () => {
    if (!visit || noteText.trim().length < 3) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await executeOrQueueVisitMutation({
        label: 'Visit observation note',
        path: `/visits/${visit.id}/notes`,
        method: 'POST',
        body: { category: 'OBSERVATION', content: noteText.trim() },
      });
      setNoteText('');
      setStatusMsg(res.queued ? 'Note saved offline.' : 'Visit note saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save note');
    } finally {
      setBusy(false);
    }
  };

  const handleCaptureAndUploadPhoto = async () => {
    if (!visit || !cameraRef.current) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const shot = await cameraRef.current.takePictureAsync({ quality: 0.7 });
      if (!shot?.uri) throw new Error('Photo capture cancelled');

      const blobRes = await fetch(shot.uri);
      const blob = await blobRes.blob();

      const presign = await associateFetch<{
        storageKey: string;
        url: string;
        requiredHeaders?: Record<string, string>;
      }>('/storage/presign-upload', {
        method: 'POST',
        body: {
          entityType: 'VISIT_PHOTO',
          entityId: visit.id,
          contentType: 'image/jpeg',
          fileSizeBytes: blob.size || 150_000,
        },
      });

      await fetch(presign.url, {
        method: 'PUT',
        headers: presign.requiredHeaders ?? { 'Content-Type': 'image/jpeg' },
        body: blob,
      });

      await associateFetch(`/visits/${visit.id}/photos`, {
        method: 'POST',
        body: { storageKey: presign.storageKey, caption: 'Visit check-in photo' },
      });

      setCameraOpen(false);
      setStatusMsg('Visit photo uploaded to private encrypted S3 storage.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Photo upload failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOut = async () => {
    if (!visit) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await flushOfflineMutations();
      const coords = await getCurrentGps();
      await associateFetch(`/visits/${visit.id}/check-out`, {
        method: 'POST',
        body: {
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracyMeters: coords.accuracy ?? undefined,
          expectedVersion: visit.version,
          handoverNoteForNext: handoverNote.trim(),
        },
      });
      await associateFetch(`/visits/${visit.id}/ai-summary/generate`, { method: 'POST' }).catch(() => {});
      await qc.invalidateQueries({ queryKey: ['associate-bookings'] });
      setStatusMsg('Visit completed & handover note saved for next 15-day Gap Snapshot!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Check-out failed');
    } finally {
      setBusy(false);
    }
  };

  if (!visit) {
    return (
      <View style={styles.center}>
        <Text style={styles.meta}>Loading visit workspace...</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <OfflineSyncBanner />

      <FieldCard style={styles.topCard}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.title}>{visit.familyMember.fullName}</Text>
            <Text style={styles.meta}>
              {visit.booking.address.locality} · Version {visit.version}
            </Text>
          </View>
          <View style={styles.rowGap}>
            <StatusPill status={visit.status} />
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/sos',
                  params: { visitId: visit.id, familyMemberId: visit.familyMemberId },
                })
              }
              style={styles.sosChip}
            >
              <AlertTriangle size={14} color={COLORS.white} />
              <Text style={styles.sosText}>SOS</Text>
            </Pressable>
          </View>
        </View>
      </FieldCard>

      {/* Stepper Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stepperRow}>
        {STEPS.map((label, idx) => (
          <Pressable
            key={label}
            onPress={() => setStep(idx)}
            style={[styles.stepPill, step === idx && styles.stepPillActive]}
          >
            <Text style={[styles.stepText, step === idx && styles.stepTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}
      {statusMsg && (
        <View style={styles.okBox}>
          <Text style={styles.okText}>{statusMsg}</Text>
        </View>
      )}

      {/* STEP 1: Geofenced Check-In */}
      {step === 0 && (
        <FieldCard style={styles.card}>
          <View style={styles.rowGap}>
            <MapPin size={18} color={COLORS.primary} />
            <Text style={styles.sectionTitle}>Step 1: 200m Geofenced Check-In</Text>
          </View>
          <Text style={styles.body}>
            CareBridge verifies you are within 200 meters of {visit.familyMember.fullName}&apos;s
            Pune home before starting the visit.
          </Text>
          {lastDistanceM !== null && (
            <Text style={styles.meta}>Last measured distance: {lastDistanceM} m</Text>
          )}
          <ActionButton
            label={visit.status === 'IN_PROGRESS' ? 'Already Checked In' : 'Verify GPS & Check In'}
            disabled={visit.status === 'IN_PROGRESS' || visit.status === 'COMPLETED'}
            loading={busy}
            onPress={() => void handleCheckIn()}
          />
        </FieldCard>
      )}

      {/* STEP 2: Care Task Checklist */}
      {step === 1 && (
        <FieldCard style={styles.card}>
          <Text style={styles.sectionTitle}>Step 2: Care Plan Task Checklist</Text>
          {visit.tasks.length === 0 ? (
            <Text style={styles.meta}>No custom tasks configured; proceed to Vitals & Meds.</Text>
          ) : (
            visit.tasks.map((t) => (
              <Pressable
                key={t.id}
                onPress={() => void handleToggleTask(t.id, !t.isCompleted)}
                style={styles.taskRow}
              >
                <CheckCircle2
                  size={20}
                  color={t.isCompleted ? COLORS.primary : COLORS.textLight}
                />
                <Text style={[styles.body, t.isCompleted && styles.taskDone]}>{t.title}</Text>
              </Pressable>
            ))
          )}
          <ActionButton label="Next: Vitals & Meds" onPress={() => setStep(2)} />
        </FieldCard>
      )}

      {/* STEP 3: Vitals & Medication Documentation */}
      {step === 2 && (
        <FieldCard style={styles.card}>
          <Text style={styles.sectionTitle}>Step 3: Vitals & Medication Log</Text>
          <View style={styles.rowGap}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Systolic BP</Text>
              <TextInput style={styles.input} keyboardType="number-pad" value={systolic} onChangeText={setSystolic} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Diastolic BP</Text>
              <TextInput style={styles.input} keyboardType="number-pad" value={diastolic} onChangeText={setDiastolic} />
            </View>
          </View>
          <View style={styles.rowGap}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Pulse (bpm)</Text>
              <TextInput style={styles.input} keyboardType="number-pad" value={pulse} onChangeText={setPulse} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>SpO2 (%)</Text>
              <TextInput style={styles.input} keyboardType="number-pad" value={spo2} onChangeText={setSpo2} />
            </View>
          </View>
          <Text style={styles.label}>Blood Glucose (mg/dL, optional)</Text>
          <TextInput style={styles.input} keyboardType="decimal-pad" value={glucose} onChangeText={setGlucose} placeholder="e.g. 132" />

          <Text style={styles.subHead}>Scheduled Medication Intake (Documentation Only)</Text>
          <TextInput style={styles.input} value={medName} onChangeText={setMedName} placeholder="Medication name" />
          <TextInput style={styles.input} value={medDosage} onChangeText={setMedDosage} placeholder="Dosage (e.g. 500 mg)" />
          <View style={styles.medStatusRow}>
            {(['TAKEN', 'MISSED', 'REFUSED', 'REFILL_NEEDED'] as const).map((st) => (
              <Pressable
                key={st}
                onPress={() => setMedStatus(st)}
                style={[styles.medChip, medStatus === st && styles.medChipActive]}
              >
                <Text style={[styles.medChipText, medStatus === st && styles.medChipTextActive]}>
                  {st.replaceAll('_', ' ')}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput style={styles.input} value={medNote} onChangeText={setMedNote} placeholder="Blister count / observation note" />

          <ActionButton label="Save Vitals & Medication Log" loading={busy} onPress={() => void handleSaveVitalsAndMed()} />
        </FieldCard>
      )}

      {/* STEP 4: Visit Notes & Private Photo Capture */}
      {step === 3 && (
        <FieldCard style={styles.card}>
          <Text style={styles.sectionTitle}>Step 4: Observation Notes & Private Photo</Text>
          <TextInput
            style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
            multiline
            value={noteText}
            onChangeText={setNoteText}
            placeholder="Record appetite, hydration, mobility, or neighbor check-in notes..."
          />
          <ActionButton label="Save Observation Note" loading={busy} onPress={() => void handleAddNote()} />

          {cameraOpen ? (
            <View style={styles.cameraBox}>
              <CameraView ref={cameraRef} style={styles.camera} facing="back" />
              <View style={styles.rowGap}>
                <View style={{ flex: 1 }}>
                  <ActionButton label="Capture & Upload" loading={busy} onPress={() => void handleCaptureAndUploadPhoto()} />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton label="Cancel" variant="outline" onPress={() => setCameraOpen(false)} />
                </View>
              </View>
            </View>
          ) : (
            <Pressable
              onPress={async () => {
                if (!cameraPerm?.granted) {
                  await requestCameraPerm();
                }
                setCameraOpen(true);
              }}
              style={styles.cameraTrigger}
            >
              <Camera size={18} color={COLORS.primaryDark} />
              <Text style={styles.cameraTriggerText}>Open Camera for Encrypted Visit Photo</Text>
            </Pressable>
          )}
        </FieldCard>
      )}

      {/* STEP 5: Handover Note & Geofenced Check-Out */}
      {step === 4 && (
        <FieldCard style={styles.card}>
          <Text style={styles.sectionTitle}>Step 5: Next-Visit Handover & Check-Out</Text>
          <Text style={styles.meta}>
            This handover note appears in the 15-Day Gap Snapshot before the next visit.
          </Text>
          <TextInput
            style={[styles.input, { minHeight: 100, textAlignVertical: 'top' }]}
            multiline
            value={handoverNote}
            onChangeText={setHandoverNote}
            placeholder="Write handover note for next visit (min 10 chars)..."
          />
          <ActionButton
            label="Sync Offline Queue & Geofenced Check-Out"
            loading={busy}
            disabled={handoverNote.trim().length < 10}
            onPress={() => void handleCheckOut()}
          />
        </FieldCard>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { padding: 16, gap: 12, paddingBottom: 36 },
  topCard: { gap: 4 },
  card: { gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.primaryDark },
  subHead: { fontSize: 13, fontWeight: '800', color: COLORS.text, marginTop: 6 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, marginBottom: 4 },
  body: { fontSize: 14, color: COLORS.text, flex: 1 },
  meta: { fontSize: 13, color: COLORS.textMuted },
  sosChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.danger,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  sosText: { color: COLORS.white, fontSize: 11, fontWeight: '800' },
  stepperRow: { gap: 8 },
  stepPill: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  stepPillActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  stepText: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  stepTextActive: { color: COLORS.white },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 11,
    backgroundColor: COLORS.white,
    fontSize: 14,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  taskDone: { textDecorationLine: 'line-through', color: COLORS.textLight },
  medStatusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  medChip: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: COLORS.white,
  },
  medChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  medChipText: { fontSize: 11, fontWeight: '700', color: COLORS.text },
  medChipTextActive: { color: COLORS.white },
  cameraTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primaryLight,
    padding: 14,
    borderRadius: 12,
  },
  cameraTriggerText: { fontSize: 13, fontWeight: '800', color: COLORS.primaryDark },
  cameraBox: { gap: 10 },
  camera: { width: '100%', height: 240, borderRadius: 12, overflow: 'hidden' },
  errorBox: { backgroundColor: COLORS.dangerBg, padding: 12, borderRadius: 10 },
  errorText: { fontSize: 13, fontWeight: '700', color: COLORS.danger },
  okBox: { backgroundColor: COLORS.primaryLight, padding: 12, borderRadius: 10 },
  okText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryDark },
});
