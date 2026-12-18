import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useI18n } from '../i18n';
import { makeStyles } from '../theme';

/** Shown instead of recipes that could not be checked against the allergies and diets. */
export function CheckFailed({ onRetry }: { onRetry: () => void }) {
  const styles = useStyles();
  const { t } = useI18n();
  return (
    <View style={styles.box} accessibilityRole="alert">
      <Text style={styles.text}>{t.allergyCheckFailed}</Text>
      <TouchableOpacity style={styles.button} onPress={onRetry} accessibilityRole="button">
        <Text style={styles.buttonText}>{t.tryAgain}</Text>
      </TouchableOpacity>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  box: { alignItems: 'center', marginTop: 40, paddingHorizontal: 16, gap: 16 },
  text: { color: c.text, fontSize: 16, textAlign: 'center', lineHeight: 22 },
  button: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 24,
    borderRadius: 12,
    backgroundColor: c.primary,
  },
  buttonText: { color: c.onPrimary, fontSize: 15, fontWeight: '700' },
}));
