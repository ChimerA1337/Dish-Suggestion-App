import { render, screen } from '@testing-library/react-native';
import React, { ComponentType } from 'react';
import { AppRegistry } from 'react-native';
import { main } from '../package.json';

// Loading the whole app takes longer than Jest's 5 seconds when nothing is cached.
jest.setTimeout(20000);

// Expo registers an "App entry not found" placeholder as "main" until the entry
// file replaces it, so check what "main" renders, not just that it exists.
test('the package.json entry file starts the app, not the Expo placeholder', async () => {
  const register = jest.spyOn(AppRegistry, 'registerComponent');
  require(`../${main}`);

  const provider = register.mock.calls.filter(([key]) => key === 'main').pop()?.[1];
  expect(provider).toBeDefined();
  const Main = provider!() as ComponentType;
  await render(<Main />);

  expect(screen.queryByText('App entry not found')).toBeNull();
  expect(await screen.findByText(/Välkommen/)).toBeTruthy();
});
