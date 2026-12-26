import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import {
  Alert,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { RootStackParamList } from '../navigation';
import { makeStyles, useTheme } from '../theme';
import { LANGUAGE_HEADING, useI18n } from '../i18n';
import { AccountSection, AllergyNote, FirstRunTip, MilkNote, ChipGroup, LanguagePicker, Slider } from '../components';
import { ALLERGIES, CUISINES, DIETARY, DISLIKES } from '../models/preferences';
import { TRANSPORT_MODES } from '../models/transport';
import { THEME_PREFERENCES } from '../models/types';
import { formatSek } from '../utils';
import { ProfileSaveResult, useProfileViewModel } from '../viewmodels';

export function ProfileScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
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

  /** Only speaks up when a change was not stored. */
  const report = async (change: Promise<ProfileSaveResult>) => {
    const result = await change;
    if (!result.ok) Alert.alert(t[result.title], t[result.message]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.header}>{t.tabs.Profil}</Text>
      <FirstRunTip tip="tipProfile" />
      <Text style={styles.name}>{user.name}</Text>
      <Text style={styles.location}>{user.location.address}</Text>

      <Text style={styles.sectionTitle}>{t.budgetPerMeal}</Text>
      <Slider
        min={20}
        max={200}
        step={5}
        label={t.budgetPerMeal}
        value={prefs.budgetPerMealSek}
        onChange={vm.previewBudget}
        onRelease={(v) => report(vm.saveBudget(v))}
        format={(v) => formatSek(v, language)}
      />

      <Text style={styles.sectionTitle}>{t.householdSize}</Text>
      <Slider
        min={1}
        max={8}
        step={1}
        label={t.householdSize}
        value={user.householdSize}
        onChange={vm.previewHouseholdSize}
        onRelease={(v) => report(vm.saveHouseholdSize(v))}
        format={t.people}
      />

      <Text style={styles.sectionTitle}>{t.transportHeading}</Text>
      <ChipGroup
        options={TRANSPORT_MODES}
        selected={user.transportModes}
        onPress={(mode) => report(vm.toggleTransport(mode))}
        label={(mode) => t.transportModes[mode]}
      />

      <Text style={styles.sectionTitle}>{t.theme}</Text>
      <ChipGroup
        options={THEME_PREFERENCES}
        selected={[preference]}
        onPress={setPreference}
        label={(theme) => t.themes[theme]}
        accessibilityLabel={(theme) => `${t.theme}: ${t.themes[theme]}`}
      />

      <Text style={styles.sectionTitle}>{LANGUAGE_HEADING}</Text>
      <LanguagePicker />

      <Text style={styles.sectionTitle}>{t.cuisines}</Text>
      <ChipGroup options={CUISINES} selected={prefs.cuisines} onPress={(v) => report(vm.toggleCuisine(v))} label={choice} />

      <Text style={styles.sectionTitle}>{t.dislikes}</Text>
      <ChipGroup options={DISLIKES} selected={prefs.dislikes} onPress={(v) => report(vm.toggleDislike(v))} label={choice} />

      <Text style={styles.sectionTitle}>{t.allergies}</Text>
      <AllergyNote />
      <ChipGroup options={ALLERGIES} selected={prefs.allergies} onPress={(v) => report(vm.toggleAllergy(v))} label={choice} />
      <MilkNote />

      <Text style={styles.sectionTitle}>{t.diet}</Text>
      <ChipGroup options={DIETARY} selected={prefs.dietary} onPress={(v) => report(vm.toggleDietary(v))} label={choice} />
      <AccountSection onLogIn={() => navigation.navigate('Login')} />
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
}));
