import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { makeStyles, useTheme } from '../theme';
import { useI18n } from '../i18n';
import { CartButton, CheckFailed, FirstRunTip, SuggestionCard } from '../components';
import { RootStackParamList } from '../navigation';
import { formatDay } from '../utils';
import { useCartViewModel, useIdagViewModel } from '../viewmodels';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export function IdagScreen({ navigation }: Props) {
  const { t, language } = useI18n();
  const styles = useStyles();
  const { colors } = useTheme();
  const vm = useIdagViewModel();
  const { reload } = vm;
  const cart = useCartViewModel();
  const reloadCart = cart.reload;

  // Preferences and transport may have changed in Profil.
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
        <Text style={styles.header}>{t.tabs.Idag}</Text>
        <CartButton count={cart.count} onPress={() => navigation.navigate('ShoppingList')} />
      </View>
      <Text style={styles.date}>{formatDay(vm.today, language)}</Text>
      <FirstRunTip tip="tipToday" />
      {vm.checkFailed ? (
        <CheckFailed onRetry={vm.reload} />
      ) : vm.loading ? (
        <ActivityIndicator size="large" color={colors.accent} style={styles.loader} />
      ) : (
        <FlatList
          data={vm.suggestions}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <SuggestionCard
              suggestion={item}
              onShowRecipe={() => navigation.navigate('Recipe', { recipeId: item.recipe.id })}
              onAddToShoppingList={async () => {
                await vm.addMissingToShoppingList(item);
                reloadCart();
                Alert.alert(t.shoppingList, t.missingAdded, [
                  { text: t.ok, style: 'cancel' },
                  { text: t.showList, onPress: () => navigation.navigate('ShoppingList') },
                ]);
              }}
            />
          )}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            vm.pantryEmpty && vm.suggestions.length > 0 ? <Text style={styles.note}>{t.todayPantryEmpty}</Text> : undefined
          }
          refreshControl={
            <RefreshControl refreshing={vm.refreshing} onRefresh={vm.refresh} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.surface} />
          }
          ListEmptyComponent={
            vm.restrictions.length > 0 ? (
              <View>
                <Text style={styles.emptyTitle}>{t.noFitTitle}</Text>
                <Text style={styles.empty}>{t.noFit(vm.restrictions.map((r) => t.choices[r] ?? r).join(', '))}</Text>
              </View>
            ) : (
              <Text style={styles.empty}>{t.noSuggestions}</Text>
            )
          }
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  container: { flex: 1, backgroundColor: c.background, paddingHorizontal: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 },
  header: { fontSize: 28, fontWeight: '800', color: c.text },
  date: {
    fontSize: 14,
    color: c.textMuted,
    marginTop: 2,
    marginBottom: 12,
  },
  loader: { marginTop: 60 },
  list: { paddingBottom: 24 },
  emptyTitle: { textAlign: 'center', color: c.text, fontSize: 18, fontWeight: '700', marginTop: 40 },
  empty: { textAlign: 'center', color: c.textMuted, marginTop: 8 },
  note: { color: c.textSecondary, fontSize: 13, lineHeight: 18, marginBottom: 10 },
}));
