import { Ionicons } from '@expo/vector-icons';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { makeStyles, useTheme } from '../theme';
import { useI18n } from '../i18n';
import { FirstRunTip, PantryItemRow } from '../components';
import { RootStackParamList } from '../navigation';
import { usePantryViewModel } from '../viewmodels';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export function PantryScreen({ navigation }: Props) {
  const { t } = useI18n();
  const styles = useStyles();
  const { colors } = useTheme();
  const vm = usePantryViewModel();
  const { reload } = vm;

  // Reload when returning from "Lägg till vara".
  useEffect(() => navigation.addListener('focus', reload), [navigation, reload]);

  return (
    <View style={styles.container}>
      <Text style={styles.header}>{t.tabs.Skafferi}</Text>
      <Text style={styles.subtitle}>{t.pantrySorted}</Text>
      <FirstRunTip tip="tipPantry" />
      {vm.loading ? (
        <ActivityIndicator size="large" color={colors.accent} style={styles.loader} />
      ) : (
        <FlatList
          data={vm.items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <PantryItemRow item={item} />}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={vm.refreshing} onRefresh={vm.refresh} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.surface} />
          }
          ListEmptyComponent={<Text style={styles.empty}>{t.pantryEmpty}</Text>}
        />
      )}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('AddPantryItem')}
        accessibilityLabel={t.addItemTitle}
      >
        <Ionicons name="add" size={28} color={colors.onPrimary} />
      </TouchableOpacity>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  container: { flex: 1, backgroundColor: c.background, paddingHorizontal: 16 },
  header: { fontSize: 28, fontWeight: '800', color: c.text, marginTop: 16 },
  subtitle: { fontSize: 14, color: c.textMuted, marginTop: 2, marginBottom: 12 },
  loader: { marginTop: 60 },
  list: { paddingBottom: 90 },
  empty: { textAlign: 'center', color: c.textMuted, marginTop: 40 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
}));
