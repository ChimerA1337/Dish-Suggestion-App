import { Ionicons } from '@expo/vector-icons';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { ActivityIndicator, Alert, FlatList, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { localizeRecipe, useI18n } from '../i18n';
import { FirstRunTip } from '../components';
import { PANTRY_CATEGORIES } from '../models/pantry';
import { formatDate } from '../utils';
import { RootStackParamList } from '../navigation';
import { makeStyles, useTheme } from '../theme';
import { ShoppingRow, useShoppingListViewModel } from '../viewmodels';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export function ShoppingListScreen({ navigation }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, language } = useI18n();
  const vm = useShoppingListViewModel();
  const rowOf = (id: string) => vm.rows.find((r) => r.item.id === id);

  /** "Mjölk 2 dl" / "2 dl milk"; typed items as typed. */
  const label = ({ item, recipes }: ShoppingRow) => {
    if (item.amount === undefined) return item.name;
    const ingredient = { name: item.name, amount: item.amount, unit: item.unit ?? '', estimatedPriceSek: 0 };
    const translated = recipes[0] ? localizeRecipe(recipes[0], language).ingredient(ingredient) : ingredient;
    return t.missingItem(
      // Only a bare count ("3 eggs") makes the ingredient itself plural.
      translated.unit ? translated.name : t.counted(translated.name, item.amount),
      String(translated.amount),
      t.counted(translated.unit, item.amount),
    );
  };

  const renderRow = ({ item: row }: { item: ShoppingRow }) => {
    const { item, recipes } = row;
    const text = label(row);
    return (
      <View style={styles.row}>
        <TouchableOpacity
          style={styles.tick}
          onPress={() => vm.toggle(item)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: item.checked }}
        >
          <View style={[styles.checkbox, item.checked && styles.checkboxChecked]}>
            {item.checked && <Ionicons name="checkmark" size={20} color={colors.onPrimary} />}
          </View>
          <View style={styles.info}>
            <Text style={[styles.name, item.checked && styles.nameChecked]}>{text}</Text>
            {recipes.length > 0 && (
              <Text style={styles.recipes}>
                {recipes.map((r) => localizeRecipe(r, language).title).join(', ')}
              </Text>
            )}
          </View>
        </TouchableOpacity>
        <TouchableOpacity style={styles.remove} onPress={() => vm.remove(item)} accessibilityLabel={t.removeItem(text)}>
          <Ionicons name="close" size={22} color={colors.textMuted} />
        </TouchableOpacity>
      </View>
    );
  };

  if (vm.loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={colors.accent} style={styles.loader} />
      </View>
    );
  }

  const save = async () => {
    const { ok } = await vm.saveToPantry();
    if (!ok && vm.review) Alert.alert(t.moveToPantry, t.pantrySaveFailed);
  };

  if (vm.review) {
    return (
      <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.reviewTitle}>{t.moveToPantry}</Text>
        <Text style={styles.recipes}>{t.reviewPantryIntro}</Text>
        {vm.review.map((draft) => (
          <View key={draft.item.id} style={styles.reviewItem}>
            <Text style={styles.name}>{rowOf(draft.item.id) ? label(rowOf(draft.item.id)!) : draft.item.name}</Text>
            <View style={styles.chips}>
              {PANTRY_CATEGORIES.map((c) => (
                <TouchableOpacity
                  key={c}
                  style={[styles.chip, draft.category === c && styles.chipSelected]}
                  onPress={() => vm.chooseCategory(draft.item.id, c)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: draft.category === c }}
                >
                  <Text style={[styles.chipText, draft.category === c && styles.chipTextSelected]}>{t.categories[c]}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={draft.expiresAt ? styles.recipes : styles.needsCategory}>
              {draft.expiresAt ? t.suggestedDate(formatDate(draft.expiresAt, language)) : t.pantryChooseCategory}
            </Text>
          </View>
        ))}
        <TouchableOpacity
          style={[styles.browse, (!vm.canSavePantry || vm.saving) && styles.disabled]}
          onPress={save}
          disabled={!vm.canSavePantry || vm.saving}
          accessibilityRole="button"
        >
          <Text style={styles.addButtonText}>{vm.saving ? t.saving : t.saveToPantry(vm.review.length)}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.clear} onPress={vm.cancelPantryReview} disabled={vm.saving}>
          <Text style={styles.link}>{t.cancel}</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  return (
    <View style={styles.container}>
      <FirstRunTip tip="tipList" />
      <View style={styles.addRow}>
        <TextInput
          style={styles.input}
          value={vm.draft}
          onChangeText={vm.setDraft}
          onSubmitEditing={vm.add}
          submitBehavior="submit"
          returnKeyType="done"
          placeholder={t.typeItem}
          placeholderTextColor={colors.textMuted}
        />
        <TouchableOpacity style={styles.addButton} onPress={vm.add}>
          <Text style={styles.addButtonText}>{t.add}</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={vm.rows}
        keyExtractor={(row) => row.item.id}
        renderItem={renderRow}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View>
            <Text style={styles.empty}>{t.listEmpty}</Text>
            <TouchableOpacity
              style={styles.browse}
              onPress={() => navigation.navigate('Tabs', { screen: 'Recept' })}
            >
              <Text style={styles.addButtonText}>{t.browseRecipes}</Text>
            </TouchableOpacity>
          </View>
        }
      />

      {/* At the bottom, within reach of the thumb. */}
      {vm.removed && (
        <View style={styles.bar}>
          <Text style={styles.barText}>{t.removed(label(vm.removed))}</Text>
          <TouchableOpacity style={styles.barButton} onPress={vm.undo}>
            <Text style={styles.link}>{t.undo}</Text>
          </TouchableOpacity>
        </View>
      )}
      {vm.hasChecked && (
        <TouchableOpacity style={styles.clear} onPress={vm.startPantryReview} accessibilityRole="button">
          <Text style={styles.link}>{t.moveToPantry}</Text>
        </TouchableOpacity>
      )}
      {vm.hasChecked && (
        <TouchableOpacity style={styles.clear} onPress={vm.clearChecked}>
          <Text style={styles.link}>{t.clearChecked}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  container: { flex: 1, backgroundColor: c.background, padding: 16 },
  loader: { marginTop: 60 },
  addRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  input: {
    flex: 1,
    minHeight: 48,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.borderSubtle,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    color: c.text,
  },
  addButton: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: c.primary,
  },
  addButtonText: { color: c.onPrimary, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  list: { paddingBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface, borderRadius: 12, marginBottom: 8 },
  tick: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, padding: 12 },
  checkbox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: c.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: { backgroundColor: c.primary },
  info: { flex: 1 },
  name: { fontSize: 17, fontWeight: '600', color: c.text },
  nameChecked: { color: c.textMuted, textDecorationLine: 'line-through' },
  recipes: { fontSize: 13, color: c.textMuted, marginTop: 2 },
  remove: { width: 48, minHeight: 60, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: c.textMuted, fontSize: 15, marginTop: 40 },
  browse: {
    alignSelf: 'center',
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 24,
    marginTop: 16,
    borderRadius: 12,
    backgroundColor: c.primary,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.subtle,
    borderRadius: 10,
    paddingLeft: 12,
    marginTop: 8,
  },
  barText: { flex: 1, color: c.text, fontSize: 14 },
  barButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 },
  clear: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  link: { color: c.accent, fontSize: 15, fontWeight: '700' },
  reviewTitle: { fontSize: 22, fontWeight: '800', color: c.text, marginBottom: 6 },
  reviewItem: { backgroundColor: c.surface, borderRadius: 12, padding: 12, marginTop: 10, gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: c.border,
    borderRadius: 18,
    paddingHorizontal: 12,
    backgroundColor: c.surface,
  },
  chipSelected: { backgroundColor: c.primary, borderColor: c.primary },
  chipText: { fontSize: 13, color: c.text, fontWeight: '600' },
  chipTextSelected: { color: c.onPrimary },
  needsCategory: { fontSize: 13, fontWeight: '700', color: c.danger },
  disabled: { opacity: 0.5 },
}));
