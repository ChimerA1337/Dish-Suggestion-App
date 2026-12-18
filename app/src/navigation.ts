import type { NavigatorScreenParams } from '@react-navigation/native';

export type RootStackParamList = {
  Onboarding: undefined;
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  ShoppingList: undefined;
  /** The first screen when login is configured and nobody is signed in. */
  Welcome: undefined;
  Login: undefined;
  AddPantryItem: undefined;
  Recipe: { recipeId: string };
};

export type TabParamList = {
  Idag: undefined;
  Skafferi: undefined;
  Butiker: undefined;
  Recept: undefined;
  Profil: undefined;
};
