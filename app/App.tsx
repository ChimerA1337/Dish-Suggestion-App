import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { ServicesProvider } from './src/di/ServicesContext';
import { RootStackParamList, TabParamList } from './src/navigation';
import {
  AddPantryItemScreen,
  IdagScreen,
  LoginScreen,
  OnboardingScreen,
  PantryScreen,
  ProfileScreen,
  RecipeListScreen,
  RecipeScreen,
  ShoppingListScreen,
  StoresScreen,
} from './src/screens';
import { Services } from './src/services/types';
import { LanguageProvider, useI18n } from './src/i18n';
import { makeStyles, ThemeProvider, useTheme } from './src/theme';
import { useAppViewModel, useStorageStatus } from './src/viewmodels';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

const TAB_ICONS: Record<keyof TabParamList, keyof typeof Ionicons.glyphMap> = {
  Idag: 'today-outline',
  Skafferi: 'basket-outline',
  Butiker: 'storefront-outline',
  Recept: 'restaurant-outline',
  Profil: 'person-outline',
};

function Tabs() {
  const { t } = useI18n();
  const { colors } = useTheme();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        title: t.tabs[route.name],
        tabBarIcon: ({ color, size }) => (
          <Ionicons name={TAB_ICONS[route.name]} size={size} color={color} />
        ),
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        headerShown: false,
      })}
    >
      <Tab.Screen name="Idag" component={IdagScreen} />
      <Tab.Screen name="Skafferi" component={PantryScreen} />
      <Tab.Screen name="Butiker" component={StoresScreen} />
      <Tab.Screen name="Recept" component={RecipeListScreen} />
      <Tab.Screen name="Profil" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

function Root() {
  const { t } = useI18n();
  const { ready, onboarded, markOnboarded, welcome, useDemo: tryDemo } = useAppViewModel();
  const { colors, scheme } = useTheme();
  const styles = useStyles();
  const storage = useStorageStatus();
  const baseTheme = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      primary: colors.accent,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.borderSubtle,
      notification: colors.danger,
    },
  };

  if (!ready) {
    return (
      <View style={styles.loading}>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
    {storage !== 'ok' && (
      <Text style={styles.notice} accessibilityRole="alert" accessibilityLiveRegion="polite">
        {storage === 'readOnly' ? t.storageReadOnly : t.storageWriteFailing}
      </Text>
    )}
    <NavigationContainer theme={navigationTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {welcome ? (
          // Its own name: with "Login" the navigator would stay here after signing in.
          <Stack.Screen name="Welcome">{() => <LoginScreen onDemo={tryDemo} />}</Stack.Screen>
        ) : (
          <>
          {!onboarded && (
            <Stack.Screen name="Onboarding">
              {() => <OnboardingScreen onDone={markOnboarded} />}
            </Stack.Screen>
          )}
          {/* The header is hidden; the title is what the back button on the next screen says. */}
          <Stack.Screen name="Tabs" component={Tabs} options={{ title: t.back }} />
          <Stack.Screen
            name="AddPantryItem"
            component={AddPantryItemScreen}
            options={{ presentation: 'modal', headerShown: true, title: t.addItemTitle }}
          />
          <Stack.Screen
            name="ShoppingList"
            component={ShoppingListScreen}
            options={{ headerShown: true, title: t.shoppingListTitle }}
          />
          <Stack.Screen
            name="Recipe"
            component={RecipeScreen}
            options={{ headerShown: true, title: t.recipeTitle }}
          />
            {/* Reached from Profil by someone who has been trying the app without an account. */}
            <Stack.Screen name="Login" options={{ headerShown: true, title: t.account }}>
              {({ navigation }) => <LoginScreen onSignedIn={navigation.goBack} />}
            </Stack.Screen>
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
    </View>
  );
}

/** Composition root. Pass `services` to run the app against other implementations (tests, real backend). */
export default function App({ services }: { services?: Services }) {
  return (
    <ServicesProvider services={services}>
      <LanguageProvider>
        <ThemeProvider>
          <Root />
        </ThemeProvider>
      </LanguageProvider>
    </ServicesProvider>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.background },
  notice: {
    backgroundColor: c.dangerTint,
    color: c.danger,
    paddingHorizontal: 16,
    paddingTop: 44,
    paddingBottom: 8,
    fontSize: 14,
    fontWeight: '600',
  },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.background },
}));
