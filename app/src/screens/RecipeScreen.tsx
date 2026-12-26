import { Ionicons } from "@expo/vector-icons";
import { RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { makeStyles, useTheme } from "../theme";
import { capitalize, localizeRecipe, useI18n, violationText } from "../i18n";
import {
  AllergyNote,
  CheckFailed,
  PriceTag,
  RennetNote,
  WarningTag,
} from "../components";
import { RootStackParamList } from "../navigation";
import { isUnrecognised } from "../models/violations";
import { useRecipeViewModel } from "../viewmodels";

type Props = {
  route: RouteProp<RootStackParamList, "Recipe">;
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export function RecipeScreen({ route, navigation }: Props) {
  const { t, language } = useI18n();
  const styles = useStyles();
  const { colors } = useTheme();
  const {
    recipe,
    hasAllergies,
    violations,
    rennetCheeses,
    haveHome,
    toggleHaveHome,
    costPerServingSek,
    addMissingToShoppingList,
    checkFailed,
    reload,
  } = useRecipeViewModel(route.params.recipeId);

  if (checkFailed) {
    return (
      <View style={styles.container}>
        <CheckFailed onRetry={reload} />
      </View>
    );
  }

  if (!recipe) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  const text = localizeRecipe(recipe, language);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View
        style={[
          styles.imagePlaceholder,
          { backgroundColor: recipe.imageColor },
        ]}
      >
        <Ionicons name="restaurant" size={56} color="#ffffffcc" />
      </View>

      <Text style={styles.title}>{text.title}</Text>
      <Text style={styles.description}>{text.description}</Text>
      {rennetCheeses.map((cheese) => (
        <RennetNote key={cheese} cheese={cheese} />
      ))}
      {violations.map((v) => {
        // A recipe without ingredients has none to name.
        const names = v.ingredients
          .filter(Boolean)
          .map(text.ingredientName)
          .join(", ");
        return (
          <WarningTag
            key={v.restriction}
            text={
              names ? `${violationText(t, v)}: ${names}` : violationText(t, v)
            }
          />
        );
      })}

      <View style={styles.metaRow}>
        <View style={styles.metaChip}>
          <Ionicons
            name="time-outline"
            size={15}
            color={colors.textSecondary}
          />
          <Text style={styles.metaText}>{t.minutes(recipe.timeMinutes)}</Text>
        </View>
        <View style={styles.metaChip}>
          <Ionicons
            name="people-outline"
            size={15}
            color={colors.textSecondary}
          />
          <Text style={styles.metaText}>{t.portions(recipe.servings)}</Text>
        </View>
        <View style={styles.metaChip}>
          <Ionicons
            name="speedometer-outline"
            size={15}
            color={colors.textSecondary}
          />
          <Text style={styles.metaText}>
            {capitalize(t.difficulty[recipe.difficulty])}
          </Text>
        </View>
      </View>

      <PriceTag
        amountSek={costPerServingSek}
        label={t.perPortionEstimate}
        emphasize
      />

      <Text style={styles.sectionTitle}>{t.ingredients}</Text>
      {hasAllergies && <AllergyNote />}
      {recipe.ingredients.map((ing, idx) => {
        const line = [
          text.ingredient(ing).amount,
          text.ingredient(ing).unit,
          text.ingredient(ing).name,
        ]
          .filter(Boolean)
          .join(" ");
        const warnings = violations
          .filter((v) => v.ingredients.includes(ing.name))
          .map((v) =>
            violationText(t, {
              ...v,
              uncertain: isUnrecognised(v.restriction, ing.name),
            }),
          );
        return (
          <TouchableOpacity
            key={`${ing.name}-${idx}`}
            style={styles.ingredientRow}
            onPress={() => toggleHaveHome(idx)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: !!haveHome[idx] }}
            accessibilityLabel={[
              line,
              ...warnings.map((w) => `${t.warningWord}: ${w}`),
            ].join(". ")}
          >
            <View
              style={[styles.checkbox, haveHome[idx] && styles.checkboxChecked]}
            >
              {haveHome[idx] && (
                <Ionicons name="checkmark" size={16} color={colors.onPrimary} />
              )}
            </View>
            <View style={styles.ingredientInfo}>
              <Text
                style={[
                  styles.ingredientText,
                  haveHome[idx] && styles.ingredientTextHave,
                ]}
              >
                {line}
              </Text>
              {warnings.map((w) => (
                <WarningTag key={w} text={w} />
              ))}
            </View>
            <Text style={styles.haveLabel}>
              {haveHome[idx] ? t.haveAtHome : ""}
            </Text>
          </TouchableOpacity>
        );
      })}

      <Text style={styles.sectionTitle}>{t.method}</Text>
      {text.instructions.map((step, idx) => (
        <View key={idx} style={styles.stepRow}>
          <View style={styles.stepNumber}>
            <Text style={styles.stepNumberText}>{idx + 1}</Text>
          </View>
          <Text style={styles.stepText}>{step}</Text>
        </View>
      ))}

      {recipe.nutrition && (
        <>
          <Text style={styles.sectionTitle}>{t.nutrition}</Text>
          <View style={styles.nutritionRow}>
            <Text style={styles.nutritionText}>
              {t.kcal(recipe.nutrition.kcalPerServing)}
            </Text>
            <Text style={styles.nutritionText}>
              {t.protein(recipe.nutrition.proteinG)}
            </Text>
            <Text style={styles.nutritionText}>
              {t.carbs(recipe.nutrition.carbsG)}
            </Text>
            <Text style={styles.nutritionText}>
              {t.fat(recipe.nutrition.fatG)}
            </Text>
          </View>
        </>
      )}

      <TouchableOpacity
        style={styles.addButton}
        onPress={async () => {
          const count = await addMissingToShoppingList();
          Alert.alert(t.shoppingList, t.addedToList(count), [
            { text: t.ok, style: "cancel", onPress: () => navigation.goBack() },
            {
              text: t.showList,
              onPress: () => navigation.replace("ShoppingList"),
            },
          ]);
        }}
      >
        <Ionicons name="cart-outline" size={18} color={colors.onPrimary} />
        <Text style={styles.addButtonText}>{t.addToList}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const useStyles = makeStyles((c) => ({
  container: { flex: 1, backgroundColor: c.surface },
  content: { padding: 20, paddingBottom: 40 },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center" },
  imagePlaceholder: {
    height: 160,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  title: { fontSize: 24, fontWeight: "800", color: c.text, marginTop: 16 },
  description: { fontSize: 14, color: c.textSecondary, marginTop: 6 },
  metaRow: { flexDirection: "row", gap: 8, marginTop: 12, flexWrap: "wrap" },
  metaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: c.subtle,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  metaText: { fontSize: 13, color: c.textSecondary, fontWeight: "600" },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: c.text,
    marginTop: 24,
    marginBottom: 10,
  },
  ingredientRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 9,
    minHeight: 44,
    borderBottomWidth: 1,
    borderBottomColor: c.subtle,
    gap: 10,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: c.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: { backgroundColor: c.primary },
  ingredientInfo: { flex: 1 },
  ingredientText: { fontSize: 15, color: c.text },
  ingredientTextHave: {
    color: c.textMuted,
    textDecorationLine: "line-through",
  },
  haveLabel: { fontSize: 11, color: c.accent, fontWeight: "700" },
  stepRow: { flexDirection: "row", gap: 12, marginBottom: 12 },
  stepNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: c.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumberText: { color: c.onPrimary, fontWeight: "800", fontSize: 13 },
  stepText: { flex: 1, fontSize: 14, color: c.text, lineHeight: 20 },
  nutritionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  nutritionText: {
    fontSize: 13,
    color: c.textSecondary,
    backgroundColor: c.subtle,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: c.primary,
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 28,
  },
  addButtonText: { color: c.onPrimary, fontSize: 16, fontWeight: "700" },
}));
