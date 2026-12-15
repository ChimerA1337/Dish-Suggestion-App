import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatSek } from '../utils';

interface Props {
  amountSek: number;
  label?: string;
  emphasize?: boolean;
}

export function PriceTag({ amountSek, label, emphasize = false }: Props) {
  return (
    <View style={styles.container}>
      <Text style={[styles.amount, emphasize && styles.emphasize]}>{formatSek(amountSek)}</Text>
      {label ? <Text style={styles.label}>{label}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  amount: { fontSize: 16, fontWeight: '700', color: '#1b5e20' },
  emphasize: { fontSize: 20 },
  label: { fontSize: 12, color: '#666' },
});
