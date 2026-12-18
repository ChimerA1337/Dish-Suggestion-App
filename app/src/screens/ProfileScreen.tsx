import React from 'react';
import {
  Alert,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { makeStyles, useTheme } from '../theme';
import { AllergyNote, ChipGroup, Slider } from '../components';
import { ALLERGIES, CUISINES, DIETARY, DISLIKES } from '../models/preferences';
import { TRANSPORT_MODES } from '../models/transport';
import { THEME_LABELS, THEME_PREFERENCES, TRANSPORT_LABELS } from '../models/types';
import { formatSek } from '../utils';
import { useProfileViewModel } from '../viewmodels';

export function ProfileScreen() {
  const styles = useStyles();
  const vm = useProfileViewModel();
  const { user, prefs, loading } = vm;
  const { preference, setPreference } = useTheme();

  if (loading || !user || !prefs) {
    return (
      <View style={styles.container}>
        <Text style={styles.header}>Profil</Text>
        <Text style={styles.loadingText}>Laddar…</Text>
      </View>
    );
  }

  const save = async () => {
    const result = await vm.save();
    Alert.alert(result.title, result.message);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.header}>Profil</Text>
      <Text style={styles.name}>{user.name}</Text>
      <Text style={styles.location}>{user.location.address}</Text>

      <Text style={styles.sectionTitle}>Budget per mål</Text>
      <Slider
        min={20}
        max={200}
        step={5}
        value={prefs.budgetPerMealSek}
        onChange={vm.setBudget}
        format={(v) => formatSek(v)}
      />

      <Text style={styles.sectionTitle}>Hushållsstorlek</Text>
      <Slider
        min={1}
        max={8}
        step={1}
        value={user.householdSize}
        onChange={vm.setHouseholdSize}
        format={(v) => `${v} ${v === 1 ? 'person' : 'personer'}`}
      />

      <Text style={styles.sectionTitle}>Transport (välj flera)</Text>
      <ChipGroup
        options={TRANSPORT_MODES}
        selected={user.transportModes}
        onPress={vm.toggleTransport}
        label={(t) => TRANSPORT_LABELS[t]}
      />

      <Text style={styles.sectionTitle}>Tema</Text>
      <ChipGroup
        options={THEME_PREFERENCES}
        selected={[preference]}
        onPress={setPreference}
        label={(t) => THEME_LABELS[t]}
      />

      <Text style={styles.sectionTitle}>Favoritkök</Text>
      <ChipGroup options={CUISINES} selected={prefs.cuisines} onPress={vm.toggleCuisine} />

      <Text style={styles.sectionTitle}>Ogillar</Text>
      <ChipGroup options={DISLIKES} selected={prefs.dislikes} onPress={vm.toggleDislike} />

      <Text style={styles.sectionTitle}>Allergier</Text>
      <AllergyNote />
      <ChipGroup options={ALLERGIES} selected={prefs.allergies} onPress={vm.toggleAllergy} />

      <Text style={styles.sectionTitle}>Kosthållning</Text>
      <ChipGroup options={DIETARY} selected={prefs.dietary} onPress={vm.toggleDietary} />

      <TouchableOpacity style={styles.saveButton} onPress={save}>
        <Text style={styles.saveButtonText}>Spara</Text>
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
