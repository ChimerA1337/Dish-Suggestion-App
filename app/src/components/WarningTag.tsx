import React from 'react';
import { Text } from 'react-native';
import { makeStyles } from '../theme';

export function WarningTag({ text }: { text: string }) {
  const styles = useStyles();
  return <Text style={styles.tag}>{text}</Text>;
}

const useStyles = makeStyles((c) => ({
  tag: {
    alignSelf: 'flex-start',
    color: c.danger,
    backgroundColor: c.dangerTint,
    fontSize: 12,
    fontWeight: '700',
    borderRadius: 8,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 4,
  },
}));
