import React from 'react';
import {
  Alert,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { makeStyles, useTheme } from '../theme';
import { LANGUAGE_HEADING, useI18n } from '../i18n';
import { AllergyNote, ChipGroup, LanguagePicker, Slider } from '../components';
import { ALLERGIES, CUISINES, DIETARY, DISLIKES } from '../models/preferences';
import { TRANSPORT_MODES } from '../models/transport';
import { THEME_PREFERENCES } from '../models/types';
import { formatSek } from '../utils';
import { useProfileViewModel } from '../viewmodels';

export function ProfileScreen() {
  const { t, language } = useI18n();
  const styles = useStyles();
  const vm = useProfileViewModel();
  const { user, prefs, loading } = vm;
  const { preference, setPreference } = useTheme();

  if (loading || !user || !prefs) {
    return (
      <View style={styles.container}>
        <Text style={styles.header}>{t.tabs.Profil}</Text>
        <Text style={styles.loadingText}>{t.loading}</Text>
      </View>
    );
  }

  const choice = (value: string) => t.choices[value] ?? value;

  const save = async () => {
    const result = await vm.save();
    Alert.alert(t[result.title], t[result.message]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.header}>{t.tabs.Profil}</Text>
      <Text style={styles.name}>{user.name}</Text>
      <Text style={styles.location}>{user.location.address}</Text>

      <Text style={styles.sectionTitle}>{t.budgetPerMeal}</Text>
      <Slider
        min={20}
        max={200}
        step={5}
        value={prefs.budgetPerMealSek}
        onChange={vm.setBudget}
        format={(v) => formatSek(v, language)}
      />

      <Text style={styles.sectionTitle}>{t.householdSize}</Text>
      <Slider
        min={1}
        max={8}
        step={1}
        value={user.householdSize}
        onChange={vm.setHouseholdSize}
        format={t.people}
      />

      <Text style={styles.sectionTitle}>{t.transportHeading}</Text>
      <ChipGroup
        options={TRANSPORT_MODES}
        selected={user.transportModes}
        onPress={vm.toggleTransport}
        label={(mode) => t.transportModes[mode]}
      />

      <Text style={styles.sectionTitle}>{t.theme}</Text>
      <ChipGroup
        options={THEME_PREFERENCES}
        selected={[preference]}
        onPress={setPreference}
        label={(theme) => t.themes[theme]}
      />

      <Text style={styles.sectionTitle}>{LANGUAGE_HEADING}</Text>
      <LanguagePicker />

      <Text style={styles.sectionTitle}>{t.cuisines}</Text>
      <ChipGroup options={CUISINES} selected={prefs.cuisines} onPress={vm.toggleCuisine} label={choice} />

      <Text style={styles.sectionTitle}>{t.dislikes}</Text>
      <ChipGroup options={DISLIKES} selected={prefs.dislikes} onPress={vm.toggleDislike} label={choice} />

      <Text style={styles.sectionTitle}>{t.allergies}</Text>
      <AllergyNote />
      <ChipGroup options={ALLERGIES} selected={prefs.allergies} onPress={vm.toggleAllergy} label={choice} />

      <Text style={styles.sectionTitle}>{t.diet}</Text>
      <ChipGroup options={DIETARY} selected={prefs.dietary} onPress={vm.toggleDietary} label={choice} />

      <TouchableOpacity style={styles.saveButton} onPress={save}>
        <Text style={styles.saveButtonText}>{t.save}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const useStyles = makeStyles((c) => ({
  container: { flex: 1, backgroundColor: c.background },
  content: { padding: 20, paddingBottom: 48 },
  header: { fontSize: 28, fontWeight: '800', color: c.text, marginTop: 8 },
  name: { fontSize: 18, fontWeight: '700', color: c.accent, marginTop: 4 },
  location: { fontSize: 13, color: c.textMuted, marginBottom: 8 },
  loadingText: { marginTop: 20, color: c.textMuted },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: c.text, marginTop: 24, marginBottom: 8 },
  saveButton: {
    backgroundColor: c.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 28,
  },
  saveButtonText: { color: c.onPrimary, fontSize: 16, fontWeight: '700' },
}));
