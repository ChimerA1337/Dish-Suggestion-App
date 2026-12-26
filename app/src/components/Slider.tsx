import React, { useRef, useState } from 'react';
import { PanResponder, Text, TouchableOpacity, View } from 'react-native';
import { useI18n } from '../i18n';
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
  /** What the slider is for, read out by screen readers. */
  label?: string;
}

/** Enkel slider byggd på PanResponder — fungerar i Expo Go utan extra native-moduler. */
// How far a finger can wander and still count as a tap.
const SLOP = 5;

export function Slider(props: Props) {
  const { min, max, step, value, format } = props;
  const styles = useStyles();
  const { t } = useI18n();
  const [width, setWidth] = useState(0);
  const widthRef = useRef(0);
  // The responder is created once, so it reads the props of the latest render from here.
  const latest = useRef(props);
  latest.current = props;
  const dragged = useRef(value);

  // A touch may be the start of a scroll, so nothing changes until it moves sideways or
  // lifts where it began.
  const dragging = useRef(false);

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
      // The scroll view may take over until the drag is clearly the slider's.
      onPanResponderTerminationRequest: () => !dragging.current,
      onPanResponderGrant: () => {
        dragging.current = false;
        dragged.current = latest.current.value;
      },
      onPanResponderMove: (e, { dx, dy }) => {
        if (!dragging.current) dragging.current = Math.abs(dx) > SLOP && Math.abs(dx) > Math.abs(dy);
        if (dragging.current) drag(e.nativeEvent.locationX);
      },
      onPanResponderRelease: (e, { dx, dy }) => {
        const tapped = Math.abs(dx) <= SLOP && Math.abs(dy) <= SLOP;
        if (tapped) drag(e.nativeEvent.locationX);
        if (tapped || dragging.current) release();
      },
      onPanResponderTerminate: () => {
        if (dragging.current) release();
      },
    }),
  ).current;

  /** One step, for the buttons and for screen readers: it counts as a finished change. */
  const stepBy = (direction: 1 | -1) => {
    const next = Math.min(max, Math.max(min, Math.round((value + direction * step) / step) * step));
    if (next === value) return;
    props.onChange(next);
    props.onRelease?.(next);
  };
  const text = format ? format(value) : `${value}`;
  const ratio = width > 0 ? (value - min) / (max - min) : 0;

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <TouchableOpacity
          style={styles.stepButton}
          onPress={() => stepBy(-1)}
          disabled={value <= min}
          accessibilityRole="button"
          accessibilityLabel={props.label ? `${t.decrease}: ${props.label}` : t.decrease}
          accessibilityState={{ disabled: value <= min }}
        >
          <Text style={styles.stepText} importantForAccessibility="no" accessibilityElementsHidden>
            −
          </Text>
        </TouchableOpacity>
        {/* The touch area is 44 high; the line itself is thin. */}
        <View
          style={styles.hit}
          testID="slider-track"
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={props.label}
          accessibilityValue={{ min, max, now: value, text }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => stepBy(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
          onLayout={(e) => {
            widthRef.current = e.nativeEvent.layout.width;
            setWidth(e.nativeEvent.layout.width);
          }}
          {...panResponder.panHandlers}
        >
          <View pointerEvents="none" style={styles.track}>
            <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
            <View style={[styles.thumb, { left: `${ratio * 100}%` }]} />
          </View>
        </View>
        <TouchableOpacity
          style={styles.stepButton}
          onPress={() => stepBy(1)}
          disabled={value >= max}
          accessibilityRole="button"
          accessibilityLabel={props.label ? `${t.increase}: ${props.label}` : t.increase}
          accessibilityState={{ disabled: value >= max }}
        >
          <Text style={styles.stepText} importantForAccessibility="no" accessibilityElementsHidden>
            +
          </Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.valueText}>{text}</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  container: { paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hit: { flex: 1, height: 44, justifyContent: 'center' },
  stepButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: c.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface,
  },
  stepText: { fontSize: 22, color: c.text, fontWeight: '700' },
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
