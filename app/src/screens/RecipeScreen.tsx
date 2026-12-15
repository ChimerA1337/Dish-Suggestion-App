import { Ionicons } from '@expo/vector-icons';
import { RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { addToShoppingList, getRecipe } from '../api/client';
import { PriceTag } from '../components';
import { RootStackParamList } from '../navigation';
import { Recipe } from '../types';

type Props = {
  route: RouteProp<RootStackParamList, 'Recipe'>;
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export function RecipeScreen({ route, navigation }: Props) {
  const { recipeId } = route.params;
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [haveHome, setHaveHome] = useState<Record<number, boolean>>({});

  useEffect(() => {
    getRecipe(recipeId).then((r) => setRecipe(r ?? null));
  }, [recipeId]);

  if (!recipe) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#2e7d32" />
      </View>
    );
  }

  const totalCost = recipe.ingredients.reduce((sum, i) => sum + i.estimatedPriceSek, 0);
  const missing = recipe.ingredients.filter((_, idx) => !haveHome[idx]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={[styles.imagePlaceholder, { backgroundColor: recipe.imageColor }]}>
        <Ionicons name="restaurant" size={56} color="#ffffffcc" />
      </View>

      <Text style={styles.title}>{recipe.title}</Text>
      <Text style={styles.description}>{recipe.description}</Text>

      <View style={styles.metaRow}>
        <View style={styles.metaChip}>
          <Ionicons name="time-outline" size={15} color="#555" />
          <Text style={styles.metaText}>{recipe.timeMinutes} min</Text>
        </View>
        <View style={styles.metaChip}>
          <Ionicons name="people-outline" size={15} color="#555" />
          <Text style={styles.metaText}>{recipe.servings} port</Text>
        </View>
        <View style={styles.metaChip}>
          <Ionicons name="speedometer-outline" size={15} color="#555" />
          <Text style={styles.metaText}>{recipe.difficulty}</Text>
        </View>
      </View>

      <PriceTag amountSek={totalCost / recipe.servings} label="/portion (uppskattat)" emphasize />

      <Text style={styles.sectionTitle}>Ingredienser</Text>
      {recipe.ingredients.map((ing, idx) => (
        <TouchableOpacity
          key={`${ing.name}-${idx}`}
          style={styles.ingredientRow}
          onPress={() => setHaveHome((h) => ({ ...h, [idx]: !h[idx] }))}
        >
          <View style={[styles.checkbox, haveHome[idx] && styles.checkboxChecked]}>
            {haveHome[idx] && <Ionicons name="checkmark" size={16} color="#fff" />}
          </View>
          <Text style={[styles.ingredientText, haveHome[idx] && styles.ingredientTextHave]}>
            {ing.amount} {ing.unit} {ing.name}
          </Text>
          <Text style={styles.haveLabel}>{haveHome[idx] ? 'Har hemma' : ''}</Text>
        </TouchableOpacity>
      ))}

      <Text style={styles.sectionTitle}>Gör så här</Text>
      {recipe.instructions.map((step, idx) => (
        <View key={idx} style={styles.stepRow}>
          <View style={styles.stepNumber}>
            <Text style={styles.stepNumberText}>{idx + 1}</Text>
          </View>
          <Text style={styles.stepText}>{step}</Text>
        </View>
      ))}

      <Text style={styles.sectionTitle}>Näringsvärde per portion</Text>
      <View style={styles.nutritionRow}>
        <Text style={styles.nutritionText}>{recipe.nutrition.kcalPerServing} kcal</Text>
        <Text style={styles.nutritionText}>Protein {recipe.nutrition.proteinG} g</Text>
        <Text style={styles.nutritionText}>Kolhydrater {recipe.nutrition.carbsG} g</Text>
        <Text style={styles.nutritionText}>Fett {recipe.nutrition.fatG} g</Text>
      </View>

      <TouchableOpacity
        style={styles.addButton}
        onPress={async () => {
          await addToShoppingList(
            missing.map((ing) => ({
              name: `${ing.amount} ${ing.unit} ${ing.name}`,
              priceSek: ing.estimatedPriceSek,
              storeId: 'store-willys-sodermalm',
              recipeTitle: recipe.title,
            })),
          );
          Alert.alert('Inköpslistan', `${missing.length} varor lades till i inköpslistan.`);
          navigation.goBack();
        }}
      >
        <Ionicons name="cart-outline" size={18} color="#fff" />
        <Text style={styles.addButtonText}>Lägg till i inköpslista</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  content: { padding: 20, paddingBottom: 40 },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  imagePlaceholder: {
    height: 160,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  title: { fontSize: 24, fontWeight: '800', color: '#222', marginTop: 16 },
  description: { fontSize: 14, color: '#666', marginTop: 6 },
  metaRow: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#f0f0f0',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  metaText: { fontSize: 13, color: '#444', fontWeight: '600', textTransform: 'capitalize' },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: '#222', marginTop: 24, marginBottom: 10 },
  ingredientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
    gap: 10,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#2e7d32',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: { backgroundColor: '#2e7d32' },
  ingredientText: { flex: 1, fontSize: 15, color: '#333' },
  ingredientTextHave: { color: '#999', textDecorationLine: 'line-through' },
  haveLabel: { fontSize: 11, color: '#2e7d32', fontWeight: '700' },
  stepRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  stepNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#2e7d32',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  stepText: { flex: 1, fontSize: 14, color: '#333', lineHeight: 20 },
  nutritionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  nutritionText: { fontSize: 13, color: '#444', backgroundColor: '#f0f0f0', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2e7d32',
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 28,
  },
  addButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
