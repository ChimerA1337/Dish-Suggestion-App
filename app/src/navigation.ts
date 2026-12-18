import type { NavigatorScreenParams } from '@react-navigation/native';

export type RootStackParamList = {
  Onboarding: undefined;
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  ShoppingList: undefined;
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
