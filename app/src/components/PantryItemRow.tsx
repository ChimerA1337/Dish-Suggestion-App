import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PantryItem, PANTRY_CATEGORY_LABELS } from '../models/types';
import { daysUntil, expiryColor } from '../utils';
import { ExpiryBadge } from './ExpiryBadge';

interface Props {
  item: PantryItem;
}

export function PantryItemRow({ item }: Props) {
  const color = expiryColor(daysUntil(item.expiresAt));
  return (
    <View style={styles.row}>
      <View style={[styles.iconCircle, { backgroundColor: `${color}18` }]}>
        <Ionicons name="fast-food-outline" size={20} color={color} />
      </View>
      <View style={styles.info}>
        <Text style={styles.name}>{item.name}</Text>
        <Text style={styles.meta}>
          {item.quantity} {item.unit} · {PANTRY_CATEGORY_LABELS[item.category]}
        </Text>
      </View>
      <ExpiryBadge expiresAt={item.expiresAt} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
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
  name: { fontSize: 16, fontWeight: '600', color: '#222' },
  meta: { fontSize: 13, color: '#777', marginTop: 2 },
});
