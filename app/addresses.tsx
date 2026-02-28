import { useState, useCallback } from 'react';
import { StyleSheet, Text, View, ScrollView, TextInput, Pressable, ActivityIndicator, Platform, Alert, Modal, KeyboardAvoidingView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';

type AddressType = 'billing' | 'shipping';

interface AddressFields {
  first_name: string;
  last_name: string;
  company: string;
  address_1: string;
  address_2: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
  email?: string;
  phone?: string;
}

const EMPTY_ADDRESS: AddressFields = {
  first_name: '',
  last_name: '',
  company: '',
  address_1: '',
  address_2: '',
  city: '',
  state: '',
  postcode: '',
  country: 'IT',
};

function getAddressFromCustomer(customer: any, type: AddressType): AddressFields {
  const addr = customer?.[type];
  if (!addr) return { ...EMPTY_ADDRESS };
  return {
    first_name: addr.first_name || '',
    last_name: addr.last_name || '',
    company: addr.company || '',
    address_1: addr.address_1 || '',
    address_2: addr.address_2 || '',
    city: addr.city || '',
    state: addr.state || '',
    postcode: addr.postcode || '',
    country: addr.country || 'IT',
    ...(type === 'billing' ? {
      email: addr.email || customer?.email || '',
      phone: addr.phone || '',
    } : {}),
  };
}

function isAddressFilled(addr: AddressFields): boolean {
  return !!(addr.first_name && addr.address_1 && addr.city && addr.postcode);
}

function formatAddress(addr: AddressFields): string {
  const parts = [
    [addr.first_name, addr.last_name].filter(Boolean).join(' '),
    addr.company,
    addr.address_1,
    addr.address_2,
    [addr.postcode, addr.city].filter(Boolean).join(' '),
    addr.state,
  ].filter(Boolean);
  return parts.join('\n');
}

const FIELD_PLACEHOLDERS: Record<string, string> = {
  first_name: 'es. Mario',
  last_name: 'es. Rossi',
  company: 'es. Azienda Srl',
  address_1: 'es. Via Roma 1',
  address_2: 'es. Interno 3',
  city: 'es. Milano',
  state: 'es. MI',
  postcode: 'es. 20100',
  country: 'es. IT',
  email: 'es. mario@email.com',
  phone: 'es. +39 333 1234567',
};

export default function AddressesScreen() {
  const insets = useSafeAreaInsets();
  const { customer, isLoggedIn, updateCustomer } = useAuth();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPadding = Platform.OS === 'web' ? 34 : insets.bottom;

  const [editingType, setEditingType] = useState<AddressType | null>(null);
  const [formData, setFormData] = useState<AddressFields>({ ...EMPTY_ADDRESS });
  const [saving, setSaving] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const billingAddress = getAddressFromCustomer(customer, 'billing');
  const shippingAddress = getAddressFromCustomer(customer, 'shipping');

  const openEdit = useCallback((type: AddressType) => {
    const addr = type === 'billing' ? billingAddress : shippingAddress;
    setFormData({ ...addr });
    setEditingType(type);
  }, [customer]);

  const closeEdit = () => {
    setEditingType(null);
    setFocusedField(null);
  };

  const updateField = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const copyFromBilling = () => {
    setFormData(prev => ({
      ...prev,
      first_name: billingAddress.first_name,
      last_name: billingAddress.last_name,
      company: billingAddress.company,
      address_1: billingAddress.address_1,
      address_2: billingAddress.address_2,
      city: billingAddress.city,
      state: billingAddress.state,
      postcode: billingAddress.postcode,
      country: billingAddress.country,
    }));
  };

  const handleSave = async () => {
    if (!editingType) return;
    if (!formData.first_name || !formData.last_name || !formData.address_1 || !formData.city || !formData.postcode || !formData.country) {
      Alert.alert('Campi obbligatori', 'Compila nome, cognome, indirizzo, città, CAP e paese.');
      return;
    }
    if (editingType === 'billing' && !formData.email) {
      Alert.alert('Campi obbligatori', 'L\'email è obbligatoria per l\'indirizzo di fatturazione.');
      return;
    }

    setSaving(true);
    try {
      const payload: any = {};
      payload[editingType] = formData;
      await updateCustomer(payload);
      Alert.alert('Salvato', `Indirizzo di ${editingType === 'billing' ? 'fatturazione' : 'spedizione'} aggiornato.`);
      closeEdit();
    } catch (e: any) {
      Alert.alert('Errore', 'Impossibile salvare l\'indirizzo.');
    } finally {
      setSaving(false);
    }
  };

  if (!isLoggedIn) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Ionicons name="lock-closed-outline" size={48} color={Colors.dark.textTertiary} />
        <Text style={styles.emptyText}>Accedi per gestire i tuoi indirizzi</Text>
      </View>
    );
  }

  const fields: Array<{ key: string; label: string; required?: boolean; keyboard?: 'default' | 'numeric' | 'email-address' | 'phone-pad'; billingOnly?: boolean; half?: boolean }> = [
    { key: 'first_name', label: 'Nome', required: true, half: true },
    { key: 'last_name', label: 'Cognome', required: true, half: true },
    { key: 'company', label: 'Azienda' },
    { key: 'address_1', label: 'Indirizzo', required: true },
    { key: 'address_2', label: 'Indirizzo 2' },
    { key: 'city', label: 'Città', required: true, half: true },
    { key: 'state', label: 'Provincia', half: true },
    { key: 'postcode', label: 'CAP', required: true, keyboard: 'numeric', half: true },
    { key: 'country', label: 'Paese', required: true, half: true },
    { key: 'email', label: 'Email', required: true, keyboard: 'email-address', billingOnly: true },
    { key: 'phone', label: 'Telefono', keyboard: 'phone-pad', billingOnly: true },
  ];

  const filteredFields = fields.filter(f => !f.billingOnly || editingType === 'billing');

  const renderAddressCard = (type: AddressType) => {
    const addr = type === 'billing' ? billingAddress : shippingAddress;
    const filled = isAddressFilled(addr);
    const title = type === 'billing' ? 'Fatturazione' : 'Spedizione';
    const icon = type === 'billing' ? 'receipt-outline' : 'car-outline';

    return (
      <View style={styles.addressCard}>
        <View style={styles.cardHeader}>
          <View style={styles.cardIconWrap}>
            <Ionicons name={icon as any} size={18} color={Colors.dark.accent} />
          </View>
          <Text style={styles.cardTitle}>{title}</Text>
        </View>
        {filled ? (
          <Text style={styles.addressPreview}>{formatAddress(addr)}</Text>
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="add-circle-outline" size={28} color={Colors.dark.textTertiary} />
            <Text style={styles.emptyCardText}>Nessun indirizzo inserito</Text>
          </View>
        )}
        <Pressable
          style={styles.editBtn}
          onPress={() => openEdit(type)}
        >
          <Ionicons name={filled ? 'create-outline' : 'add'} size={18} color={Colors.dark.accent} />
          <Text style={styles.editBtnText}>{filled ? 'Modifica' : 'Aggiungi indirizzo'}</Text>
        </Pressable>
      </View>
    );
  };

  const renderFieldRows = () => {
    const rows: JSX.Element[] = [];
    let i = 0;
    while (i < filteredFields.length) {
      const f = filteredFields[i];
      if (f.half && i + 1 < filteredFields.length && filteredFields[i + 1].half) {
        const f2 = filteredFields[i + 1];
        rows.push(
          <View key={`row-${f.key}-${f2.key}`} style={styles.fieldRow}>
            {renderField(f)}
            {renderField(f2)}
          </View>
        );
        i += 2;
      } else {
        rows.push(
          <View key={`row-${f.key}`}>
            {renderField(f, true)}
          </View>
        );
        i += 1;
      }
    }
    return rows;
  };

  const renderField = (f: typeof fields[0], fullWidth?: boolean) => {
    const isFocused = focusedField === f.key;
    return (
      <View key={f.key} style={[styles.inputGroup, !fullWidth && styles.inputGroupHalf]}>
        <Text style={styles.inputLabel}>{f.label}{f.required ? ' *' : ''}</Text>
        <TextInput
          style={[
            styles.input,
            isFocused && styles.inputFocused,
          ]}
          value={(formData as any)[f.key] || ''}
          onChangeText={v => updateField(f.key, v)}
          placeholderTextColor={Colors.dark.textTertiary}
          placeholder={FIELD_PLACEHOLDERS[f.key] || f.label}
          keyboardType={f.keyboard || 'default'}
          autoCapitalize={f.key === 'email' ? 'none' : 'sentences'}
          onFocus={() => setFocusedField(f.key)}
          onBlur={() => setFocusedField(null)}
        />
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Colors.dark.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Indirizzi</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 40 + bottomPadding, paddingHorizontal: 20, gap: 16 }}
        showsVerticalScrollIndicator={false}
      >
        {renderAddressCard('billing')}
        {renderAddressCard('shipping')}
      </ScrollView>

      <Modal
        visible={editingType !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeEdit}
      >
        <KeyboardAvoidingView
          style={styles.modalContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <View style={styles.dragIndicatorWrap}>
            <View style={styles.dragIndicator} />
          </View>

          <View style={[styles.modalHeader, { paddingTop: Platform.OS === 'web' ? 12 : 4 }]}>
            <Pressable style={styles.modalCancelBtn} onPress={closeEdit}>
              <Ionicons name="close" size={20} color={Colors.dark.textSecondary} />
            </Pressable>
            <Text style={styles.modalTitle}>
              {editingType === 'billing' ? 'Indirizzo di fatturazione' : 'Indirizzo di spedizione'}
            </Text>
            <View style={{ width: 36 }} />
          </View>

          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={{ paddingBottom: 40, paddingHorizontal: 20 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {editingType === 'shipping' && isAddressFilled(billingAddress) && (
              <Pressable style={styles.copyBtn} onPress={copyFromBilling}>
                <Ionicons name="copy-outline" size={16} color={Colors.dark.accent} />
                <Text style={styles.copyBtnText}>Copia da fatturazione</Text>
              </Pressable>
            )}

            <View style={styles.formFields}>
              {renderFieldRows()}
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
                  <Text style={styles.saveBtnText}>Salva indirizzo</Text>
                </>
              )}
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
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
  addressCard: {
    backgroundColor: Colors.dark.card,
    borderRadius: 16,
    padding: 18,
    gap: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cardIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.dark.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  addressPreview: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
    lineHeight: 22,
    paddingLeft: 46,
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 8,
  },
  emptyCardText: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.dark.accentLight,
  },
  editBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.accent,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  dragIndicatorWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  dragIndicator: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.dark.border,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  modalCancelBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.dark.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 17,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  modalScroll: {
    flex: 1,
    paddingTop: 20,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.dark.accentLight,
    marginBottom: 16,
  },
  copyBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.accent,
  },
  formFields: {
    gap: 14,
  },
  fieldRow: {
    flexDirection: 'row',
    gap: 12,
  },
  inputGroup: {
    gap: 6,
  },
  inputGroupHalf: {
    flex: 1,
  },
  inputLabel: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.textSecondary,
  },
  input: {
    backgroundColor: Colors.dark.card,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.text,
    borderWidth: 1.5,
    borderColor: Colors.dark.border,
  },
  inputFocused: {
    borderColor: Colors.dark.accent,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.dark.accent,
    paddingVertical: 16,
    borderRadius: 14,
    marginTop: 24,
  },
  saveBtnDisabled: {
    opacity: 0.6,
  },
  saveBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
});
