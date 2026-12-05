import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ActionButton, FieldCard, StatusPill } from '../../src/components/UiPrimitives';
import { associateFetch } from '../../src/lib/api';
import { useAssociateAuth } from '../../src/lib/auth';
import { COLORS } from '../../src/lib/theme';

export default function AssociateProfileAndKycScreen() {
  const qc = useQueryClient();
  const { user, logout } = useAssociateAuth();

  const [areas, setAreas] = useState('Kothrud, Karve Nagar, Deccan');
  const [languages, setLanguages] = useState('Marathi, Hindi, English');
  const [specializations, setSpecializations] = useState('Vitals Monitoring, Medication Audits');
  const [experience, setExperience] = useState('4');
  const [msg, setMsg] = useState<string | null>(null);

  const profileQuery = useQuery({
    queryKey: ['associate-me'],
    queryFn: () => associateFetch<any>('/associates/me'),
  });

  useEffect(() => {
    const p = profileQuery.data;
    if (!p) return;
    if (Array.isArray(p.preferredAreas) && p.preferredAreas.length > 0) {
      setAreas(p.preferredAreas.join(', '));
    }
    if (Array.isArray(p.languagesSpoken) && p.languagesSpoken.length > 0) {
      setLanguages(p.languagesSpoken.join(', '));
    }
    if (Array.isArray(p.specializations) && p.specializations.length > 0) {
      setSpecializations(p.specializations.join(', '));
    }
    setExperience(String(p.yearsExperience ?? 0));
  }, [profileQuery.data]);

  const updateProfileMutation = useMutation({
    mutationFn: () =>
      associateFetch('/associates/me', {
        method: 'PUT',
        body: {
          preferredAreas: areas.split(',').map((s) => s.trim()).filter(Boolean),
          languagesSpoken: languages.split(',').map((s) => s.trim()).filter(Boolean),
          specializations: specializations.split(',').map((s) => s.trim()).filter(Boolean),
          yearsExperience: Number(experience) || 0,
        },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['associate-me'] });
      setMsg('Associate profile saved.');
    },
  });

  const uploadKycDoc = async (docType: 'AADHAAR' | 'POLICE_CLEARANCE' | 'NURSING_CERT' | 'SELFIE') => {
    const profile = profileQuery.data;
    if (!profile) return;
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (picked.canceled || !picked.assets[0]) return;

    const asset = picked.assets[0];
    const blob = await (await fetch(asset.uri)).blob();

    const presign = await associateFetch<{
      storageKey: string;
      url: string;
      requiredHeaders?: Record<string, string>;
    }>('/storage/presign-upload', {
      method: 'POST',
      body: {
        entityType: 'ASSOCIATE_DOCUMENT',
        entityId: profile.id,
        contentType: 'image/jpeg',
        fileSizeBytes: blob.size || 120_000,
      },
    });

    await fetch(presign.url, {
      method: 'PUT',
      headers: presign.requiredHeaders ?? { 'Content-Type': 'image/jpeg' },
      body: blob,
    });

    await associateFetch('/associates/me/documents', {
      method: 'POST',
      body: {
        docType,
        storageKey: presign.storageKey,
        mimeType: 'image/jpeg',
        fileSizeBytes: blob.size || 120_000,
      },
    });

    void qc.invalidateQueries({ queryKey: ['associate-me'] });
    setMsg(`${docType} uploaded to private S3 bucket for Ops review.`);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <FieldCard style={styles.card}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.title}>{user?.fullName}</Text>
            <Text style={styles.meta}>{user?.email} · {user?.phone}</Text>
          </View>
          {profileQuery.data && <StatusPill status={profileQuery.data.verificationStatus} />}
        </View>
      </FieldCard>

      {msg && (
        <View style={styles.okBox}>
          <Text style={styles.okText}>{msg}</Text>
        </View>
      )}

      <FieldCard style={styles.card}>
        <Text style={styles.sectionTitle}>Profile & Pune Areas</Text>
        <Text style={styles.label}>Preferred Pune Areas (comma-separated)</Text>
        <TextInput style={styles.input} value={areas} onChangeText={setAreas} />
        <Text style={styles.label}>Languages Spoken</Text>
        <TextInput style={styles.input} value={languages} onChangeText={setLanguages} />
        <Text style={styles.label}>Specializations</Text>
        <TextInput style={styles.input} value={specializations} onChangeText={setSpecializations} />
        <Text style={styles.label}>Years of Experience</Text>
        <TextInput style={styles.input} keyboardType="number-pad" value={experience} onChangeText={setExperience} />
        <ActionButton
          label="Save Profile"
          loading={updateProfileMutation.isPending}
          onPress={() => updateProfileMutation.mutate()}
        />
      </FieldCard>

      <FieldCard style={styles.card}>
        <Text style={styles.sectionTitle}>KYC & Police Verification Documents</Text>
        <Text style={styles.meta}>
          Uploaded directly to private S3 storage via short-lived presigned URLs.
        </Text>
        <ActionButton label="Upload Aadhaar Card" variant="outline" onPress={() => void uploadKycDoc('AADHAAR')} />
        <ActionButton label="Upload Police Clearance Certificate" variant="outline" onPress={() => void uploadKycDoc('POLICE_CLEARANCE')} />
        <ActionButton label="Upload Training / Nursing Certificate" variant="outline" onPress={() => void uploadKycDoc('NURSING_CERT')} />
        <ActionButton label="Upload Verification Selfie" variant="outline" onPress={() => void uploadKycDoc('SELFIE')} />

        {(profileQuery.data?.documents ?? []).map((doc: any) => (
          <View key={doc.id} style={styles.rowBetween}>
            <Text style={styles.meta}>{doc.docType}</Text>
            <StatusPill status={doc.status} />
          </View>
        ))}
      </FieldCard>

      <ActionButton label="Sign Out" variant="outline" onPress={() => void logout()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  card: { gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.primaryDark },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  meta: { fontSize: 13, color: COLORS.textMuted },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 11,
    backgroundColor: COLORS.white,
  },
  okBox: { backgroundColor: COLORS.primaryLight, padding: 12, borderRadius: 10 },
  okText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryDark },
});
