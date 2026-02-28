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

export default function AddressesScreen() {
  const insets = useSafeAreaInsets();
  const { customer, isLoggedIn, updateCustomer } = useAuth();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPadding = Platform.OS === 'web' ? 34 : insets.bottom;

  const [editingType, setEditingType] = useState<AddressType | null>(null);
  const [formData, setFormData] = useState<AddressFields>({ ...EMPTY_ADDRESS });
  const [saving, setSaving] = useState(false);

  const billingAddress = getAddressFromCustomer(customer, 'billing');
  const shippingAddress = getAddressFromCustomer(customer, 'shipping');

  const openEdit = useCallback((type: AddressType) => {
    const addr = type === 'billing' ? billingAddress : shippingAddress;
    setFormData({ ...addr });
    setEditingType(type);
  }, [customer]);

  const closeEdit = () => {
    setEditingType(null);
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

  const fields: Array<{ key: string; label: string; required?: boolean; keyboard?: 'default' | 'numeric' | 'email-address' | 'phone-pad'; billingOnly?: boolean }> = [
    { key: 'first_name', label: 'Nome', required: true },
    { key: 'last_name', label: 'Cognome', required: true },
    { key: 'company', label: 'Azienda' },
    { key: 'address_1', label: 'Indirizzo', required: true },
    { key: 'address_2', label: 'Indirizzo 2' },
    { key: 'city', label: 'Città', required: true },
    { key: 'state', label: 'Provincia' },
    { key: 'postcode', label: 'CAP', required: true, keyboard: 'numeric' },
    { key: 'country', label: 'Paese', required: true },
    { key: 'email', label: 'Email', required: true, keyboard: 'email-address', billingOnly: true },
    { key: 'phone', label: 'Telefono', keyboard: 'phone-pad', billingOnly: true },
  ];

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
          style={[styles.modalContainer]}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <View style={[styles.modalHeader, { paddingTop: Platform.OS === 'web' ? 20 : 16 }]}>
            <Pressable onPress={closeEdit}>
              <Text style={styles.modalCancel}>Annulla</Text>
            </Pressable>
            <Text style={styles.modalTitle}>
              {editingType === 'billing' ? 'Fatturazione' : 'Spedizione'}
            </Text>
            <Pressable onPress={handleSave} disabled={saving}>
              {saving ? (
                <ActivityIndicator size="small" color={Colors.dark.accent} />
              ) : (
                <Text style={styles.modalSave}>Salva</Text>
              )}
            </Pressable>
          </View>

          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={{ paddingBottom: 40, paddingHorizontal: 20, gap: 14 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {editingType === 'shipping' && isAddressFilled(billingAddress) && (
              <Pressable style={styles.copyBtn} onPress={copyFromBilling}>
                <Ionicons name="copy-outline" size={16} color={Colors.dark.accent} />
                <Text style={styles.copyBtnText}>Copia da fatturazione</Text>
              </Pressable>
            )}

            {fields
              .filter(f => !f.billingOnly || editingType === 'billing')
              .map(f => (
                <View key={f.key} style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>{f.label}{f.required ? ' *' : ''}</Text>
                  <TextInput
                    style={styles.input}
                    value={(formData as any)[f.key] || ''}
                    onChangeText={v => updateField(f.key, v)}
                    placeholderTextColor={Colors.dark.textTertiary}
                    placeholder={f.label}
                    keyboardType={f.keyboard || 'default'}
                    autoCapitalize={f.key === 'email' ? 'none' : 'sentences'}
                  />
                </View>
              ))}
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
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  modalCancel: {
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
  },
  modalTitle: {
    fontSize: 17,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  modalSave: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.accent,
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
    marginBottom: 4,
  },
  copyBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.accent,
  },
  inputGroup: {
    gap: 6,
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
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
});
