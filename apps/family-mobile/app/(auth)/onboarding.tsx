import { useRouter } from 'expo-router';
import { CalendarCheck2, HeartHandshake, ShieldAlert } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PrimaryButton, WarmCard } from '../../src/components/UiPrimitives';
import { COLORS } from '../../src/lib/theme';
import { useFamilyUiStore } from '../../src/store/uiStore';

const SLIDES = [
  {
    icon: CalendarCheck2,
    title: 'Periodic Wellness Check-Ins (2–3x/Month)',
    body: 'Consistent wellness visits every 10–15 days in Pune—vitals, scheduled pill-box audits, hydration, and warm companionship for your parents.',
  },
  {
    icon: HeartHandshake,
    title: 'Same Familiar Care Associate',
    body: 'Elders build trust with familiar faces. CareBridge tracks your Preferred Associate and gives them a 15-day Gap Snapshot before every visit.',
  },
  {
    icon: ShieldAlert,
    title: 'Verified Caregivers & Multi-Channel SOS',
    body: 'Police-verified associates, 200m GPS check-ins, and instant SOS escalation to neighbors, family, and CareBridge Pune Ops.',
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const markComplete = useFamilyUiStore((s) => s.markOnboardingComplete);
  const [step, setStep] = useState(0);

  const slide = SLIDES[step]!;
  const Icon = slide.icon;

  const handleNext = () => {
    if (step < SLIDES.length - 1) {
      setStep(step + 1);
      return;
    }
    markComplete();
    router.replace('/(auth)/login');
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <Text style={styles.brand}>CareBridge · Pune</Text>

        <WarmCard style={styles.slideCard}>
          <View style={styles.iconCircle}>
            <Icon size={36} color={COLORS.primary} />
          </View>
          <Text style={styles.title}>{slide.title}</Text>
          <Text style={styles.body}>{slide.body}</Text>

          <View style={styles.dots}>
            {SLIDES.map((_, idx) => (
              <View key={idx} style={[styles.dot, idx === step && styles.dotActive]} />
            ))}
          </View>
        </WarmCard>

        <View style={styles.actions}>
          <PrimaryButton
            label={step < SLIDES.length - 1 ? 'Continue' : 'Get Started'}
            onPress={handleNext}
          />
          <PrimaryButton
            label="Skip to Sign In"
            variant="outline"
            onPress={() => {
              markComplete();
              router.replace('/(auth)/login');
            }}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { flex: 1, padding: 24, justifyContent: 'space-between' },
  brand: { fontSize: 16, fontWeight: '800', color: COLORS.primaryDark, textAlign: 'center' },
  slideCard: { alignItems: 'center', padding: 28, gap: 16 },
  iconCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.text, textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22, color: COLORS.textMuted, textAlign: 'center' },
  dots: { flexDirection: 'row', gap: 8, marginTop: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.border },
  dotActive: { width: 22, backgroundColor: COLORS.primary },
  actions: { gap: 12 },
});
