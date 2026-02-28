import { useState, useEffect } from 'react';
import { StyleSheet, Text, View, ScrollView, TextInput, Pressable, ActivityIndicator, Platform, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';

function getMetaValue(metaData: any[] | undefined, key: string): string {
  if (!metaData) return '';
  const meta = metaData.find((m: any) => m.key === key);
  return meta?.value || '';
}

export default function BillingInfoScreen() {
  const insets = useSafeAreaInsets();
  const { customer, isLoggedIn, updateCustomer } = useAuth();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPadding = Platform.OS === 'web' ? 34 : insets.bottom;

  const [vatNumber, setVatNumber] = useState('');
  const [sdiCode, setSdiCode] = useState('');
  const [pec, setPec] = useState('');
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (customer?.meta_data) {
      setVatNumber(getMetaValue(customer.meta_data, 'billing_vat_number'));
      setSdiCode(getMetaValue(customer.meta_data, 'billing_sdi_code'));
      setPec(getMetaValue(customer.meta_data, 'billing_pec'));
    }
  }, [customer?.meta_data]);

  const hasSavedData = !!(getMetaValue(customer?.meta_data, 'billing_vat_number'));

  const validateVat = (val: string) => /^\d{11}$/.test(val);
  const validateSdi = (val: string) => /^[A-Za-z0-9]{7}$/.test(val);
  const validatePec = (val: string) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);

  const handleSave = async () => {
    if (!vatNumber.trim()) {
      Alert.alert('Dati mancanti', 'La Partita IVA è obbligatoria.');
      return;
    }
    if (!validateVat(vatNumber.trim())) {
      Alert.alert('Formato non valido', 'La Partita IVA deve essere composta da 11 cifre.');
      return;
    }
    if (!sdiCode.trim() && !pec.trim()) {
      Alert.alert('Dati mancanti', 'Inserisci il Codice Destinatario (SDI) o la PEC.');
      return;
    }
    if (sdiCode.trim() && !validateSdi(sdiCode.trim())) {
      Alert.alert('Formato non valido', 'Il Codice Destinatario deve essere di 7 caratteri alfanumerici.');
      return;
    }
    if (pec.trim() && !validatePec(pec.trim())) {
      Alert.alert('Formato non valido', 'Inserisci un indirizzo PEC valido.');
      return;
    }

    setSaving(true);
    try {
      await updateCustomer({
        meta_data: [
          { key: 'billing_vat_number', value: vatNumber.trim() },
          { key: 'billing_sdi_code', value: sdiCode.trim().toUpperCase() },
          { key: 'billing_pec', value: pec.trim().toLowerCase() },
        ],
      } as any);
      Alert.alert('Salvato', 'Dati di fatturazione aggiornati con successo.');
      setEditing(false);
    } catch (e: any) {
      Alert.alert('Errore', 'Impossibile salvare i dati di fatturazione.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Rimuovi dati fiscali',
      'Vuoi rimuovere i dati di fatturazione dal tuo account?',
      [
        { text: 'Annulla', style: 'cancel' },
        {
          text: 'Rimuovi',
          style: 'destructive',
          onPress: async () => {
            setSaving(true);
            try {
              await updateCustomer({
                meta_data: [
                  { key: 'billing_vat_number', value: '' },
                  { key: 'billing_sdi_code', value: '' },
                  { key: 'billing_pec', value: '' },
                ],
              } as any);
              setVatNumber('');
              setSdiCode('');
              setPec('');
              setEditing(false);
              Alert.alert('Rimosso', 'Dati di fatturazione rimossi.');
            } catch (e: any) {
              Alert.alert('Errore', 'Impossibile rimuovere i dati.');
            } finally {
              setSaving(false);
            }
          },
        },
      ]
    );
  };

  if (!isLoggedIn) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Ionicons name="lock-closed-outline" size={48} color={Colors.dark.textTertiary} />
        <Text style={styles.emptyText}>Accedi per gestire i dati di fatturazione</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Colors.dark.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Dati di fatturazione</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 40 + bottomPadding, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.infoCard}>
          <View style={styles.infoIconWrap}>
            <Ionicons name="document-text-outline" size={20} color={Colors.dark.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.infoTitle}>Fatturazione elettronica</Text>
            <Text style={styles.infoDesc}>
              Inserisci i tuoi dati fiscali per ricevere la fattura elettronica sui tuoi acquisti
            </Text>
          </View>
        </View>

        {hasSavedData && !editing ? (
          <View style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Partita IVA</Text>
              <Text style={styles.summaryValue}>{getMetaValue(customer?.meta_data, 'billing_vat_number')}</Text>
            </View>
            {getMetaValue(customer?.meta_data, 'billing_sdi_code') ? (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Codice SDI</Text>
                <Text style={styles.summaryValue}>{getMetaValue(customer?.meta_data, 'billing_sdi_code')}</Text>
              </View>
            ) : null}
            {getMetaValue(customer?.meta_data, 'billing_pec') ? (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>PEC</Text>
                <Text style={styles.summaryValue}>{getMetaValue(customer?.meta_data, 'billing_pec')}</Text>
              </View>
            ) : null}
            <View style={styles.summaryActions}>
              <Pressable style={styles.editBtnPrimary} onPress={() => setEditing(true)}>
                <Ionicons name="create-outline" size={16} color={Colors.dark.accent} />
                <Text style={styles.editBtnPrimaryText}>Modifica</Text>
              </Pressable>
              <Pressable style={styles.deleteBtnWrap} onPress={handleDelete}>
                <Ionicons name="trash-outline" size={16} color={Colors.dark.error} />
                <Text style={styles.deleteBtnText}>Rimuovi</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.formCard}>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Partita IVA *</Text>
              <TextInput
                style={styles.fieldInput}
                value={vatNumber}
                onChangeText={v => setVatNumber(v.replace(/\D/g, '').slice(0, 11))}
                placeholder="12345678901"
                placeholderTextColor={Colors.dark.textTertiary}
                keyboardType="numeric"
                maxLength={11}
              />
              <Text style={styles.fieldHint}>11 cifre numeriche</Text>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Codice Destinatario (SDI)</Text>
              <TextInput
                style={styles.fieldInput}
                value={sdiCode}
                onChangeText={v => setSdiCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7))}
                placeholder="ABC1234"
                placeholderTextColor={Colors.dark.textTertiary}
                autoCapitalize="characters"
                maxLength={7}
              />
              <Text style={styles.fieldHint}>7 caratteri alfanumerici</Text>
            </View>

            <View style={styles.separator}>
              <View style={styles.separatorLine} />
              <Text style={styles.separatorText}>oppure</Text>
              <View style={styles.separatorLine} />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>PEC (alternativa al codice SDI)</Text>
              <TextInput
                style={styles.fieldInput}
                value={pec}
                onChangeText={setPec}
                placeholder="azienda@pec.it"
                placeholderTextColor={Colors.dark.textTertiary}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            <Pressable
              style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Ionicons name="checkmark" size={20} color="#fff" />
                  <Text style={styles.saveBtnText}>Salva dati fiscali</Text>
                </>
              )}
            </Pressable>

            {hasSavedData && (
              <Pressable style={styles.cancelEditBtn} onPress={() => {
                setVatNumber(getMetaValue(customer?.meta_data, 'billing_vat_number'));
                setSdiCode(getMetaValue(customer?.meta_data, 'billing_sdi_code'));
                setPec(getMetaValue(customer?.meta_data, 'billing_pec'));
                setEditing(false);
              }}>
                <Text style={styles.cancelEditText}>Annulla modifiche</Text>
              </Pressable>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.dark.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  scroll: {
    flex: 1,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Colors.dark.card,
    padding: 16,
    borderRadius: 14,
    marginBottom: 20,
  },
  infoIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: Colors.dark.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoTitle: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  infoDesc: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
    lineHeight: 19,
    marginTop: 2,
  },
  summaryCard: {
    backgroundColor: Colors.dark.card,
    borderRadius: 16,
    padding: 18,
    gap: 14,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  summaryLabel: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
  },
  summaryValue: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  summaryActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  editBtnPrimary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.dark.accentLight,
  },
  editBtnPrimaryText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.accent,
  },
  deleteBtnWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: `${Colors.dark.error}15`,
  },
  deleteBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.error,
  },
  formCard: {
    backgroundColor: Colors.dark.card,
    borderRadius: 16,
    padding: 20,
    gap: 18,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.textSecondary,
  },
  fieldInput: {
    backgroundColor: Colors.dark.background,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.text,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  fieldHint: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
    marginTop: 2,
  },
  separator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  separatorLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.dark.border,
  },
  separatorText: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.dark.accent,
    paddingVertical: 16,
    borderRadius: 14,
    marginTop: 4,
  },
  saveBtnDisabled: {
    opacity: 0.6,
  },
  saveBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  cancelEditBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  cancelEditText: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.textSecondary,
  },
});
