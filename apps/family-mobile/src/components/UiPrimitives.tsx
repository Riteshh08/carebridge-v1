import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { COLORS } from '../lib/theme';

export function WarmCard({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function PrimaryButton({
  label,
  onPress,
  loading,
  disabled,
  variant = 'primary',
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'danger' | 'outline';
}) {
  const bg =
    variant === 'danger'
      ? COLORS.danger
      : variant === 'outline'
        ? COLORS.white
        : COLORS.primary;
  const textColor = variant === 'outline' ? COLORS.primary : COLORS.white;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg },
        variant === 'outline' && styles.btnOutline,
        (disabled || loading) && styles.btnDisabled,
        pressed && styles.btnPressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <Text style={[styles.btnText, { color: textColor }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function StatusPill({ status }: { status: string }) {
  const isPositive = ['COMPLETED', 'CONFIRMED', 'CAPTURED', 'APPROVED', 'ACTIVE'].includes(status);
  const isDanger = ['OPS_ESCALATED', 'TRIGGERED', 'CRITICAL', 'REJECTED'].includes(status);

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: isDanger
            ? COLORS.dangerBg
            : isPositive
              ? COLORS.primaryLight
              : COLORS.amberBg,
        },
      ]}
    >
      <Text
        style={[
          styles.pillText,
          {
            color: isDanger ? COLORS.danger : isPositive ? COLORS.primaryDark : COLORS.amber,
          },
        ]}
      >
        {status.replaceAll('_', ' ')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  btn: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  btnOutline: {
    borderWidth: 1.5,
    borderColor: COLORS.primary,
  },
  btnDisabled: {
    opacity: 0.55,
  },
  btnPressed: {
    opacity: 0.85,
  },
  btnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  pill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
