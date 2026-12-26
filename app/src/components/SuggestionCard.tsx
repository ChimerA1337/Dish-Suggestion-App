import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { makeStyles, useTheme } from '../theme';
import { localizeRecipe, useI18n } from '../i18n';
import { Suggestion } from '../models/types';
import { formatSek } from '../utils';
import { PriceTag } from './PriceTag';
import { RennetNote } from './RennetNote';

interface Props {
  suggestion: Suggestion;
  onShowRecipe: () => void;
  onAddToShoppingList: () => void;
}

export function SuggestionCard({ suggestion, onShowRecipe, onAddToShoppingList }: Props) {
  const { t, language } = useI18n();
  const styles = useStyles();
  const { colors } = useTheme();
  const { recipe, expiringSoonCount, missingIngredients } = suggestion;
  const text = localizeRecipe(recipe, language);
  return (
    <View style={styles.card}>
      <View style={[styles.imagePlaceholder, { backgroundColor: recipe.imageColor }]}>
        <Ionicons name="restaurant" size={40} color="#ffffffcc" />
        <View style={styles.timeChip}>
          <Ionicons name="time-outline" size={13} color="#fff" />
          <Text style={styles.timeText}>{t.minutes(recipe.timeMinutes)}</Text>
        </View>
      </View>

      <View style={styles.body}>
        <Text style={styles.title}>{text.title}</Text>
        <Text style={styles.description} numberOfLines={2}>
          {text.description}
        </Text>

        <View style={styles.metaRow}>
          <PriceTag amountSek={suggestion.costPerServingSek} label={t.perPortion} emphasize />
          <Text style={styles.totalText}>{t.total(t.approx(formatSek(suggestion.totalCostSek, language)))}</Text>
        </View>

        <View style={styles.metaRow}>
          <Ionicons name="navigate-outline" size={15} color={colors.textSecondary} />
          <Text style={styles.metaText}>
            {suggestion.store.name} · {t.travel(suggestion.travelMinutes, [suggestion.travelMode])}
          </Text>
        </View>

        {expiringSoonCount > 0 && (
          <View style={styles.expiringBadge}>
            <Ionicons name="alert-circle-outline" size={14} color={colors.danger} />
            <Text style={styles.expiringText}>
              {t.expiringSoon(expiringSoonCount)}
            </Text>
          </View>
        )}

        {missingIngredients.length > 0 && (
          <View style={styles.missingContainer}>
            <Text style={styles.missingLabel}>{t.missingAtHome}</Text>
            <View style={styles.chipRow}>
              {missingIngredients.slice(0, 4).map((ingredient) => {
                const { name, amount, unit } = text.ingredient(ingredient);
                return (
                  <View key={ingredient.name} style={styles.chip}>
                    <Text style={styles.chipText}>{t.missingItem(name, amount, unit)}</Text>
                  </View>
                );
              })}
              {missingIngredients.length > 4 && (
                <View style={styles.chip}>
                  <Text style={styles.chipText}>+{missingIngredients.length - 4}</Text>
                </View>
              )}
            </View>
          </View>
        )}

        {suggestion.rennetCheeses.map((cheese) => (
          <RennetNote key={cheese} cheese={cheese} />
        ))}

        <View style={styles.buttonRow}>
          <TouchableOpacity style={[styles.button, styles.primaryButton]} onPress={onShowRecipe}>
            <Text style={styles.primaryButtonText}>{t.seeRecipe}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.button, styles.secondaryButton]} onPress={onAddToShoppingList}>
            <Ionicons name="cart-outline" size={16} color={colors.onPrimaryTint} />
            <Text style={styles.secondaryButtonText}>{t.addToListShort}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  card: {
    backgroundColor: c.surface,
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  imagePlaceholder: {
    height: 130,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeChip: {
    position: 'absolute',
    right: 10,
    top: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#00000066',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  timeText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  body: { padding: 14 },
  title: { fontSize: 18, fontWeight: '700', color: c.text },
  description: { fontSize: 13, color: c.textSecondary, marginTop: 4 },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
    flexWrap: 'wrap',
  },
  totalText: { fontSize: 13, color: c.textSecondary },
  metaText: { fontSize: 13, color: c.textSecondary },
  expiringBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
    backgroundColor: c.dangerTint,
    alignSelf: 'flex-start',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  expiringText: { color: c.danger, fontSize: 12, fontWeight: '700' },
  missingContainer: { marginTop: 8 },
  missingLabel: { fontSize: 12, color: c.textMuted, marginBottom: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { backgroundColor: c.subtle, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  chipText: { fontSize: 12, color: c.textSecondary },
  buttonRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    paddingVertical: 10,
  },
  primaryButton: { backgroundColor: c.primary },
  primaryButtonText: { color: c.onPrimary, fontWeight: '700', fontSize: 14 },
  secondaryButton: { backgroundColor: c.primaryTint, borderWidth: 1, borderColor: c.accent },
  secondaryButtonText: { color: c.onPrimaryTint, fontWeight: '700', fontSize: 14 },
}));
