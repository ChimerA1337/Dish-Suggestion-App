import React from 'react';
import { Text, View } from 'react-native';
import { makeStyles, useTheme } from '../theme';
import { expiryText, useI18n } from '../i18n';
import { daysUntil, expiryColor } from '../utils';

interface Props {
  expiresAt: string;
}

export function ExpiryBadge({ expiresAt }: Props) {
  const { t } = useI18n();
  const styles = useStyles();
  const { colors } = useTheme();
  const daysLeft = daysUntil(expiresAt);
  const color = colors[expiryColor(daysLeft)];
  return (
    <View style={[styles.badge, { backgroundColor: `${color}22`, borderColor: color }]}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.text, { color }]}>{expiryText(t, daysLeft)}</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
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
}));
