import React from 'react';
import { Text } from 'react-native';
import { makeStyles } from '../theme';
import { useI18n } from '../i18n';

/** Information, deliberately not styled as a warning. */
export function RennetNote({ cheese }: { cheese: string }) {
  const { t } = useI18n();
  const styles = useStyles();
  return <Text style={styles.note}>{t.rennet(cheese)}</Text>;
}

const useStyles = makeStyles((c) => ({
  note: { fontSize: 13, color: c.textSecondary, marginTop: 6 },
}));
