import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useI18n } from '../i18n';
import type { TextKey } from '../i18n/messages';
import { makeStyles } from '../theme';
import { useFirstRunTip } from '../viewmodels';

/** A short hint, shown until it is dismissed. */
export function FirstRunTip({ tip }: { tip: Extract<TextKey, `tip${string}`> }) {
  const { t } = useI18n();
  const styles = useStyles();
  const { visible, dismiss } = useFirstRunTip(tip);
  if (!visible) return null;
  return (
    <View style={styles.box}>
      <Text style={styles.text}>{t[tip]}</Text>
      <TouchableOpacity style={styles.button} onPress={dismiss} accessibilityRole="button">
        <Text style={styles.buttonText}>{t.gotIt}</Text>
      </TouchableOpacity>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  box: { backgroundColor: c.primaryTint, borderRadius: 12, padding: 12, marginBottom: 12 },
  text: { fontSize: 14, lineHeight: 20, color: c.onPrimaryTint },
  button: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-end' },
  buttonText: { fontSize: 14, fontWeight: '700', color: c.accent },
}));
