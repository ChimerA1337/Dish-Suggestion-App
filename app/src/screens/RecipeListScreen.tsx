import { Ionicons } from '@expo/vector-icons';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { RootStackParamList } from '../navigation';
import { formatSek } from '../utils';
import { useRecipeListViewModel } from '../viewmodels';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export function RecipeListScreen({ navigation }: Props) {
  const vm = useRecipeListViewModel();
  const { reload } = vm;

  useEffect(() => navigation.addListener('focus', reload), [navigation, reload]);

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Recept</Text>
      <Text style={styles.subtitle}>Alla recept i katalogen</Text>
      {vm.loading ? (
        <ActivityIndicator size="large" color="#2e7d32" style={styles.loader} />
      ) : (
        <FlatList
          data={vm.items}
          keyExtractor={(item) => item.recipe.id}
          renderItem={({ item: { recipe, costPerServingSek } }) => (
            <TouchableOpacity
              style={styles.row}
              onPress={() => navigation.navigate('Recipe', { recipeId: recipe.id })}
            >
              <View style={[styles.imagePlaceholder, { backgroundColor: recipe.imageColor }]}>
                <Ionicons name="restaurant" size={22} color="#ffffffcc" />
              </View>
              <View style={styles.info}>
                <Text style={styles.title}>{recipe.title}</Text>
                <Text style={styles.meta}>
                  {recipe.timeMinutes} min · {recipe.difficulty} · {formatSek(costPerServingSek)}/port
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
