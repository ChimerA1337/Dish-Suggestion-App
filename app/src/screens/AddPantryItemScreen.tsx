import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { makeStyles, useTheme } from '../theme';
import { PANTRY_CATEGORIES, PANTRY_UNITS } from '../models/pantry';
import { PANTRY_CATEGORY_LABELS } from '../models/types';
import { RootStackParamList } from '../navigation';
import { formatDateSv } from '../utils';
import { useAddPantryItemViewModel } from '../viewmodels';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

const CATEGORIES = PANTRY_CATEGORIES;
const UNITS = PANTRY_UNITS;

export function AddPantryItemScreen({ navigation }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const vm = useAddPantryItemViewModel();
  const { name, setName, quantity, setQuantity, unit, setUnit, category, changeCategory, expiresAt, shiftDays } = vm;
  // Camera state is platform glue and stays in the view.
  const [cameraMode, setCameraMode] = useState<null | 'barcode' | 'receipt'>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const openCamera = async (mode: 'barcode' | 'receipt') => {
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        Alert.alert('Kamera', 'Kamerabehörighet krävs för att skanna.');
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
      Alert.alert(result.title, result.message);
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
              ? 'Rikta kameran mot streckkoden på förpackningen'
              : 'Fota ditt kvitto (demo — sparas inte än)'}
          </Text>
          <TouchableOpacity style={styles.closeCameraButton} onPress={() => setCameraMode(null)}>
            <Text style={styles.closeCameraText}>Stäng</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.header}>Lägg till vara</Text>

      <View style={styles.cameraButtonsRow}>
        <TouchableOpacity style={styles.cameraButton} onPress={() => openCamera('barcode')}>
          <Ionicons name="barcode-outline" size={20} color={colors.accent} />
          <Text style={styles.cameraButtonText}>Skanna streckkod</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.cameraButton} onPress={() => openCamera('receipt')}>
          <Ionicons name="receipt-outline" size={20} color={colors.accent} />
          <Text style={styles.cameraButtonText}>Fota kvitto</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.label}>Namn</Text>
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder="t.ex. Mjölk 3%"
        placeholderTextColor={colors.textMuted}
      />

      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Mängd</Text>
          <TextInput
            style={styles.input}
            value={quantity}
            onChangeText={setQuantity}
            keyboardType="decimal-pad"
            placeholder="1"
            placeholderTextColor={colors.textMuted}
          />
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.label}>Enhet</Text>
          <View style={styles.pickerRow}>
            {UNITS.slice(0, 4).map((u) => (
              <TouchableOpacity
                key={u}
                style={[styles.miniChip, unit === u && styles.miniChipSelected]}
                onPress={() => setUnit(u)}
              >
                <Text style={[styles.miniChipText, unit === u && styles.miniChipTextSelected]}>{u}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.pickerRow}>
            {UNITS.slice(4).map((u) => (
              <TouchableOpacity
                key={u}
                style={[styles.miniChip, unit === u && styles.miniChipSelected]}
                onPress={() => setUnit(u)}
              >
                <Text style={[styles.miniChipText, unit === u && styles.miniChipTextSelected]}>{u}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>

      <Text style={styles.label}>Kategori</Text>
      <View style={styles.chipWrap}>
        {CATEGORIES.map((c) => (
          <TouchableOpacity
            key={c}
            style={[styles.chip, category === c && styles.chipSelected]}
            onPress={() => changeCategory(c)}
          >
            <Text style={[styles.chipText, category === c && styles.chipTextSelected]}>
              {PANTRY_CATEGORY_LABELS[c]}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Utgångsdatum</Text>
      <View style={styles.dateBox}>
        <TouchableOpacity style={styles.dateButton} onPress={() => shiftDays(-1)}>
          <Text style={styles.dateButtonText}>−1 dag</Text>
        </TouchableOpacity>
        <Text style={styles.dateValue}>{formatDateSv(expiresAt)}</Text>
        <TouchableOpacity style={styles.dateButton} onPress={() => shiftDays(1)}>
          <Text style={styles.dateButtonText}>+1 dag</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.dateButton} onPress={() => shiftDays(7)}>
          <Text style={styles.dateButtonText}>+7 dagar</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.hint}>
        Smart förval för {PANTRY_CATEGORY_LABELS[category].toLowerCase()}: {vm.smartDefaultDays} dagar
      </Text>

      <TouchableOpacity style={styles.saveButton} onPress={save} disabled={vm.saving}>
        <Text style={styles.saveButtonText}>{vm.saving ? 'Sparar…' : 'Spara vara'}</Text>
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
  dateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.borderSubtle,
    borderRadius: 10,
    padding: 10,
    gap: 6,
  },
  dateValue: { fontSize: 15, fontWeight: '700', color: c.text, flexShrink: 1, textAlign: 'center' },
  dateButton: { backgroundColor: c.primaryTint, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6 },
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
