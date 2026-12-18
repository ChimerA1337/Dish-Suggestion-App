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
import { SuggestionCard } from '../components';
import { RootStackParamList } from '../navigation';
import { useIdagViewModel } from '../viewmodels';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export function IdagScreen({ navigation }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const vm = useIdagViewModel();
  const { reload } = vm;

  // Preferences and transport may have changed in Profil.
  useEffect(() => navigation.addListener('focus', reload), [navigation, reload]);

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Idag</Text>
      <Text style={styles.date}>{vm.todayLabel}</Text>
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
                Alert.alert('Inköpslistan', 'Saknade varor har lagts till i inköpslistan.');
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
                <Text style={styles.emptyTitle}>Inga recept passar dina allergier och din kost</Text>
                <Text style={styles.empty}>Vi har inget recept som passar: {vm.restrictions.join(', ')}. Du kan ändra det i Profil.</Text>
              </View>
            ) : (
              <Text style={styles.empty}>Inga förslag just nu. Kontrollera dina preferenser i Profil.</Text>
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
    textTransform: 'capitalize',
    marginTop: 2,
    marginBottom: 12,
  },
  loader: { marginTop: 60 },
  list: { paddingBottom: 24 },
  emptyTitle: { textAlign: 'center', color: c.text, fontSize: 18, fontWeight: '700', marginTop: 40 },
  empty: { textAlign: 'center', color: c.textMuted, marginTop: 8 },
}));
