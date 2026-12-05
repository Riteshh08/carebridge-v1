import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { PrimaryButton, WarmCard } from '../../src/components/UiPrimitives';
import { familyFetch } from '../../src/lib/api';
import { computePackGstPreview, formatInr } from '../../src/lib/helpers';
import { COLORS } from '../../src/lib/theme';

interface CareService {
  id: string;
  name: string;
  description: string;
  carePackType: 'SINGLE_VISIT' | 'MONTHLY_2_VISITS' | 'MONTHLY_3_VISITS';
  visitsIncluded: number;
  durationMinutes: number;
  basePrice: string;
  taxRatePercent: string;
}

interface FamilyMember {
  id: string;
  fullName: string;
  preferredAssociateId?: string | null;
  addresses: Array<{ id: string; label: string; locality: string }>;
}

const SLOTS = [
  { value: 'MORNING_8_11', label: '08:00 – 11:00 AM' },
  { value: 'MIDDAY_11_14', label: '11:00 AM – 02:00 PM' },
  { value: 'AFTERNOON_14_17', label: '02:00 – 05:00 PM' },
  { value: 'EVENING_17_20', label: '05:00 – 08:00 PM' },
] as const;

export default function NewBookingFlowScreen() {
  const router = useRouter();
  const qc = useQueryClient();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [selectedService, setSelectedService] = useState<CareService | null>(null);
  const [dates, setDates] = useState<string[]>(['2026-12-10', '2026-12-20', '2026-12-30']);
  const [slotWindow, setSlotWindow] = useState<string>('MORNING_8_11');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [keepPreferredAssociate, setKeepPreferredAssociate] = useState(true);
  const [confirmation, setConfirmation] = useState<{
    bookingNumber: string;
    invoiceNumber: string;
    totalAmount: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const servicesQuery = useQuery({
    queryKey: ['care-services-catalogue'],
    queryFn: () => familyFetch<CareService[]>('/services'),
  });

  const membersQuery = useQuery({
    queryKey: ['family-members'],
    queryFn: () => familyFetch<{ items: FamilyMember[] }>('/family-members', { query: { limit: 10 } }),
  });

  const member = membersQuery.data?.items[0] ?? null;
  const address = member?.addresses[0] ?? null;

  const checkoutMutation = useMutation({
    mutationFn: async () => {
      if (!selectedService || !member || !address) {
        throw new Error('Select a care service, elderly profile, and Pune address first.');
      }
      const visitSlots = dates.slice(0, selectedService.visitsIncluded).map((d) => ({
        scheduledDate: d,
        slotWindow,
      }));
      const packCycleMonth = visitSlots[0]!.scheduledDate.slice(0, 7);

      const bookingPack = await familyFetch<{
        recurrenceGroupId: string | null;
        bookings: Array<{ id: string; bookingNumber: string }>;
      }>('/bookings', {
        method: 'POST',
        body: {
          familyMemberId: member.id,
          addressId: address.id,
          careServiceId: selectedService.id,
          packCycleMonth:
            selectedService.carePackType === 'SINGLE_VISIT' ? undefined : packCycleMonth,
          preferredAssociateId: keepPreferredAssociate ? member.preferredAssociateId : null,
          specialInstructions: specialInstructions || undefined,
          visits: visitSlots,
        },
      });

      const orderRes = await familyFetch<{ payment: { id: string } }>('/payments/orders', {
        method: 'POST',
        body: {
          ...(bookingPack.recurrenceGroupId
            ? { recurrenceGroupId: bookingPack.recurrenceGroupId }
            : { bookingId: bookingPack.bookings[0]!.id }),
          idempotencyKey: `mob_${Date.now()}_${bookingPack.bookings[0]!.id.slice(0, 8)}`,
        },
      });

      const captured = await familyFetch<{
        invoice: { invoiceNumber: string; totalAmount: string };
      }>(`/payments/${orderRes.payment.id}/sandbox-capture`, {
        method: 'POST',
      });

      return {
        bookingNumber: bookingPack.bookings[0]!.bookingNumber,
        invoiceNumber: captured.invoice.invoiceNumber,
        totalAmount: captured.invoice.totalAmount,
      };
    },
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['family-bookings-list'] });
      void qc.invalidateQueries({ queryKey: ['family-bookings-home'] });
      setConfirmation(res);
      setStep(5);
      setErrorMsg(null);
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Checkout failed');
    },
  });

  const gstPreview = selectedService
    ? computePackGstPreview(Number(selectedService.basePrice), Number(selectedService.taxRatePercent))
    : null;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.stepIndicator}>Step {step} of 5</Text>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      {step === 1 && (
        <View style={styles.gap12}>
          <Text style={styles.heading}>Choose a Service or Monthly Pack</Text>
          {(servicesQuery.data ?? []).map((svc) => (
            <Pressable
              key={svc.id}
              onPress={() => {
                setSelectedService(svc);
                setStep(2);
              }}
            >
              <WarmCard style={styles.serviceCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.svcTitle}>{svc.name}</Text>
                  <Text style={styles.svcPrice}>{formatInr(svc.basePrice)}</Text>
                </View>
                <Text style={styles.meta}>
                  {svc.visitsIncluded} visit(s) · {svc.durationMinutes / 60} hrs each · +18% GST
                </Text>
                <Text style={styles.body}>{svc.description}</Text>
              </WarmCard>
            </Pressable>
          ))}
        </View>
      )}

      {step === 2 && selectedService && (
        <WarmCard style={styles.gap12}>
          <Text style={styles.heading}>Select Visit Date(s) & Slot</Text>
          <Text style={styles.meta}>
            Address: {address ? `${address.label} (${address.locality})` : 'Add Pune address in Parent Hub'}
          </Text>
          {Array.from({ length: selectedService.visitsIncluded }).map((_, idx) => (
            <View key={idx}>
              <Text style={styles.label}>Visit {idx + 1} Date (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.input}
                value={dates[idx]}
                onChangeText={(val) => {
                  const next = [...dates];
                  next[idx] = val;
                  setDates(next);
                }}
              />
            </View>
          ))}

          <Text style={styles.label}>Preferred Time Window</Text>
          <View style={styles.slotGrid}>
            {SLOTS.map((s) => (
              <Pressable
                key={s.value}
                onPress={() => setSlotWindow(s.value)}
                style={[styles.slotChip, slotWindow === s.value && styles.slotChipActive]}
              >
                <Text
                  style={[
                    styles.slotChipText,
                    slotWindow === s.value && styles.slotChipTextActive,
                  ]}
                >
                  {s.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <PrimaryButton label="Continue to Care Preferences" onPress={() => setStep(3)} />
          <PrimaryButton label="Back" variant="outline" onPress={() => setStep(1)} />
        </WarmCard>
      )}

      {step === 3 && (
        <WarmCard style={styles.gap12}>
          <Text style={styles.heading}>Care Requirements & Continuity</Text>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Prioritize Preferred Associate</Text>
              <Text style={styles.meta}>Keep the same familiar caregiver across visits.</Text>
            </View>
            <Switch value={keepPreferredAssociate} onValueChange={setKeepPreferredAssociate} />
          </View>

          <Text style={styles.label}>Special Instructions for Associate</Text>
          <TextInput
            style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
            multiline
            placeholder="e.g., Check Metformin blister pack count and water intake"
            value={specialInstructions}
            onChangeText={setSpecialInstructions}
          />

          <PrimaryButton label="Proceed to Razorpay Checkout" onPress={() => setStep(4)} />
          <PrimaryButton label="Back" variant="outline" onPress={() => setStep(2)} />
        </WarmCard>
      )}

      {step === 4 && selectedService && gstPreview && (
        <WarmCard style={styles.gap12}>
          <Text style={styles.heading}>Razorpay Sandbox Checkout</Text>
          <Text style={styles.body}>{selectedService.name}</Text>
          <View style={styles.rowBetween}>
            <Text style={styles.meta}>Subtotal</Text>
            <Text style={styles.body}>{formatInr(gstPreview.subtotal)}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.meta}>CGST (9%) + SGST (9%)</Text>
            <Text style={styles.body}>{formatInr(gstPreview.tax)}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.svcTitle}>Total Payable (INR)</Text>
            <Text style={styles.svcPrice}>{formatInr(gstPreview.total)}</Text>
          </View>

          <PrimaryButton
            label="Pay & Confirm Booking (Sandbox)"
            loading={checkoutMutation.isPending}
            onPress={() => checkoutMutation.mutate()}
          />
          <PrimaryButton label="Back" variant="outline" onPress={() => setStep(3)} />
        </WarmCard>
      )}

      {step === 5 && confirmation && (
        <WarmCard style={styles.gap12}>
          <Text style={styles.heading}>Booking Confirmed!</Text>
          <Text style={styles.body}>
            CareBridge Ops is now assigning your care associate (prioritizing your Preferred Associate).
          </Text>
          <Text style={styles.meta}>Booking Ref: {confirmation.bookingNumber}</Text>
          <Text style={styles.meta}>GST Invoice: {confirmation.invoiceNumber}</Text>
          <Text style={styles.svcPrice}>Paid: {formatInr(confirmation.totalAmount)}</Text>
          <PrimaryButton label="View My Bookings" onPress={() => router.replace('/(tabs)/bookings')} />
        </WarmCard>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  stepIndicator: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  heading: { fontSize: 20, fontWeight: '800', color: COLORS.text },
  serviceCard: { gap: 6 },
  svcTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, flex: 1 },
  svcPrice: { fontSize: 16, fontWeight: '800', color: COLORS.primaryDark },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  body: { fontSize: 14, color: COLORS.text },
  meta: { fontSize: 13, color: COLORS.textMuted },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  gap12: { gap: 12 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 12,
    backgroundColor: COLORS.white,
  },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slotChip: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: COLORS.white,
  },
  slotChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  slotChipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  slotChipTextActive: { color: COLORS.white },
  errorBox: { backgroundColor: COLORS.dangerBg, padding: 12, borderRadius: 10 },
  errorText: { color: COLORS.danger, fontSize: 13, fontWeight: '600' },
});
