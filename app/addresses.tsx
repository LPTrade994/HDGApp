import { useState, useCallback, useEffect } from 'react';
import { StyleSheet, Text, View, ScrollView, TextInput, Pressable, ActivityIndicator, Platform, Alert, Modal, KeyboardAvoidingView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';

type AddressType = 'billing' | 'shipping';
type EditMode = AddressType | 'invoice' | null;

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

function getMetaValue(metaData: any[] | undefined, key: string): string {
  if (!metaData) return '';
  const meta = metaData.find((m: any) => m.key === key);
  return meta?.value || '';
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

  const [editMode, setEditMode] = useState<EditMode>(null);
  const [formData, setFormData] = useState<AddressFields>({ ...EMPTY_ADDRESS });
  const [saving, setSaving] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const [invoiceVat, setInvoiceVat] = useState('');
  const [invoiceSdi, setInvoiceSdi] = useState('');
  const [invoicePec, setInvoicePec] = useState('');

  const billingAddress = getAddressFromCustomer(customer, 'billing');
  const shippingAddress = getAddressFromCustomer(customer, 'shipping');

  useEffect(() => {
    if (customer?.meta_data) {
      setInvoiceVat(getMetaValue(customer.meta_data, 'billing_vat_number'));
      setInvoiceSdi(getMetaValue(customer.meta_data, 'billing_sdi_code'));
      setInvoicePec(getMetaValue(customer.meta_data, 'billing_pec'));
    }
  }, [customer?.meta_data]);

  const savedVat = getMetaValue(customer?.meta_data, 'billing_vat_number');
  const savedSdi = getMetaValue(customer?.meta_data, 'billing_sdi_code');
  const savedPec = getMetaValue(customer?.meta_data, 'billing_pec');
  const hasInvoiceData = !!savedVat;

  const openEdit = useCallback((type: AddressType) => {
    const addr = type === 'billing' ? billingAddress : shippingAddress;
    setFormData({ ...addr });
    setEditMode(type);
  }, [customer]);

  const openInvoiceEdit = () => {
    setFocusedField(null);
    setInvoiceVat(savedVat);
    setInvoiceSdi(savedSdi);
    setInvoicePec(savedPec);
    setEditMode('invoice');
  };

  const closeEdit = () => {
    setEditMode(null);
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

  const handleSaveAddress = async () => {
    if (!editMode || editMode === 'invoice') return;
    if (!formData.first_name || !formData.last_name || !formData.address_1 || !formData.city || !formData.postcode || !formData.country) {
      Alert.alert('Campi obbligatori', 'Compila nome, cognome, indirizzo, città, CAP e paese.');
      return;
    }
    if (editMode === 'billing' && !formData.email) {
      Alert.alert('Campi obbligatori', 'L\'email è obbligatoria per l\'indirizzo di fatturazione.');
      return;
    }

    setSaving(true);
    try {
      const payload: any = {};
      payload[editMode] = formData;
      await updateCustomer(payload);
      Alert.alert('Salvato', `Indirizzo di ${editMode === 'billing' ? 'fatturazione' : 'spedizione'} aggiornato.`);
      closeEdit();
    } catch (e: any) {
      Alert.alert('Errore', 'Impossibile salvare l\'indirizzo.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveInvoice = async () => {
    if (!invoiceVat.trim()) {
      Alert.alert('Dati mancanti', 'La Partita IVA è obbligatoria.');
      return;
    }
    if (!/^\d{11}$/.test(invoiceVat.trim())) {
      Alert.alert('Formato non valido', 'La Partita IVA deve essere composta da 11 cifre.');
      return;
    }
    if (!invoiceSdi.trim() && !invoicePec.trim()) {
      Alert.alert('Dati mancanti', 'Inserisci il Codice Destinatario (SDI) o la PEC.');
      return;
    }
    if (invoiceSdi.trim() && !/^[A-Za-z0-9]{7}$/.test(invoiceSdi.trim())) {
      Alert.alert('Formato non valido', 'Il Codice Destinatario deve essere di 7 caratteri alfanumerici.');
      return;
    }
    if (invoicePec.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invoicePec.trim())) {
      Alert.alert('Formato non valido', 'Inserisci un indirizzo PEC valido.');
      return;
    }

    setSaving(true);
    try {
      await updateCustomer({
        meta_data: [
          { key: 'billing_vat_number', value: invoiceVat.trim() },
          { key: 'billing_sdi_code', value: invoiceSdi.trim().toUpperCase() },
          { key: 'billing_pec', value: invoicePec.trim().toLowerCase() },
        ],
      } as any);
      Alert.alert('Salvato', 'Dati di fatturazione aggiornati.');
      closeEdit();
    } catch (e: any) {
      Alert.alert('Errore', 'Impossibile salvare i dati di fatturazione.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteInvoice = () => {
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
              setInvoiceVat('');
              setInvoiceSdi('');
              setInvoicePec('');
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
        <Text style={styles.emptyText}>Accedi per gestire i tuoi indirizzi</Text>
      </View>
    );
  }

  const addressFields: Array<{ key: string; label: string; required?: boolean; keyboard?: 'default' | 'numeric' | 'email-address' | 'phone-pad'; billingOnly?: boolean; half?: boolean }> = [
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

  const filteredFields = addressFields.filter(f => !f.billingOnly || editMode === 'billing');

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
        <Pressable style={styles.editBtn} onPress={() => openEdit(type)}>
          <Ionicons name={filled ? 'create-outline' : 'add'} size={18} color={Colors.dark.accent} />
          <Text style={styles.editBtnText}>{filled ? 'Modifica' : 'Aggiungi indirizzo'}</Text>
        </Pressable>
      </View>
    );
  };

  const renderInvoiceCard = () => {
    return (
      <View style={styles.addressCard}>
        <View style={styles.cardHeader}>
          <View style={styles.cardIconWrap}>
            <Ionicons name="document-text-outline" size={18} color={Colors.dark.accent} />
          </View>
          <Text style={styles.cardTitle}>Dati di fatturazione</Text>
        </View>
        {hasInvoiceData ? (
          <View style={styles.invoiceSummary}>
            <View style={styles.invoiceSummaryRow}>
              <Text style={styles.invoiceSummaryLabel}>P.IVA</Text>
              <Text style={styles.invoiceSummaryValue}>{savedVat}</Text>
            </View>
            {savedSdi ? (
              <View style={styles.invoiceSummaryRow}>
                <Text style={styles.invoiceSummaryLabel}>Codice SDI</Text>
                <Text style={styles.invoiceSummaryValue}>{savedSdi}</Text>
              </View>
            ) : null}
            {savedPec ? (
              <View style={styles.invoiceSummaryRow}>
                <Text style={styles.invoiceSummaryLabel}>PEC</Text>
                <Text style={styles.invoiceSummaryValue}>{savedPec}</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="add-circle-outline" size={28} color={Colors.dark.textTertiary} />
            <Text style={styles.emptyCardText}>Nessun dato fiscale inserito</Text>
          </View>
        )}
        <View style={styles.invoiceActions}>
          <Pressable
            style={[styles.editBtn, hasInvoiceData && { flex: 1 }]}
            onPress={openInvoiceEdit}
          >
            <Ionicons name={hasInvoiceData ? 'create-outline' : 'add'} size={18} color={Colors.dark.accent} />
            <Text style={styles.editBtnText}>{hasInvoiceData ? 'Modifica' : 'Aggiungi dati fiscali'}</Text>
          </Pressable>
          {hasInvoiceData && (
            <Pressable style={styles.deleteBtn} onPress={handleDeleteInvoice}>
              <Ionicons name="trash-outline" size={18} color={Colors.dark.error} />
            </Pressable>
          )}
        </View>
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

  const renderField = (f: typeof addressFields[0], fullWidth?: boolean) => {
    const isFocused = focusedField === f.key;
    return (
      <View key={f.key} style={[styles.inputGroup, !fullWidth && styles.inputGroupHalf]}>
        <Text style={styles.inputLabel}>{f.label}{f.required ? ' *' : ''}</Text>
        <TextInput
          style={[styles.input, isFocused && styles.inputFocused]}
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

  const isAddressModal = editMode === 'billing' || editMode === 'shipping';
  const isInvoiceModal = editMode === 'invoice';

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
        {renderInvoiceCard()}
      </ScrollView>

      <Modal
        visible={isAddressModal}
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
              {editMode === 'billing' ? 'Indirizzo di fatturazione' : 'Indirizzo di spedizione'}
            </Text>
            <View style={{ width: 36 }} />
          </View>

          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={{ paddingBottom: 40, paddingHorizontal: 20 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {editMode === 'shipping' && isAddressFilled(billingAddress) && (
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
              onPress={handleSaveAddress}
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

      <Modal
        visible={isInvoiceModal}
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
            <Text style={styles.modalTitle}>Dati di fatturazione</Text>
            <View style={{ width: 36 }} />
          </View>

          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={{ paddingBottom: 40, paddingHorizontal: 20 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.formFields}>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Partita IVA *</Text>
                <TextInput
                  style={[styles.input, focusedField === 'vat' && styles.inputFocused]}
                  value={invoiceVat}
                  onChangeText={v => setInvoiceVat(v.replace(/\D/g, '').slice(0, 11))}
                  placeholder="12345678901"
                  placeholderTextColor={Colors.dark.textTertiary}
                  keyboardType="numeric"
                  maxLength={11}
                  onFocus={() => setFocusedField('vat')}
                  onBlur={() => setFocusedField(null)}
                />
                <Text style={styles.fieldHint}>11 cifre numeriche</Text>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Codice Destinatario (SDI)</Text>
                <TextInput
                  style={[styles.input, focusedField === 'sdi' && styles.inputFocused]}
                  value={invoiceSdi}
                  onChangeText={v => setInvoiceSdi(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7))}
                  placeholder="ABC1234"
                  placeholderTextColor={Colors.dark.textTertiary}
                  autoCapitalize="characters"
                  maxLength={7}
                  onFocus={() => setFocusedField('sdi')}
                  onBlur={() => setFocusedField(null)}
                />
                <Text style={styles.fieldHint}>7 caratteri alfanumerici</Text>
              </View>

              <View style={styles.separator}>
                <View style={styles.separatorLine} />
                <Text style={styles.separatorText}>oppure</Text>
                <View style={styles.separatorLine} />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>PEC (alternativa al codice SDI)</Text>
                <TextInput
                  style={[styles.input, focusedField === 'pec' && styles.inputFocused]}
                  value={invoicePec}
                  onChangeText={setInvoicePec}
                  placeholder="azienda@pec.it"
                  placeholderTextColor={Colors.dark.textTertiary}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  onFocus={() => setFocusedField('pec')}
                  onBlur={() => setFocusedField(null)}
                />
              </View>
            </View>

            <Pressable
              style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
              onPress={handleSaveInvoice}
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
  invoiceSummary: {
    paddingLeft: 46,
    gap: 6,
  },
  invoiceSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  invoiceSummaryLabel: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
  },
  invoiceSummaryValue: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  invoiceActions: {
    flexDirection: 'row',
    gap: 10,
  },
  deleteBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: `${Colors.dark.error}15`,
    alignItems: 'center',
    justifyContent: 'center',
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
