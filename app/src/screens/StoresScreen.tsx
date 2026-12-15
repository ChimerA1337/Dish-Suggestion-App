import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getStores, getUser } from '../api/client';
import { StoreRow } from '../components';
import { Store as StoreT, TRANSPORT_LABELS, TransportMode } from '../types';

export function StoresScreen() {
  const [stores, setStores] = useState<StoreT[]>([]);
  const [transportMode, setTransportMode] = useState<TransportMode>('kollektivtrafik');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [storeData, user] = await Promise.all([getStores(), getUser()]);
    setStores(storeData);
    setTransportMode(user.transportMode);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Butiker</Text>
      <Text style={styles.subtitle}>
        Sorterat efter restid med {TRANSPORT_LABELS[transportMode].toLowerCase()}
      </Text>
      {loading ? (
        <ActivityIndicator size="large" color="#2e7d32" style={styles.loader} />
      ) : (
        <FlatList
          data={stores}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <StoreRow store={item} transportMode={transportMode} />}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor="#2e7d32" />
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
