import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { daysUntil, expiryColor, expiryText } from '../utils';

interface Props {
  expiresAt: string;
}

export function ExpiryBadge({ expiresAt }: Props) {
  const daysLeft = daysUntil(expiresAt);
  const color = expiryColor(daysLeft);
  return (
    <View style={[styles.badge, { backgroundColor: `${color}22`, borderColor: color }]}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.text, { color }]}>{expiryText(daysLeft)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    gap: 5,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  text: { fontSize: 12, fontWeight: '600' },
});
