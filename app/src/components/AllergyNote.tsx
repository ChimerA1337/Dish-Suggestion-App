import React from 'react';
import { Text } from 'react-native';
import { makeStyles } from '../theme';
import { useI18n } from '../i18n';

export function AllergyNote() {
  const { t } = useI18n();
  const styles = useStyles();
  return <Text style={styles.note}>{t.allergyNote}</Text>;
}

const useStyles = makeStyles((c) => ({
  note: { fontSize: 13, lineHeight: 18, color: c.textSecondary, marginTop: 10, marginBottom: 14 },
}));
