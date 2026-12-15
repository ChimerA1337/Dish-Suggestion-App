import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { completeOnboarding } from '../api/client';
import { Preference, TRANSPORT_LABELS, TransportMode } from '../types';

interface Props {
  onDone: () => void;
}

const CUISINES = ['Svenskt', 'Italienskt', 'Asiatiskt', 'Mexikanskt', 'Indiskt', 'Mellanöstern'];
const DISLIKES = ['Koriander', 'Chili', 'Fisk', 'Svamp', 'Lök', 'Paprika'];
const ALLERGIES = ['Gluten', 'Laktos', 'Nötter', 'Ägg', 'Skaldjur'];
const DIETARY = ['Vegetariskt', 'Veganskt', 'Glutenfritt', 'Laktosfritt', 'Inget särskilt'];
const BUDGETS = [30, 50, 75, 100, 150];
const TRANSPORTS: TransportMode[] = ['gang', 'cykel', 'kollektivtrafik', 'bil'];

const STEPS = [
  'Favoritkök',
  'Ogillar du',
  'Allergier',
  'Kosthållning',
  'Budget',
  'Hushåll',
  'Transport',
] as const;

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.chip, selected && styles.chipSelected]}
      onPress={onPress}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function OnboardingScreen({ onDone }: Props) {
  const [step, setStep] = useState(0);
  const [cuisines, setCuisines] = useState<string[]>(['Svenskt']);
  const [dislikes, setDislikes] = useState<string[]>([]);
  const [allergies, setAllergies] = useState<string[]>([]);
  const [dietary, setDietary] = useState<string[]>([]);
  const [budget, setBudget] = useState(75);
  const [householdSize, setHouseholdSize] = useState(2);
  const [transportMode, setTransportMode] = useState<TransportMode>('kollektivtrafik');
  const [saving, setSaving] = useState(false);

  const toggle = (list: string[], setList: (v: string[]) => void, value: string) =>
    setList(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  const finish = async () => {
    setSaving(true);
    const preferences: Preference = { cuisines, dislikes, allergies, dietary, budgetPerMealSek: budget };
    await completeOnboarding({ preferences, householdSize, transportMode });
    setSaving(false);
    onDone();
  };

  const canNext =
    step < STEPS.length - 1 &&
    (step !== 0 || cuisines.length > 0);

  const renderStep = () => {
    switch (step) {
      case 0:
        return (
          <View style={styles.chipWrap}>
            {CUISINES.map((c) => (
              <Chip key={c} label={c} selected={cuisines.includes(c)} onPress={() => toggle(cuisines, setCuisines, c)} />
            ))}
          </View>
        );
      case 1:
        return (
          <View style={styles.chipWrap}>
            {DISLIKES.map((d) => (
              <Chip key={d} label={d} selected={dislikes.includes(d)} onPress={() => toggle(dislikes, setDislikes, d)} />
            ))}
          </View>
        );
      case 2:
        return (
          <View style={styles.chipWrap}>
            {ALLERGIES.map((a) => (
              <Chip key={a} label={a} selected={allergies.includes(a)} onPress={() => toggle(allergies, setAllergies, a)} />
            ))}
          </View>
        );
      case 3:
        return (
          <View style={styles.chipWrap}>
            {DIETARY.map((d) => (
              <Chip key={d} label={d} selected={dietary.includes(d)} onPress={() => toggle(dietary, setDietary, d)} />
            ))}
          </View>
        );
      case 4:
        return (
          <View style={styles.chipWrap}>
            {BUDGETS.map((b) => (
              <Chip
                key={b}
                label={`${b} kr / mål`}
                selected={budget === b}
                onPress={() => setBudget(b)}
              />
            ))}
          </View>
        );
      case 5:
        return (
          <View style={styles.stepperRow}>
            <TouchableOpacity
              style={styles.stepperButton}
              onPress={() => setHouseholdSize(Math.max(1, householdSize - 1))}
            >
              <Ionicons name="remove" size={22} color="#2e7d32" />
            </TouchableOpacity>
            <Text style={styles.stepperValue}>
              {householdSize} {householdSize === 1 ? 'person' : 'personer'}
            </Text>
            <TouchableOpacity
              style={styles.stepperButton}
              onPress={() => setHouseholdSize(Math.min(8, householdSize + 1))}
            >
              <Ionicons name="add" size={22} color="#2e7d32" />
            </TouchableOpacity>
          </View>
        );
      case 6:
        return (
          <View style={styles.chipWrap}>
            {TRANSPORTS.map((t) => (
              <Chip
                key={t}
                label={TRANSPORT_LABELS[t]}
                selected={transportMode === t}
                onPress={() => setTransportMode(t)}
              />
            ))}
          </View>
        );
      default:
        return null;
    }
  };

  const questions = [
    'Vilka kök gillar du? (välj flera)',
    'Vad ogillar du? (valfritt)',
    'Har du några allergier?',
    'Har du någon kosthållning?',
    'Vad får en middag kosta per person?',
    'Hur många är ni i hushållet?',
    'Hur tar du dig till butiken?',
  ];

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.progress}>
        Steg {step + 1} av {STEPS.length}
      </Text>
      <View style={styles.progressBar}>
        <View style={[styles.progressFill, { width: `${((step + 1) / STEPS.length) * 100}%` }]} />
      </View>
      <Text style={styles.title}>Välkommen till Dish Suggestion App</Text>
      <Text style={styles.subtitle}>Svara på några frågor så hittar vi rätt middag åt dig.</Text>
      <Text style={styles.question}>{questions[step]}</Text>
      {renderStep()}

      <View style={styles.navRow}>
        {step > 0 ? (
          <TouchableOpacity style={styles.backButton} onPress={() => setStep(step - 1)}>
            <Text style={styles.backText}>Tillbaka</Text>
          </TouchableOpacity>
        ) : (
          <View />
        )}
        {step < STEPS.length - 1 ? (
          <TouchableOpacity
            style={[styles.nextButton, !canNext && styles.disabled]}
            disabled={!canNext}
            onPress={() => setStep(step + 1)}
          >
            <Text style={styles.nextText}>Nästa</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.nextButton}
            disabled={saving}
            onPress={() => {
              if (cuisines.length === 0) {
                Alert.alert('Välj minst ett kök');
                return;
              }
              finish();
            }}
          >
            <Text style={styles.nextText}>{saving ? 'Sparar…' : 'Klart!'}</Text>
          </TouchableOpacity>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, backgroundColor: '#fafafa', justifyContent: 'center' },
  progress: { fontSize: 13, color: '#888', marginBottom: 6 },
  progressBar: { height: 5, backgroundColor: '#e0e0e0', borderRadius: 3, marginBottom: 24 },
  progressFill: { height: 5, backgroundColor: '#2e7d32', borderRadius: 3 },
  title: { fontSize: 26, fontWeight: '800', color: '#222' },
  subtitle: { fontSize: 14, color: '#666', marginTop: 6, marginBottom: 20 },
  question: { fontSize: 18, fontWeight: '700', color: '#333', marginBottom: 14 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 24 },
  chip: {
    borderWidth: 1.5,
    borderColor: '#bbb',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 9,
    backgroundColor: '#fff',
  },
  chipSelected: { backgroundColor: '#2e7d32', borderColor: '#2e7d32' },
  chipText: { fontSize: 14, color: '#333', fontWeight: '600' },
  chipTextSelected: { color: '#fff' },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: 24, marginBottom: 24 },
  stepperButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#2e7d32',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  stepperValue: { fontSize: 22, fontWeight: '800', color: '#222' },
  navRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  backButton: { paddingVertical: 14, paddingHorizontal: 20 },
  backText: { color: '#666', fontSize: 16, fontWeight: '600' },
  nextButton: { backgroundColor: '#2e7d32', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 32 },
  nextText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.4 },
});
