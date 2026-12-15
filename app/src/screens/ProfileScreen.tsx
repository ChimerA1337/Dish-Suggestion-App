import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { getPreferences, getUser, updatePreferences, updateUser } from '../api/client';
import { Slider } from '../components';
import { Preference, TRANSPORT_LABELS, TransportMode, User } from '../types';
import { formatSek } from '../utils';

const TRANSPORTS: TransportMode[] = ['gang', 'cykel', 'kollektivtrafik', 'bil'];

function SummaryChips({ label, values }: { label: string; values: string[] }) {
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
  const [user, setUser] = useState<User | null>(null);
  const [prefs, setPrefs] = useState<Preference | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [u, p] = await Promise.all([getUser(), getPreferences()]);
    setUser(u);
    setPrefs(p);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading || !user || !prefs) {
    return (
      <View style={styles.container}>
        <Text style={styles.header}>Profil</Text>
        <Text style={styles.loadingText}>Laddar…</Text>
      </View>
    );
  }

  const save = async () => {
    await updatePreferences({ budgetPerMealSek: prefs.budgetPerMealSek });
    await updateUser({ transportMode: user.transportMode, householdSize: user.householdSize });
    Alert.alert('Sparat', 'Dina inställningar har sparats.');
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
        onChange={(v) => setPrefs({ ...prefs, budgetPerMealSek: v })}
        format={(v) => formatSek(v)}
      />

      <Text style={styles.sectionTitle}>Hushållsstorlek</Text>
      <Slider
        min={1}
        max={8}
        step={1}
        value={user.householdSize}
        onChange={(v) => setUser({ ...user, householdSize: v })}
        format={(v) => `${v} ${v === 1 ? 'person' : 'personer'}`}
      />

      <Text style={styles.sectionTitle}>Transportläge</Text>
      <View style={styles.chipWrap}>
        {TRANSPORTS.map((t) => (
          <TouchableOpacity
            key={t}
            style={[styles.chip, user.transportMode === t && styles.chipSelected]}
            onPress={() => setUser({ ...user, transportMode: t })}
          >
            <Text style={[styles.chipText, user.transportMode === t && styles.chipTextSelected]}>
              {TRANSPORT_LABELS[t]}
            </Text>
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fafafa' },
  content: { padding: 20, paddingBottom: 48 },
  header: { fontSize: 28, fontWeight: '800', color: '#222', marginTop: 8 },
  name: { fontSize: 18, fontWeight: '700', color: '#2e7d32', marginTop: 4 },
  location: { fontSize: 13, color: '#777', marginBottom: 8 },
  loadingText: { marginTop: 20, color: '#777' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#333', marginTop: 24, marginBottom: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1.5,
    borderColor: '#bbb',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  chipSelected: { backgroundColor: '#2e7d32', borderColor: '#2e7d32' },
  chipText: { fontSize: 13, color: '#333', fontWeight: '600' },
  chipTextSelected: { color: '#fff' },
  summaryBlock: { marginBottom: 10 },
  summaryLabel: { fontSize: 13, color: '#777', marginBottom: 6 },
  summaryChip: { backgroundColor: '#e8f5e9', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 4 },
  summaryChipText: { fontSize: 13, color: '#1b5e20', fontWeight: '600' },
  saveButton: {
    backgroundColor: '#2e7d32',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 28,
  },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
