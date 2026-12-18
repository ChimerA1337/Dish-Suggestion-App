import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Text, View } from 'react-native';
import { makeStyles, useTheme } from '../theme';
import { useI18n } from '../i18n';
import { fastestTravel } from '../models/transport';
import { Store, TransportMode } from '../models/types';

interface Props {
  store: Store;
  transportModes: TransportMode[];
}

const CHAIN_COLORS: Record<string, string> = {
  ICA: '#e30613',
  Hemköp: '#009a44',
  Coop: '#00a0dc',
  Willys: '#7ab800',
  Lidl: '#0050aa',
};

export function StoreRow({ store, transportModes }: Props) {
  const { t } = useI18n();
  const styles = useStyles();
  const { colors } = useTheme();
  const { mode, minutes } = fastestTravel(store, transportModes);
  return (
    <View style={styles.row}>
      <View style={[styles.chainBadge, { backgroundColor: CHAIN_COLORS[store.chain] ?? '#555' }]}>
        <Text style={styles.chainText}>{store.chain.slice(0, 3).toUpperCase()}</Text>
      </View>
      <View style={styles.info}>
        <View style={styles.titleRow}>
          <Text style={styles.name}>{store.name}</Text>
          {store.cheapestNow && (
            <View style={styles.cheapTag}>
              <Text style={styles.cheapText}>{t.cheapestNow}</Text>
            </View>
          )}
        </View>
        <Text style={styles.address}>{store.address}</Text>
        <View style={styles.travelRow}>
          <Ionicons name="time-outline" size={14} color={colors.textSecondary} />
          <Text style={styles.travelText}>
            {t.travel(minutes, [mode])}
          </Text>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.surface,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    gap: 12,
    elevation: 1,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  chainBadge: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chainText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  info: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  name: { fontSize: 16, fontWeight: '600', color: c.text },
  cheapTag: { backgroundColor: c.primaryTint, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  cheapText: { color: c.onPrimaryTint, fontSize: 11, fontWeight: '700' },
  address: { fontSize: 13, color: c.textMuted, marginTop: 2 },
  travelRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  travelText: { fontSize: 13, color: c.textSecondary },
}));
