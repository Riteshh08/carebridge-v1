import { useMutation } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import * as Location from 'expo-location';
import { useLocalSearchParams } from 'expo-router';
import { PhoneCall, ShieldAlert } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ActionButton, FieldCard } from '../src/components/UiPrimitives';
import { associateFetch } from '../src/lib/api';
import { COLORS } from '../src/lib/theme';

export default function AssociateSosScreen() {
  const { visitId, familyMemberId } = useLocalSearchParams<{
    visitId?: string;
    familyMemberId?: string;
  }>();
  const [reason, setReason] = useState('Medical or safety assistance needed on-site');
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const triggerMutation = useMutation({
    mutationFn: async () => {
      if (!familyMemberId) {
        throw new Error('Open SOS from an active visit, or dial 112 directly if urgent.');
      }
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
        // Non-fatal
      }

      return associateFetch<{ emergencyFallbackGuidance: { message: string } }>('/sos', {
        method: 'POST',
        body: {
          familyMemberId,
          visitId: visitId ?? undefined,
          severity: 'CRITICAL',
          reason,
          latitude,
          longitude,
        },
      });
    },
    onSuccess: (res) => {
      setConfirmation(`SOS Escalated to Pune Ops, Family & Local Neighbor! ${res.emergencyFallbackGuidance.message}`);
    },
  });

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <FieldCard style={styles.alertCard}>
        <View style={styles.rowGap}>
          <ShieldAlert size={26} color={COLORS.danger} />
          <Text style={styles.title}>On-Site Emergency SOS</Text>
        </View>
        <Text style={styles.body}>
          Alerts CareBridge Pune Ops, the paying family member, and the parent&apos;s local
          neighbor contact immediately with your live GPS coordinates.
        </Text>
        <TextInput
          style={styles.input}
          multiline
          value={reason}
          onChangeText={setReason}
          placeholder="Describe emergency..."
        />
        <ActionButton
          label="TRIGGER EMERGENCY SOS"
          variant="danger"
          loading={triggerMutation.isPending}
          onPress={() => triggerMutation.mutate()}
        />
        {triggerMutation.error && (
          <Text style={styles.errText}>
            {triggerMutation.error instanceof Error ? triggerMutation.error.message : 'Failed'}
          </Text>
        )}
        {confirmation && <Text style={styles.okText}>{confirmation}</Text>}
      </FieldCard>

      <FieldCard style={styles.card}>
        <View style={styles.rowGap}>
          <PhoneCall size={20} color={COLORS.text} />
          <Text style={styles.subTitle}>If Offline — Call Emergency Services Directly</Text>
        </View>
        <ActionButton label="Call National Emergency (112)" variant="outline" onPress={() => void Linking.openURL('tel:112')} />
      </FieldCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  alertCard: { gap: 12, borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
  card: { gap: 10 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 19, fontWeight: '800', color: COLORS.danger },
  subTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  body: { fontSize: 14, color: '#7F1D1D', lineHeight: 20 },
  input: {
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 10,
    padding: 12,
    backgroundColor: COLORS.white,
    minHeight: 75,
    textAlignVertical: 'top',
  },
  okText: { fontSize: 13, fontWeight: '700', color: COLORS.danger },
  errText: { fontSize: 13, fontWeight: '700', color: COLORS.danger },
});
