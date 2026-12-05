import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { flushOfflineMutations, offlineQueue } from '../lib/offlineQueue';
import { COLORS } from '../lib/theme';

export function FieldCard({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function ActionButton({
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
  const fg = variant === 'outline' ? COLORS.primary : COLORS.white;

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
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function StatusPill({ status }: { status: string }) {
  const isOk = ['APPROVED', 'VERIFIED', 'COMPLETED', 'CONFIRMED'].includes(status);
  const isDanger = ['REJECTED', 'SUSPENDED', 'OPS_ESCALATED'].includes(status);
  return (
    <View
      style={[
        styles.pill,
        { backgroundColor: isDanger ? COLORS.dangerBg : isOk ? COLORS.primaryLight : COLORS.amberBg },
      ]}
    >
      <Text
        style={[
          styles.pillText,
          { color: isDanger ? COLORS.danger : isOk ? COLORS.primaryDark : COLORS.amber },
        ]}
      >
        {status.replaceAll('_', ' ')}
      </Text>
    </View>
  );
}

export function OfflineSyncBanner() {
  const [count, setCount] = useState(offlineQueue.getPendingCount());
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    return offlineQueue.subscribe((items) => setCount(items.length));
  }, []);

  if (count === 0) return null;

  const handleSync = async () => {
    setSyncing(true);
    try {
      await flushOfflineMutations();
    } finally {
      setSyncing(false);
    }
  };

  return (
    <View style={styles.offlineBanner}>
      <Text style={styles.offlineText}>{count} offline update(s) waiting to sync</Text>
      <Pressable onPress={() => void handleSync()} disabled={syncing} style={styles.syncBtn}>
        <Text style={styles.syncBtnText}>{syncing ? 'Syncing...' : 'Sync Now'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  btn: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  btnOutline: { borderWidth: 1.5, borderColor: COLORS.primary },
  btnDisabled: { opacity: 0.55 },
  btnPressed: { opacity: 0.85 },
  btnText: { fontSize: 15, fontWeight: '700' },
  pill: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 11, fontWeight: '700' },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.amberBg,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  offlineText: { fontSize: 12, fontWeight: '700', color: '#92400E', flex: 1 },
  syncBtn: {
    backgroundColor: COLORS.amber,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  syncBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.white },
});
