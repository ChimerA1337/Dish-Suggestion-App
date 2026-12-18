import React from 'react';
import { Text } from 'react-native';
import { makeStyles } from '../theme';

/** Information, deliberately not styled as a warning. */
export function RennetNote({ cheese }: { cheese: string }) {
  const styles = useStyles();
  return <Text style={styles.note}>{cheese} innehåller löpe</Text>;
}

const useStyles = makeStyles((c) => ({
  note: { fontSize: 13, color: c.textSecondary, marginTop: 6 },
}));
