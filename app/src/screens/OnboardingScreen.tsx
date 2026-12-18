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
import { AllergyNote, ChipGroup } from '../components';
import { ALLERGIES, CUISINES, DIETARY, DISLIKES } from '../models/preferences';
import { TRANSPORT_MODES } from '../models/transport';
import { TRANSPORT_LABELS } from '../models/types';
import { BUDGETS, STEP_COUNT, useOnboardingViewModel } from '../viewmodels';

interface Props {
  onDone: () => void;
}

export function OnboardingScreen({ onDone }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const vm = useOnboardingViewModel(onDone);
  const { step } = vm;

  const renderStep = () => {
    switch (step) {
      case 0:
        return <ChipGroup options={CUISINES} selected={vm.cuisines} onPress={vm.toggleCuisine} />;
      case 1:
        return <ChipGroup options={DISLIKES} selected={vm.dislikes} onPress={vm.toggleDislike} />;
      case 2:
        return (
          <>
            <AllergyNote />
            <ChipGroup options={ALLERGIES} selected={vm.allergies} onPress={vm.toggleAllergy} />
          </>
        );
      case 3:
        return <ChipGroup options={DIETARY} selected={vm.dietary} onPress={vm.toggleDietary} />;
      case 4:
        return (
          <ChipGroup
            options={BUDGETS}
            selected={[vm.budget]}
            onPress={vm.setBudget}
            label={(b) => `${b} kr / mål`}
          />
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
          <ChipGroup
            options={TRANSPORT_MODES}
            selected={vm.transportModes}
            onPress={vm.toggleTransport}
            label={(t) => TRANSPORT_LABELS[t]}
          />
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
      <View style={styles.answers}>{renderStep()}</View>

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
  answers: { marginBottom: 24 },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: 24 },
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
