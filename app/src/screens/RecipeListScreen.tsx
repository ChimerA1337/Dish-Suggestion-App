import { Ionicons } from '@expo/vector-icons';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { getRecipes } from '../api/client';
import { RootStackParamList } from '../navigation';
import { Recipe } from '../types';
import { formatSek } from '../utils';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export function RecipeListScreen({ navigation }: Props) {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setRecipes(await getRecipes());
    setLoading(false);
  }, []);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', load);
    load();
    return unsubscribe;
  }, [navigation, load]);

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Recept</Text>
      <Text style={styles.subtitle}>Alla recept i katalogen</Text>
      {loading ? (
        <ActivityIndicator size="large" color="#2e7d32" style={styles.loader} />
      ) : (
        <FlatList
          data={recipes}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.row}
              onPress={() => navigation.navigate('Recipe', { recipeId: item.id })}
            >
              <View style={[styles.imagePlaceholder, { backgroundColor: item.imageColor }]}>
                <Ionicons name="restaurant" size={22} color="#ffffffcc" />
              </View>
              <View style={styles.info}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.meta}>
                  {item.timeMinutes} min · {item.difficulty} ·{' '}
                  {formatSek(item.ingredients.reduce((s, i) => s + i.estimatedPriceSek, 0) / item.servings)}/port
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#999" />
            </TouchableOpacity>
          )}
          contentContainerStyle={styles.list}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5', paddingHorizontal: 16 },
  header: { fontSize: 28, fontWeight: '800', color: '#222', marginTop: 16 },
  subtitle: { fontSize: 14, color: '#777', marginTop: 2, marginBottom: 12 },
  loader: { marginTop: 60 },
  list: { paddingBottom: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
    gap: 12,
  },
  imagePlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flex: 1 },
  title: { fontSize: 16, fontWeight: '600', color: '#222' },
  meta: { fontSize: 13, color: '#777', marginTop: 2, textTransform: 'capitalize' },
});
