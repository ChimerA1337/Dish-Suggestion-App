import * as SecureStore from 'expo-secure-store';
import { TokenStore } from '../repositories';

const KEY = 'login';

/** The phone's keychain/keystore. Never AsyncStorage, never a log. */
export const secureTokenStore: TokenStore = {
  async get() {
    try {
      const login = JSON.parse((await SecureStore.getItemAsync(KEY)) ?? 'null');
      return login?.refreshToken && login.email ? login : null;
    } catch {
      return null;
    }
  },
  set: (login) => SecureStore.setItemAsync(KEY, JSON.stringify(login)),
  clear: () => SecureStore.deleteItemAsync(KEY),
};
