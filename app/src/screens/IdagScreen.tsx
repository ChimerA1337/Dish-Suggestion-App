import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SuggestionCard } from '../components';
import { RootStackParamList } from '../navigation';
import { useIdagViewModel } from '../viewmodels';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export function IdagScreen({ navigation }: Props) {
  const vm = useIdagViewModel();
  const { reload } = vm;

  // Preferences and transport may have changed in Profil.
  useEffect(() => navigation.addListener('focus', reload), [navigation, reload]);

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Idag</Text>
      <Text style={styles.date}>{vm.todayLabel}</Text>
      {vm.loading ? (
        <ActivityIndicator size="large" color="#2e7d32" style={styles.loader} />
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
            <RefreshControl refreshing={vm.refreshing} onRefresh={vm.refresh} tintColor="#2e7d32" />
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
