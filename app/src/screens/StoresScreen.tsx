import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StoreRow } from '../components';
import { TRANSPORT_LABELS } from '../models/types';
import { useStoresViewModel } from '../viewmodels';

export function StoresScreen() {
  const vm = useStoresViewModel();

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Butiker</Text>
      <Text style={styles.subtitle}>
        Sorterat efter restid med {TRANSPORT_LABELS[vm.transportMode].toLowerCase()}
      </Text>
      {vm.loading ? (
        <ActivityIndicator size="large" color="#2e7d32" style={styles.loader} />
      ) : (
        <FlatList
          data={vm.stores}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <StoreRow store={item} transportMode={vm.transportMode} />}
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
