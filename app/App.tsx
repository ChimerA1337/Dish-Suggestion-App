import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { isOnboarded } from './src/api/client';
import { RootStackParamList, TabParamList } from './src/navigation';
import {
  AddPantryItemScreen,
  IdagScreen,
  OnboardingScreen,
  PantryScreen,
  ProfileScreen,
  RecipeListScreen,
  RecipeScreen,
  StoresScreen,
} from './src/screens';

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
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ color, size }) => (
          <Ionicons name={TAB_ICONS[route.name]} size={size} color={color} />
        ),
        tabBarActiveTintColor: '#2e7d32',
        tabBarInactiveTintColor: '#888',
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

export default function App() {
  const [ready, setReady] = useState(false);
  const [onboarded, setOnboarded] = useState(false);

  useEffect(() => {
    isOnboarded().then((done) => {
      setOnboarded(done);
      setReady(true);
    });
  }, []);

  if (!ready) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#2e7d32" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <StatusBar style="dark" />
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!onboarded && (
          <Stack.Screen name="Onboarding">
            {() => <OnboardingScreen onDone={() => setOnboarded(true)} />}
          </Stack.Screen>
        )}
        <Stack.Screen name="Tabs" component={Tabs} />
        <Stack.Screen
          name="AddPantryItem"
          component={AddPantryItemScreen}
          options={{ presentation: 'modal', headerShown: true, title: 'Lägg till vara' }}
        />
        <Stack.Screen
          name="Recipe"
          component={RecipeScreen}
          options={{ headerShown: true, title: 'Recept' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fafafa' },
});
