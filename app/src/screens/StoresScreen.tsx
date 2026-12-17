import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StoreRow } from '../components';
import { transportPhrase } from '../models/transport';
import { RootStackParamList } from '../navigation';
import { useStoresViewModel } from '../viewmodels';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export function StoresScreen({ navigation }: Props) {
  const vm = useStoresViewModel();
  const { reload } = vm;

  // Transport may have changed in Profil.
  useEffect(() => navigation.addListener('focus', reload), [navigation, reload]);

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Butiker</Text>
      <Text style={styles.subtitle}>
        {vm.loading ? '' : `Sorterat efter restid ${transportPhrase(vm.transportModes)}`}
      </Text>
      {vm.loading ? (
        <ActivityIndicator size="large" color="#2e7d32" style={styles.loader} />
      ) : (
        <FlatList
          data={vm.stores}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <StoreRow store={item} transportModes={vm.transportModes} />}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={vm.refreshing} onRefresh={vm.refresh} tintColor="#2e7d32" />
          }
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
});
