import React from 'react';
import {
  Alert,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { makeStyles, useTheme } from '../theme';
import { Slider } from '../components';
import { TRANSPORT_MODES } from '../models/transport';
import { THEME_LABELS, THEME_PREFERENCES, TRANSPORT_LABELS } from '../models/types';
import { formatSek } from '../utils';
import { useProfileViewModel } from '../viewmodels';

function SummaryChips({ label, values }: { label: string; values: string[] }) {
  const styles = useStyles();
  if (values.length === 0) return null;
  return (
    <View style={styles.summaryBlock}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <View style={styles.chipWrap}>
        {values.map((v) => (
          <View key={v} style={styles.summaryChip}>
            <Text style={styles.summaryChipText}>{v}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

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
      <View style={styles.chipWrap}>
        {TRANSPORT_MODES.map((t) => (
          <TouchableOpacity
            key={t}
            style={[styles.chip, user.transportModes.includes(t) && styles.chipSelected]}
            onPress={() => vm.toggleTransport(t)}
          >
            <Text style={[styles.chipText, user.transportModes.includes(t) && styles.chipTextSelected]}>
              {TRANSPORT_LABELS[t]}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Tema</Text>
      <View style={styles.chipWrap}>
        {THEME_PREFERENCES.map((t) => (
          <TouchableOpacity
            key={t}
            style={[styles.chip, preference === t && styles.chipSelected]}
            onPress={() => setPreference(t)}
            accessibilityRole="button"
            accessibilityState={{ selected: preference === t }}
          >
            <Text style={[styles.chipText, preference === t && styles.chipTextSelected]}>{THEME_LABELS[t]}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Preferenser</Text>
      <SummaryChips label="Favoritkök" values={prefs.cuisines} />
      <SummaryChips label="Ogillar" values={prefs.dislikes} />
      <SummaryChips label="Allergier" values={prefs.allergies} />
      <SummaryChips label="Kosthållning" values={prefs.dietary} />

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
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1.5,
    borderColor: c.border,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: c.surface,
  },
  chipSelected: { backgroundColor: c.primary, borderColor: c.primary },
  chipText: { fontSize: 13, color: c.text, fontWeight: '600' },
  chipTextSelected: { color: c.onPrimary },
  summaryBlock: { marginBottom: 10 },
  summaryLabel: { fontSize: 13, color: c.textMuted, marginBottom: 6 },
  summaryChip: { backgroundColor: c.primaryTint, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 4 },
  summaryChipText: { fontSize: 13, color: c.onPrimaryTint, fontWeight: '600' },
  saveButton: {
    backgroundColor: c.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 28,
  },
  saveButtonText: { color: c.onPrimary, fontSize: 16, fontWeight: '700' },
}));
