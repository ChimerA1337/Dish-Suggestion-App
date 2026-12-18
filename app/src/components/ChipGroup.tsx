import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { makeStyles } from '../theme';

interface Props<T extends string | number> {
  options: readonly T[];
  selected: readonly T[];
  onPress: (option: T) => void;
  label?: (option: T) => string;
  /** For screen readers, where the visible text alone is ambiguous. */
  accessibilityLabel?: (option: T) => string;
}

export function ChipGroup<T extends string | number>({ options, selected, onPress, label = String, accessibilityLabel }: Props<T>) {
  const styles = useStyles();
  // A saved choice that is no longer offered must stay visible, so it can be removed.
  const all = [...new Set([...options, ...selected])];
  return (
    <View style={styles.wrap}>
      {all.map((option) => {
        const on = selected.includes(option);
        return (
          <TouchableOpacity
            key={option}
            style={[styles.chip, on && styles.chipSelected]}
            onPress={() => onPress(option)}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel?.(option)}
            accessibilityState={{ selected: on }}
          >
            <Text style={[styles.text, on && styles.textSelected]}>{label(option)}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: {
    borderWidth: 1.5,
    borderColor: c.border,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 9,
    backgroundColor: c.surface,
  },
  chipSelected: { backgroundColor: c.primary, borderColor: c.primary },
  text: { fontSize: 14, color: c.text, fontWeight: '600' },
  textSelected: { color: c.onPrimary },
}));
