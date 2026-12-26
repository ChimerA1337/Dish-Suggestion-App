import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { PanResponder, PanResponderCallbacks } from 'react-native';
import { Slider } from '../../src/components';
import { ServicesProvider } from '../../src/di/ServicesContext';
import { createTestServices } from '../../src/testing/testServices';
import { LanguageProvider } from '../../src/i18n';
import { ThemeProvider } from '../../src/theme';

// Drives the slider's gesture callbacks directly; the track is 100 wide, values 0–100.

afterEach(() => jest.restoreAllMocks());

async function slider() {
  let config!: PanResponderCallbacks;
  jest.spyOn(PanResponder, 'create').mockImplementation((c) => {
    config = c;
    return { panHandlers: {} } as ReturnType<typeof PanResponder.create>;
  });
  const onChange = jest.fn();
  const onRelease = jest.fn();
  const view = await render(
    <ServicesProvider services={createTestServices().services}>
      <LanguageProvider>
      <ThemeProvider>
        <Slider min={0} max={100} step={1} value={50} onChange={onChange} onRelease={onRelease} />
      </ThemeProvider>
      </LanguageProvider>
    </ServicesProvider>,
  );
  // The layout event sets the width the positions are read against.
  await fireEvent(view.getByTestId('slider-track'), 'layout', { nativeEvent: { layout: { width: 100 } } });

  const event = (x: number) => ({ nativeEvent: { locationX: x } }) as never;
  const moved = (dx: number, dy: number) => ({ dx, dy }) as never;
  const touch = (x: number) => act(() => void config.onPanResponderGrant!(event(x), moved(0, 0)));
  const move = (x: number, dx: number, dy: number) => act(() => void config.onPanResponderMove!(event(x), moved(dx, dy)));
  const lift = (x: number, dx: number, dy: number) => act(() => void config.onPanResponderRelease!(event(x), moved(dx, dy)));
  const taken = (x: number) => act(() => void config.onPanResponderTerminate!(event(x), moved(0, 0)));
  const yields = () => config.onPanResponderTerminationRequest!(event(0), moved(0, 0));
  return { onChange, onRelease, touch, move, lift, taken, yields };
}

it('leaves the value alone when a scroll starts on it', async () => {
  const s = await slider();
  await s.touch(10);
  await s.move(12, 2, 30);
  expect(s.yields()).toBe(true);
  await s.taken(12);
  expect(s.onChange).not.toHaveBeenCalled();
  expect(s.onRelease).not.toHaveBeenCalled();

  // Also when the list does not scroll and the finger simply lifts.
  await s.touch(10);
  await s.move(12, 2, 30);
  await s.lift(12, 2, 40);
  expect(s.onRelease).not.toHaveBeenCalled();
});

it('follows a horizontal drag, keeps it, and saves once on release', async () => {
  const s = await slider();
  await s.touch(10);
  await s.move(40, 30, 3);
  expect(s.yields()).toBe(false);
  await s.move(70, 60, 40);
  await s.lift(70, 60, 40);
  expect(s.onChange).toHaveBeenLastCalledWith(70);
  expect(s.onRelease.mock.calls).toEqual([[70]]);
});

it('still moves to a tapped point', async () => {
  const s = await slider();
  await s.touch(80);
  await s.lift(80, 1, 1);
  expect(s.onRelease.mock.calls).toEqual([[80]]);
});
