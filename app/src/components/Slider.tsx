import React, { useRef, useState } from 'react';
import { PanResponder, Text, View } from 'react-native';
import { makeStyles } from '../theme';

interface Props {
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
}

/** Enkel slider byggd på PanResponder — fungerar i Expo Go utan extra native-moduler. */
export function Slider({ min, max, step, value, onChange, format }: Props) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const widthRef = useRef(0);

  const valueFromX = (x: number) => {
    const w = widthRef.current;
    if (w <= 0) return value;
    const ratio = Math.min(1, Math.max(0, x / w));
    const raw = min + ratio * (max - min);
    return Math.round(raw / step) * step;
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => onChange(valueFromX(e.nativeEvent.locationX)),
      onPanResponderMove: (e) => onChange(valueFromX(e.nativeEvent.locationX)),
    }),
  ).current;

  const ratio = width > 0 ? (value - min) / (max - min) : 0;

  return (
    <View style={styles.container}>
      <View
        style={styles.track}
        onLayout={(e) => {
          widthRef.current = e.nativeEvent.layout.width;
          setWidth(e.nativeEvent.layout.width);
        }}
        {...panResponder.panHandlers}
      >
        <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
        <View style={[styles.thumb, { left: `${ratio * 100}%` }]} />
      </View>
      <Text style={styles.valueText}>{format ? format(value) : `${value}`}</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  container: { paddingVertical: 8 },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: c.borderSubtle,
    justifyContent: 'center',
  },
  fill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: c.accent,
  },
  thumb: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: c.surface,
    borderWidth: 3,
    borderColor: c.accent,
    marginLeft: -11,
    marginTop: -8,
  },
  valueText: {
    marginTop: 8,
    fontSize: 15,
    fontWeight: '700',
    color: c.onPrimaryTint,
    textAlign: 'center',
  },
}));
