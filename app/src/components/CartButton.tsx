import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useI18n } from '../i18n';
import { makeStyles, useTheme } from '../theme';

export function CartButton({ count, onPress }: { count: number; onPress: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <TouchableOpacity
      style={styles.button}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t.openList(count)}
    >
      <Ionicons name="cart-outline" size={26} color={colors.accent} />
      {count > 0 && (
        <View style={styles.badge}>
          <Text style={styles.count}>{count}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const useStyles = makeStyles((c) => ({
  button: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: { color: c.onPrimary, fontSize: 12, fontWeight: '800' },
}));
