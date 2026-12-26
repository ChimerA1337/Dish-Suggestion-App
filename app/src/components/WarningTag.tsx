import React from 'react';
import { Text } from 'react-native';
import { useI18n } from '../i18n';
import { makeStyles } from '../theme';

export function WarningTag({ text }: { text: string }) {
  const styles = useStyles();
  const { t } = useI18n();
  // Read out as a warning, not only coloured as one; a warning that appears later is announced.
  return (
    <Text
      style={styles.tag}
      accessibilityRole="alert"
      accessibilityLabel={`${t.warningWord}: ${text}`}
      accessibilityLiveRegion="polite"
    >
      {text}
    </Text>
  );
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
