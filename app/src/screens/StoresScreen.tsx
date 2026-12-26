import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { makeStyles, useTheme } from '../theme';
import { useI18n } from '../i18n';
import { FirstRunTip, StoreRow } from '../components';
import { RootStackParamList } from '../navigation';
import { useStoresViewModel } from '../viewmodels';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export function StoresScreen({ navigation }: Props) {
  const { t } = useI18n();
  const styles = useStyles();
  const { colors } = useTheme();
  const vm = useStoresViewModel();
  const { reload } = vm;

  // Transport may have changed in Profil.
  useEffect(() => navigation.addListener('focus', reload), [navigation, reload]);

  return (
    <View style={styles.container}>
      <Text style={styles.header}>{t.tabs.Butiker}</Text>
      <Text style={styles.subtitle}>
        {vm.loading ? '' : t.sortedByTravel(vm.transportModes)}
      </Text>
      <FirstRunTip tip="tipStores" />
      {vm.loading ? (
        <ActivityIndicator size="large" color={colors.accent} style={styles.loader} />
      ) : (
        <FlatList
          data={vm.stores}
          ListEmptyComponent={<Text style={styles.empty}>{t.storesEmpty}</Text>}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <StoreRow store={item} transportModes={vm.transportModes} />}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={vm.refreshing} onRefresh={vm.refresh} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.surface} />
          }
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  container: { flex: 1, backgroundColor: c.background, paddingHorizontal: 16 },
  header: { fontSize: 28, fontWeight: '800', color: c.text, marginTop: 16 },
  subtitle: { fontSize: 14, color: c.textMuted, marginTop: 2, marginBottom: 12 },
  loader: { marginTop: 60 },
  empty: { textAlign: 'center', color: c.textMuted, marginTop: 40 },
  list: { paddingBottom: 24 },
}));
