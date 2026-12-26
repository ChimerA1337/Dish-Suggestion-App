import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Text, View } from 'react-native';
import { makeStyles, useTheme } from '../theme';
import { formatNumber, useI18n } from '../i18n';
import { PantryItem } from '../models/types';
import { daysUntil, expiryColor } from '../utils';
import { ExpiryBadge } from './ExpiryBadge';

interface Props {
  item: PantryItem;
}

export function PantryItemRow({ item }: Props) {
  const { t, language } = useI18n();
  const styles = useStyles();
  const { colors } = useTheme();
  const color = colors[expiryColor(daysUntil(item.expiresAt))];
  return (
    <View style={styles.row}>
      <View style={[styles.iconCircle, { backgroundColor: `${color}18` }]}>
        <Ionicons name="fast-food-outline" size={20} color={color} />
      </View>
      <View style={styles.info}>
        <Text style={styles.name}>{language === 'sv' ? item.name : (item.nameEn ?? item.name)}</Text>
        <Text style={styles.meta}>
          {formatNumber(item.quantity, language)} {t.units[item.unit] ?? item.unit} · {t.categories[item.category]}
        </Text>
        {daysUntil(item.expiresAt) < 0 && <Text style={styles.hint}>{t.expiredHint}</Text>}
      </View>
      <ExpiryBadge expiresAt={item.expiresAt} />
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
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flex: 1 },
  name: { fontSize: 16, fontWeight: '600', color: c.text },
  hint: { fontSize: 12, lineHeight: 16, color: c.textMuted, marginTop: 4 },
  meta: { fontSize: 13, color: c.textMuted, marginTop: 2 },
}));
