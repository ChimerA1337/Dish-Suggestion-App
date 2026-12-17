import React from 'react';
import { Text } from 'react-native';
import { makeStyles } from '../theme';

export const ALLERGY_NOTE =
  'Vi går på ingrediensernas namn. Läs alltid på förpackningen om du är allergisk.';

export function AllergyNote() {
  const styles = useStyles();
  return <Text style={styles.note}>{ALLERGY_NOTE}</Text>;
}

const useStyles = makeStyles((c) => ({
  note: { fontSize: 13, lineHeight: 18, color: c.textSecondary, marginTop: 10, marginBottom: 14 },
}));
