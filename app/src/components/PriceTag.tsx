import React from 'react';
import { Text, View } from 'react-native';
import { makeStyles } from '../theme';
import { useI18n } from '../i18n';
import { formatSek } from '../utils';

interface Props {
  amountSek: number;
  label?: string;
  emphasize?: boolean;
}

export function PriceTag({ amountSek, label, emphasize = false }: Props) {
  const { t, language } = useI18n();
  const styles = useStyles();
  return (
    <View style={styles.container}>
      <Text style={[styles.amount, emphasize && styles.emphasize]}>{t.approx(formatSek(amountSek, language))}</Text>
      {label ? <Text style={styles.label}>{label}</Text> : null}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  container: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  amount: { fontSize: 16, fontWeight: '700', color: c.onPrimaryTint },
  emphasize: { fontSize: 20 },
  label: { fontSize: 12, color: c.textSecondary },
}));
