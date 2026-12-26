import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { makeStyles, useTheme } from '../theme';
import { useI18n } from '../i18n';
import { ChipGroup } from '../components';
import { PANTRY_CATEGORIES, PANTRY_UNITS } from '../models/pantry';
import { RootStackParamList } from '../navigation';
import { formatDate, parseDate } from '../utils';
import { useAddPantryItemViewModel } from '../viewmodels';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

const CATEGORIES = PANTRY_CATEGORIES;
const UNITS = PANTRY_UNITS;

export function AddPantryItemScreen({ navigation }: Props) {
  const { t, language } = useI18n();
  const styles = useStyles();
  const { colors, scheme } = useTheme();
  const vm = useAddPantryItemViewModel();
  const { name, setName, quantity, setQuantity, unit, setUnit, category, changeCategory, shiftDays } = vm;
  // Camera state is platform glue and stays in the view.
  const [cameraMode, setCameraMode] = useState<null | 'barcode' | 'receipt'>(null);
  const [permission, requestPermission] = useCameraPermissions();
  // iOS shows the calendar in the page; Android opens a dialog of its own.
  const [calendarOpen, setCalendarOpen] = useState(false);

  const chooseDate = (current: string) => {
    if (Platform.OS !== 'android') {
      setCalendarOpen((open) => !open);
      return;
    }
    DateTimePickerAndroid.open({
      value: parseDate(current),
      mode: 'date',
      // Cancelling calls neither this nor anything else, so the date stays.
      onValueChange: (_, date) => vm.pickDate(date),
      positiveButton: { label: t.ok },
      negativeButton: { label: t.cancel },
    });
  };

  const openCamera = async (mode: 'barcode' | 'receipt') => {
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        Alert.alert(t.camera, t.cameraDenied);
        return;
      }
    }
    setCameraMode(mode);
  };

  const onBarcodeScanned = ({ data }: { data: string }) => {
    setCameraMode(null);
    vm.applyBarcode(data);
  };

  const save = async () => {
    const result = await vm.save();
    if (!result.ok) {
      if ('busy' in result) return;
      Alert.alert(t[result.title], t[result.message]);
      return;
    }
    navigation.goBack();
  };

  if (cameraMode) {
    return (
      <View style={styles.cameraContainer}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={
            cameraMode === 'barcode' ? { barcodeTypes: ['ean13', 'ean8', 'code128'] } : undefined
          }
          onBarcodeScanned={cameraMode === 'barcode' ? onBarcodeScanned : undefined}
        />
        <View style={styles.cameraOverlay}>
          <Text style={styles.cameraHint}>
            {cameraMode === 'barcode'
              ? t.aimBarcode
              : t.photographReceipt}
          </Text>
          <TouchableOpacity style={styles.closeCameraButton} onPress={() => setCameraMode(null)}>
            <Text style={styles.closeCameraText}>{t.close}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.header}>{t.addItemTitle}</Text>

      <View style={styles.cameraButtonsRow}>
        <TouchableOpacity style={styles.cameraButton} onPress={() => openCamera('barcode')} accessibilityRole="button">
          <Ionicons name="barcode-outline" size={20} color={colors.accent} />
          <Text style={styles.cameraButtonText}>{t.scanBarcode}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.cameraButton} onPress={() => openCamera('receipt')} accessibilityRole="button">
          <Ionicons name="receipt-outline" size={20} color={colors.accent} />
          <Text style={styles.cameraButtonText}>{t.snapReceipt}</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.label}>{t.name}</Text>
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        accessibilityLabel={t.name}
        placeholder={t.namePlaceholder}
        placeholderTextColor={colors.textMuted}
      />
      {vm.unknownBarcode && <Text style={styles.hint}>{t.unknownProduct(vm.unknownBarcode)}</Text>}

      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>{t.amount}</Text>
          <TextInput
            style={styles.input}
            value={quantity}
            onChangeText={setQuantity}
            keyboardType="decimal-pad"
            accessibilityLabel={t.amount}
            placeholder="1"
            placeholderTextColor={colors.textMuted}
          />
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.label}>{t.unit}</Text>
          <View style={styles.pickerRow}>
            {UNITS.slice(0, 4).map((u) => (
              <TouchableOpacity
                key={u}
                style={[styles.miniChip, unit === u && styles.miniChipSelected]}
                onPress={() => setUnit(u)}
                accessibilityRole="button"
                accessibilityState={{ selected: unit === u }}
              >
                <Text style={[styles.miniChipText, unit === u && styles.miniChipTextSelected]}>{t.units[u] ?? u}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.pickerRow}>
            {UNITS.slice(4).map((u) => (
              <TouchableOpacity
                key={u}
                style={[styles.miniChip, unit === u && styles.miniChipSelected]}
                onPress={() => setUnit(u)}
                accessibilityRole="button"
                accessibilityState={{ selected: unit === u }}
              >
                <Text style={[styles.miniChipText, unit === u && styles.miniChipTextSelected]}>{t.units[u] ?? u}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>

      <Text style={styles.label}>{t.category}</Text>
      <View style={styles.chipWrap}>
        <ChipGroup
          options={CATEGORIES}
          selected={category ? [category] : []}
          onPress={changeCategory}
          label={(c) => t.categories[c]}
        />
      </View>

      {vm.categorySuggested && <Text style={styles.hint}>{t.categorySuggested}</Text>}

      {category && vm.expiresAt && vm.smartDefaultDays ? (
        <>
          <Text style={styles.label}>{t.expiryDate}</Text>
          <View style={styles.dateBox}>
            <TouchableOpacity
              style={styles.dateValueRow}
              accessibilityRole="button"
              accessibilityLabel={`${t.expiryDate}: ${formatDate(vm.expiresAt, language)}`}
              accessibilityHint={t.changeDate}
              onPress={() => chooseDate(vm.expiresAt!)}
            >
              <Ionicons name="calendar-outline" size={18} color={colors.accent} />
              <Text style={styles.dateValue}>{formatDate(vm.expiresAt, language)}</Text>
            </TouchableOpacity>
            {vm.datePassed && <Text style={styles.datePassed}>{t.datePassed}</Text>}
            {vm.dateFarAhead && <Text style={styles.hint}>{t.dateFarAhead}</Text>}
            {calendarOpen && Platform.OS !== 'android' && (
              <>
                <DateTimePicker
                  testID="date-calendar"
                  value={parseDate(vm.expiresAt)}
                  mode="date"
                  display="inline"
                  locale={language === 'sv' ? 'sv-SE' : 'en-GB'}
                  themeVariant={scheme}
                  accentColor={colors.accent}
                  onValueChange={(_, date) => vm.pickDate(date)}
                />
                <TouchableOpacity style={styles.dateButton} onPress={() => setCalendarOpen(false)} accessibilityRole="button">
                  <Text style={[styles.dateButtonText, styles.centered]}>{t.dateDone}</Text>
                </TouchableOpacity>
              </>
            )}
            <View style={styles.dateButtons}>
              <TouchableOpacity style={styles.dateButton} onPress={() => shiftDays(-1)} accessibilityRole="button">
                <Text style={styles.dateButtonText}>{t.minusDay}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.dateButton} onPress={() => shiftDays(1)} accessibilityRole="button">
                <Text style={styles.dateButtonText}>{t.plusDay}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.dateButton} onPress={() => shiftDays(7)} accessibilityRole="button">
                <Text style={styles.dateButtonText}>{t.plusWeek}</Text>
              </TouchableOpacity>
            </View>
          </View>
          <Text style={styles.hint}>{t.expiryDateHelp}</Text>
          {/* Nothing below is true of a date the user read off the package. */}
          {vm.dateFollowedCategory && <Text style={styles.hint}>{t.dateFollowedCategory}</Text>}
          {!vm.ownDate && (
            <>
              <Text style={styles.hint}>{t.smartDefault(t.categories[category], vm.smartDefaultDays)}</Text>
              <Text style={styles.hint}>{t.dateIsSuggestion}</Text>
              {category === 'skafferi' && <Text style={styles.hint}>{t.unopenedOnly(vm.smartDefaultDays)}</Text>}
            </>
          )}
        </>
      ) : (
        <Text style={styles.hint}>{t.chooseCategoryForDate}</Text>
      )}

      <TouchableOpacity
        style={styles.saveButton}
        onPress={save}
        disabled={vm.saving}
        accessibilityRole="button"
        accessibilityState={{ disabled: vm.saving, busy: vm.saving }}
      >
        <Text style={styles.saveButtonText}>{vm.saving ? t.saving : t.saveItem}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const useStyles = makeStyles((c) => ({
  container: { flexGrow: 1, padding: 20, backgroundColor: c.background },
  header: { fontSize: 24, fontWeight: '800', color: c.text, marginBottom: 16 },
  cameraButtonsRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  cameraButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: c.accent,
    borderRadius: 10,
    paddingVertical: 10,
    backgroundColor: c.primaryTint,
  },
  cameraButtonText: { color: c.onPrimaryTint, fontWeight: '700', fontSize: 13 },
  label: { fontSize: 14, fontWeight: '700', color: c.textSecondary, marginBottom: 6, marginTop: 12 },
  input: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.borderSubtle,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: c.text,
  },
  row: { flexDirection: 'row' },
  pickerRow: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  miniChip: {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: c.surface,
  },
  miniChipSelected: { backgroundColor: c.primary, borderColor: c.primary },
  miniChipText: { fontSize: 12, color: c.text, fontWeight: '600' },
  miniChipTextSelected: { color: c.onPrimary },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dateBox: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.borderSubtle,
    borderRadius: 10,
    padding: 10,
    gap: 8,
  },
  dateValueRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingVertical: 6 },
  dateValue: { fontSize: 15, fontWeight: '700', color: c.text },
  datePassed: { fontSize: 13, fontWeight: '700', color: c.danger, textAlign: 'center' },
  centered: { textAlign: 'center' },
  dateButtons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  dateButton: { backgroundColor: c.primaryTint, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  dateButtonText: { color: c.onPrimaryTint, fontSize: 12, fontWeight: '700' },
  hint: { fontSize: 12, color: c.textMuted, marginTop: 6 },
  saveButton: {
    backgroundColor: c.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 40,
  },
  saveButtonText: { color: c.onPrimary, fontSize: 16, fontWeight: '700' },
  cameraContainer: { flex: 1, backgroundColor: '#000' },
  cameraOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 24,
    alignItems: 'center',
    gap: 14,
  },
  cameraHint: { color: '#fff', fontSize: 15, textAlign: 'center', backgroundColor: '#00000088', padding: 10, borderRadius: 10 },
  closeCameraButton: { backgroundColor: '#d32f2f', borderRadius: 10, paddingHorizontal: 24, paddingVertical: 10 },
  closeCameraText: { color: '#fff', fontWeight: '700' },
}));
