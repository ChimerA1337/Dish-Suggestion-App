import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Alert,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { makeStyles, useTheme } from '../theme';
import { AllergyNote } from '../components';
import { TRANSPORT_MODES } from '../models/transport';
import { TRANSPORT_LABELS } from '../models/types';
import {
  ALLERGIES,
  BUDGETS,
  CUISINES,
  DIETARY,
  DISLIKES,
  STEP_COUNT,
  useOnboardingViewModel,
} from '../viewmodels';

interface Props {
  onDone: () => void;
}

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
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
  const styles = useStyles();
  const { colors } = useTheme();
  const vm = useOnboardingViewModel(onDone);
  const { step } = vm;

  const renderStep = () => {
    switch (step) {
      case 0:
        return (
          <View style={styles.chipWrap}>
            {CUISINES.map((c) => (
              <Chip key={c} label={c} selected={vm.cuisines.includes(c)} onPress={() => vm.toggleCuisine(c)} />
            ))}
          </View>
        );
      case 1:
        return (
          <View style={styles.chipWrap}>
            {DISLIKES.map((d) => (
              <Chip key={d} label={d} selected={vm.dislikes.includes(d)} onPress={() => vm.toggleDislike(d)} />
            ))}
          </View>
        );
      case 2:
        return (
          <>
            <AllergyNote />
            <View style={styles.chipWrap}>
              {ALLERGIES.map((a) => (
                <Chip key={a} label={a} selected={vm.allergies.includes(a)} onPress={() => vm.toggleAllergy(a)} />
              ))}
            </View>
          </>
        );
      case 3:
        return (
          <View style={styles.chipWrap}>
            {DIETARY.map((d) => (
              <Chip key={d} label={d} selected={vm.dietary.includes(d)} onPress={() => vm.toggleDietary(d)} />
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
                selected={vm.budget === b}
                onPress={() => vm.setBudget(b)}
              />
            ))}
          </View>
        );
      case 5:
        return (
          <View style={styles.stepperRow}>
            <TouchableOpacity
              style={styles.stepperButton}
              onPress={() => vm.setHouseholdSize(vm.householdSize - 1)}
              accessibilityLabel="Färre personer"
            >
              <Ionicons name="remove" size={22} color={colors.accent} />
            </TouchableOpacity>
            <Text style={styles.stepperValue}>
              {vm.householdSize} {vm.householdSize === 1 ? 'person' : 'personer'}
            </Text>
            <TouchableOpacity
              style={styles.stepperButton}
              onPress={() => vm.setHouseholdSize(vm.householdSize + 1)}
              accessibilityLabel="Fler personer"
            >
              <Ionicons name="add" size={22} color={colors.accent} />
            </TouchableOpacity>
          </View>
        );
      case 6:
        return (
          <View style={styles.chipWrap}>
            {TRANSPORT_MODES.map((t) => (
              <Chip
                key={t}
                label={TRANSPORT_LABELS[t]}
                selected={vm.transportModes.includes(t)}
                onPress={() => vm.toggleTransport(t)}
              />
            ))}
          </View>
        );
      default:
        return null;
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.progress}>
        Steg {step + 1} av {STEP_COUNT}
      </Text>
      <View style={styles.progressBar}>
        <View style={[styles.progressFill, { width: `${((step + 1) / STEP_COUNT) * 100}%` }]} />
      </View>
      <Text style={styles.title}>Välkommen till Dish Suggestion App</Text>
      <Text style={styles.subtitle}>Svara på några frågor så hittar vi rätt middag åt dig.</Text>
      <Text style={styles.question}>{vm.question}</Text>
      {renderStep()}

      <View style={styles.navRow}>
        {step > 0 ? (
          <TouchableOpacity style={styles.backButton} onPress={vm.back}>
            <Text style={styles.backText}>Tillbaka</Text>
          </TouchableOpacity>
        ) : (
          <View />
        )}
        {!vm.isLastStep ? (
          <TouchableOpacity
            style={[styles.nextButton, !vm.canNext && styles.disabled]}
            disabled={!vm.canNext}
            onPress={vm.next}
          >
            <Text style={styles.nextText}>Nästa</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.nextButton}
            disabled={vm.saving}
            onPress={async () => {
              const result = await vm.finish();
              if (!result.ok) Alert.alert(result.message);
            }}
          >
            <Text style={styles.nextText}>{vm.saving ? 'Sparar…' : 'Klart!'}</Text>
          </TouchableOpacity>
        )}
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((c) => ({
  container: { flexGrow: 1, padding: 24, backgroundColor: c.background, justifyContent: 'center' },
  progress: { fontSize: 13, color: c.textMuted, marginBottom: 6 },
  progressBar: { height: 5, backgroundColor: c.borderSubtle, borderRadius: 3, marginBottom: 24 },
  progressFill: { height: 5, backgroundColor: c.accent, borderRadius: 3 },
  title: { fontSize: 26, fontWeight: '800', color: c.text },
  subtitle: { fontSize: 14, color: c.textSecondary, marginTop: 6, marginBottom: 20 },
  question: { fontSize: 18, fontWeight: '700', color: c.text, marginBottom: 14 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 24 },
  chip: {
    borderWidth: 1.5,
    borderColor: c.border,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 9,
    backgroundColor: c.surface,
  },
  chipSelected: { backgroundColor: c.primary, borderColor: c.primary },
  chipText: { fontSize: 14, color: c.text, fontWeight: '600' },
  chipTextSelected: { color: c.onPrimary },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: 24, marginBottom: 24 },
  stepperButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: c.accent,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface,
  },
  stepperValue: { fontSize: 22, fontWeight: '800', color: c.text },
  navRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  backButton: { paddingVertical: 14, paddingHorizontal: 20 },
  backText: { color: c.textSecondary, fontSize: 16, fontWeight: '600' },
  nextButton: { backgroundColor: c.primary, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 32 },
  nextText: { color: c.onPrimary, fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.4 },
}));
