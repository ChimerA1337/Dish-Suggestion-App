import { Ionicons } from '@expo/vector-icons';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { makeStyles, useTheme } from '../theme';
import { localizeRecipe, useI18n, violationText } from '../i18n';
import { CartButton, CheckFailed, FirstRunTip, WarningTag } from '../components';
import { RootStackParamList } from '../navigation';
import { formatSek } from '../utils';
import { useCartViewModel, useRecipeListViewModel } from '../viewmodels';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export function RecipeListScreen({ navigation }: Props) {
  const { t, language } = useI18n();
  const styles = useStyles();
  const { colors } = useTheme();
  const vm = useRecipeListViewModel();
  const { reload } = vm;
  const cart = useCartViewModel();
  const reloadCart = cart.reload;

  useEffect(
    () =>
      navigation.addListener('focus', () => {
        reload();
        reloadCart();
      }),
    [navigation, reload, reloadCart],
  );

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.header}>{t.tabs.Recept}</Text>
        <CartButton count={cart.count} onPress={() => navigation.navigate('ShoppingList')} />
      </View>
      <Text style={styles.subtitle}>{t.allRecipes}</Text>
      <FirstRunTip tip="tipRecipes" />
      {vm.checkFailed ? (
        <CheckFailed onRetry={vm.reload} />
      ) : vm.loading ? (
        <ActivityIndicator size="large" color={colors.accent} style={styles.loader} />
      ) : (
        <FlatList
          data={vm.items}
          // All of today's 32 recipes at once, so every row can be reached in the flow tests. Lower it when the list grows.
          initialNumToRender={40}
          keyExtractor={(item) => item.recipe.id}
          renderItem={({ item: { recipe, costPerServingSek, violations } }) => (
            <TouchableOpacity
              style={styles.row}
              onPress={() => navigation.navigate('Recipe', { recipeId: recipe.id })}
            >
              <View style={[styles.imagePlaceholder, { backgroundColor: recipe.imageColor }]}>
                <Ionicons name="restaurant" size={22} color="#ffffffcc" />
              </View>
              <View style={styles.info}>
                <Text style={styles.title}>{localizeRecipe(recipe, language).title}</Text>
                <Text style={styles.meta}>
                  {t.recipeMeta(recipe.timeMinutes, t.difficulty[recipe.difficulty], t.approx(formatSek(costPerServingSek, language)))}
                </Text>
                {violations.map((v) => (
                  <WarningTag key={v.restriction} text={violationText(t, v)} />
                ))}
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          )}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.empty}>{t.recipesEmpty}</Text>}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  container: { flex: 1, backgroundColor: c.background, paddingHorizontal: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 },
  header: { fontSize: 28, fontWeight: '800', color: c.text },
  subtitle: { fontSize: 14, color: c.textMuted, marginTop: 2, marginBottom: 12 },
  empty: { textAlign: 'center', color: c.textMuted, marginTop: 40 },
  loader: { marginTop: 60 },
  list: { paddingBottom: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.surface,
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
  title: { fontSize: 16, fontWeight: '600', color: c.text },
  meta: { fontSize: 13, color: c.textMuted, marginTop: 2 },
}));
