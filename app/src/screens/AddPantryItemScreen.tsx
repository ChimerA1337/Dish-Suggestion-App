import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { addPantryItem } from '../api/client';
import { PRODUCTS } from '../api/mockData';
import { PantryCategory, PANTRY_CATEGORY_LABELS } from '../types';
import { RootStackParamList } from '../navigation';
import { daysFromNow, formatDateSv } from '../utils';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

/** Smart förval för hållbarhet per kategori (dagar). */
const SMART_DEFAULT_DAYS: Record<PantryCategory, number> = {
  mejeri: 7,
  kött: 3,
  fisk: 2,
  grönsaker: 5,
  frukt: 4,
  skafferi: 180,
  bröd: 3,
  övrigt: 30,
};

const CATEGORIES = Object.keys(PANTRY_CATEGORY_LABELS) as PantryCategory[];
const UNITS = ['st', 'g', 'kg', 'ml', 'l', 'dl', 'msk', 'tsk', 'påse', 'burk', 'förp'];

export function AddPantryItemScreen({ navigation }: Props) {
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('st');
  const [category, setCategory] = useState<PantryCategory>('skafferi');
  const [expiresAt, setExpiresAt] = useState(daysFromNow(SMART_DEFAULT_DAYS.skafferi));
  const [saving, setSaving] = useState(false);
  const [cameraMode, setCameraMode] = useState<null | 'barcode' | 'receipt'>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const changeCategory = (c: PantryCategory) => {
    setCategory(c);
    setExpiresAt(daysFromNow(SMART_DEFAULT_DAYS[c]));
  };

  const shiftDays = (d: number) => {
    const base = new Date(`${expiresAt}T12:00:00`);
    base.setDate(base.getDate() + d);
    setExpiresAt(base.toISOString().slice(0, 10));
  };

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
    const product = PRODUCTS.find((p) => p.barcode === data);
    setName(product ? product.name : `Okänd produkt (${data})`);
    setCameraMode(null);
  };

  const save = async () => {
    if (!name.trim()) {
      Alert.alert('Namn saknas', 'Ange ett namn på varan.');
      return;
    }
    const qty = parseFloat(quantity.replace(',', '.'));
    if (isNaN(qty) || qty <= 0) {
      Alert.alert('Ogiltig mängd', 'Ange en mängd större än 0.');
      return;
    }
    setSaving(true);
    await addPantryItem({
      name: name.trim(),
      quantity: qty,
      unit,
      category,
      expiresAt,
    });
    setSaving(false);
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
          <Ionicons name="barcode-outline" size={20} color="#2e7d32" />
          <Text style={styles.cameraButtonText}>Skanna streckkod</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.cameraButton} onPress={() => openCamera('receipt')}>
          <Ionicons name="receipt-outline" size={20} color="#2e7d32" />
          <Text style={styles.cameraButtonText}>Fota kvitto</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.label}>Namn</Text>
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder="t.ex. Mjölk 3%"
        placeholderTextColor="#999"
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
            placeholderTextColor="#999"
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
        Smart förval för {PANTRY_CATEGORY_LABELS[category].toLowerCase()}: {SMART_DEFAULT_DAYS[category]} dagar
      </Text>

      <TouchableOpacity style={styles.saveButton} onPress={save} disabled={saving}>
        <Text style={styles.saveButtonText}>{saving ? 'Sparar…' : 'Spara vara'}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, backgroundColor: '#fafafa' },
  header: { fontSize: 24, fontWeight: '800', color: '#222', marginBottom: 16 },
  cameraButtonsRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  cameraButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: '#2e7d32',
    borderRadius: 10,
    paddingVertical: 10,
    backgroundColor: '#e8f5e9',
  },
  cameraButtonText: { color: '#1b5e20', fontWeight: '700', fontSize: 13 },
  label: { fontSize: 14, fontWeight: '700', color: '#444', marginBottom: 6, marginTop: 12 },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: '#222',
  },
  row: { flexDirection: 'row' },
  pickerRow: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  miniChip: {
    borderWidth: 1,
    borderColor: '#bbb',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: '#fff',
  },
  miniChipSelected: { backgroundColor: '#2e7d32', borderColor: '#2e7d32' },
  miniChipText: { fontSize: 12, color: '#333', fontWeight: '600' },
  miniChipTextSelected: { color: '#fff' },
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
  dateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    padding: 10,
    gap: 6,
  },
  dateValue: { fontSize: 15, fontWeight: '700', color: '#222', flexShrink: 1, textAlign: 'center' },
  dateButton: { backgroundColor: '#e8f5e9', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6 },
  dateButtonText: { color: '#1b5e20', fontSize: 12, fontWeight: '700' },
  hint: { fontSize: 12, color: '#888', marginTop: 6 },
  saveButton: {
    backgroundColor: '#2e7d32',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 40,
  },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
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
});
