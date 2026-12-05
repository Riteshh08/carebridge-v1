import { useMutation, useQuery } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import * as Location from 'expo-location';
import { PhoneCall, ShieldAlert } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PrimaryButton, WarmCard } from '../src/components/UiPrimitives';
import { familyFetch } from '../src/lib/api';
import { COLORS } from '../src/lib/theme';

interface FamilyMemberContact {
  id: string;
  fullName: string;
  localEmergencyContactName: string;
  localEmergencyContactPhone: string;
}

export default function EmergencySosScreen() {
  const [reason, setReason] = useState('Urgent elder wellness check requested by family');
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const membersQuery = useQuery({
    queryKey: ['family-members'],
    queryFn: () => familyFetch<{ items: FamilyMemberContact[] }>('/family-members', { query: { limit: 5 } }),
  });

  const member = membersQuery.data?.items[0] ?? null;

  const sosMutation = useMutation({
    mutationFn: async () => {
      if (!member) throw new Error('No elderly family member profile found.');
      let latitude: number | undefined;
      let longitude: number | undefined;
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status === 'granted') {
          const pos = await Location.getCurrentPositionAsync({});
          latitude = pos.coords.latitude;
          longitude = pos.coords.longitude;
        }
      } catch {
        // Proceed even if GPS unavailable
      }

      return familyFetch<{
        emergencyFallbackGuidance: { message: string; dialNumber: string };
      }>('/sos', {
        method: 'POST',
        body: {
          familyMemberId: member.id,
          severity: 'CRITICAL',
          reason,
          latitude,
          longitude,
        },
      });
    },
    onSuccess: (res) => {
      setConfirmation(
        `SOS Escalated! Local emergency contact & CareBridge Pune Ops notified. ${res.emergencyFallbackGuidance.message}`
      );
    },
  });

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <WarmCard style={styles.alertCard}>
        <View style={styles.iconRow}>
          <ShieldAlert size={28} color={COLORS.danger} />
          <Text style={styles.title}>Emergency SOS Escalation</Text>
        </View>
        <Text style={styles.body}>
          Triggering SOS immediately dispatches high-priority Push, SMS, and Voice alerts to your
          local neighbor emergency contact, CareBridge Pune Ops, and family members.
        </Text>

        {member && (
          <Text style={styles.meta}>
            Parent: {member.fullName} · Neighbor: {member.localEmergencyContactName} (
            {member.localEmergencyContactPhone})
          </Text>
        )}

        <TextInput
          style={styles.input}
          value={reason}
          onChangeText={setReason}
          placeholder="Describe the emergency..."
          multiline
        />

        <PrimaryButton
          label="TRIGGER 1-TAP EMERGENCY SOS"
          variant="danger"
          loading={sosMutation.isPending}
          onPress={() => sosMutation.mutate()}
        />

        {confirmation && (
          <View style={styles.confirmBox}>
            <Text style={styles.confirmText}>{confirmation}</Text>
          </View>
        )}
      </WarmCard>

      <WarmCard style={styles.fallbackCard}>
        <View style={styles.iconRow}>
          <PhoneCall size={22} color={COLORS.text} />
          <Text style={styles.fallbackTitle}>Offline / Direct Call Fallback</Text>
        </View>
        <Text style={styles.meta}>
          If mobile data is unavailable or in a life-threatening emergency, call emergency services
          (112) and the local neighbor directly.
        </Text>
        <PrimaryButton
          label="Call National Emergency (112)"
          variant="outline"
          onPress={() => void Linking.openURL('tel:112')}
        />
        {member?.localEmergencyContactPhone && (
          <PrimaryButton
            label={`Call ${member.localEmergencyContactName}`}
            variant="outline"
            onPress={() => void Linking.openURL(`tel:${member.localEmergencyContactPhone}`)}
          />
        )}
      </WarmCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  alertCard: { gap: 12, borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
  fallbackCard: { gap: 10 },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 19, fontWeight: '800', color: COLORS.danger },
  fallbackTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  body: { fontSize: 14, lineHeight: 20, color: '#7F1D1D' },
  meta: { fontSize: 13, color: COLORS.textMuted },
  input: {
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 10,
    padding: 12,
    backgroundColor: COLORS.white,
    minHeight: 70,
    textAlignVertical: 'top',
  },
  confirmBox: { backgroundColor: COLORS.white, borderRadius: 10, padding: 12 },
  confirmText: { fontSize: 13, fontWeight: '700', color: COLORS.danger },
});
