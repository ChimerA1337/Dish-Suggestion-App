import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Slider } from '../../src/components';
import { ServicesProvider } from '../../src/di/ServicesContext';
import { sv } from '../../src/i18n/sv';
import { createTestServices } from '../../src/testing/testServices';
import { LanguageProvider } from '../../src/i18n';
import { ThemeProvider } from '../../src/theme';

async function open(value = 50) {
  const onChange = jest.fn();
  const onRelease = jest.fn();
  await render(
    <ServicesProvider services={createTestServices().services}>
      <LanguageProvider>
      <ThemeProvider>
        <Slider min={20} max={200} step={5} value={value} label="Budget" onChange={onChange} onRelease={onRelease} />
      </ThemeProvider>
      </LanguageProvider>
    </ServicesProvider>,
  );
  return { onChange, onRelease };
}

it('is adjustable, with its value and label, for screen readers', async () => {
  await open();
  const slider = screen.getByRole('adjustable');
  expect(slider.props.accessibilityLabel).toBe('Budget');
  expect(slider.props.accessibilityValue).toEqual({ min: 20, max: 200, now: 50, text: '50' });
});

it('steps with the screen reader actions, each a finished change', async () => {
  const { onChange, onRelease } = await open();
  await fireEvent(screen.getByRole('adjustable'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  expect(onChange).toHaveBeenLastCalledWith(55);
  expect(onRelease).toHaveBeenLastCalledWith(55);
  await fireEvent(screen.getByRole('adjustable'), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
  expect(onChange).toHaveBeenLastCalledWith(45);
});

it('has plus and minus buttons that need no finger drag', async () => {
  const { onChange, onRelease } = await open();
  await fireEvent.press(screen.getByRole('button', { name: `${sv.increase}: Budget` }));
  expect(onRelease).toHaveBeenLastCalledWith(55);
  await fireEvent.press(screen.getByRole('button', { name: `${sv.decrease}: Budget` }));
  expect(onChange).toHaveBeenLastCalledWith(45);
});

it('does not step past the ends', async () => {
  const { onChange } = await open(200);
  await fireEvent.press(screen.getByRole('button', { name: `${sv.increase}: Budget` }));
  expect(onChange).not.toHaveBeenCalled();
});
