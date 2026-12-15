import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { addToShoppingList, getSuggestions } from '../api/client';
import { SuggestionCard } from '../components';
import { RootStackParamList } from '../navigation';
import { Suggestion } from '../types';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export function IdagScreen({ navigation }: Props) {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const data = await getSuggestions();
    setSuggestions(data);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = () => {
    setRefreshing(true);
    load();
  };

  const today = new Intl.DateTimeFormat('sv-SE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Idag</Text>
      <Text style={styles.date}>{today}</Text>
      {loading ? (
        <ActivityIndicator size="large" color="#2e7d32" style={styles.loader} />
      ) : (
        <FlatList
          data={suggestions}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <SuggestionCard
              suggestion={item}
              onShowRecipe={() => navigation.navigate('Recipe', { recipeId: item.recipe.id })}
              onAddToShoppingList={async () => {
                await addToShoppingList(
                  item.missingIngredients.map((name) => ({
                    name,
                    priceSek: 0,
                    storeId: item.store.id,
                    recipeTitle: item.recipe.title,
                  })),
                );
                Alert.alert('Inköpslistan', 'Saknade varor har lagts till i inköpslistan.');
              }}
            />
          )}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2e7d32" />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>Inga förslag just nu. Kontrollera dina preferenser i Profil.</Text>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5', paddingHorizontal: 16 },
  header: { fontSize: 28, fontWeight: '800', color: '#222', marginTop: 16 },
  date: {
    fontSize: 14,
    color: '#777',
    textTransform: 'capitalize',
    marginTop: 2,
    marginBottom: 12,
  },
  loader: { marginTop: 60 },
  list: { paddingBottom: 24 },
  empty: { textAlign: 'center', color: '#777', marginTop: 40 },
});
