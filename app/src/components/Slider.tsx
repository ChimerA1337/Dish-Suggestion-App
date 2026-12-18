import React, { useRef, useState } from 'react';
import { PanResponder, Text, View } from 'react-native';
import { makeStyles } from '../theme';

interface Props {
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  /** Called once, with the last value, when the finger lets go. */
  onRelease?: (value: number) => void;
  format?: (value: number) => string;
}

/** Enkel slider byggd på PanResponder — fungerar i Expo Go utan extra native-moduler. */
export function Slider(props: Props) {
  const { min, max, step, value, format } = props;
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const widthRef = useRef(0);
  // The responder is created once, so it reads the props of the latest render from here.
  const latest = useRef(props);
  latest.current = props;
  const dragged = useRef(value);

  const drag = (x: number) => {
    const w = widthRef.current;
    if (w <= 0) return;
    const { min, max, step, onChange } = latest.current;
    const ratio = Math.min(1, Math.max(0, x / w));
    dragged.current = Math.round((min + ratio * (max - min)) / step) * step;
    onChange(dragged.current);
  };
  const release = () => latest.current.onRelease?.(dragged.current);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // Keeps the scroll view from taking over mid-drag.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        dragged.current = latest.current.value;
        drag(e.nativeEvent.locationX);
      },
      onPanResponderMove: (e) => drag(e.nativeEvent.locationX),
      onPanResponderRelease: release,
      onPanResponderTerminate: release,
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
        <View pointerEvents="none" style={[styles.fill, { width: `${ratio * 100}%` }]} />
        <View pointerEvents="none" style={[styles.thumb, { left: `${ratio * 100}%` }]} />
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
