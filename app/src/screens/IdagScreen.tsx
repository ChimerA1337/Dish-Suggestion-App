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
import { SuggestionCard } from '../components';
import { RootStackParamList } from '../navigation';
import { formatDay } from '../utils';
import { useIdagViewModel } from '../viewmodels';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export function IdagScreen({ navigation }: Props) {
  const { t, language } = useI18n();
  const styles = useStyles();
  const { colors } = useTheme();
  const vm = useIdagViewModel();
  const { reload } = vm;

  // Preferences and transport may have changed in Profil.
  useEffect(() => navigation.addListener('focus', reload), [navigation, reload]);

  return (
    <View style={styles.container}>
      <Text style={styles.header}>{t.tabs.Idag}</Text>
      <Text style={styles.date}>{formatDay(vm.today, language)}</Text>
      {vm.loading ? (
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
                Alert.alert(t.shoppingList, t.missingAdded);
              }}
            />
          )}
          contentContainerStyle={styles.list}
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
  header: { fontSize: 28, fontWeight: '800', color: c.text, marginTop: 16 },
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
}));
