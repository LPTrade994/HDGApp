import { useState, useCallback, useEffect } from 'react';
import { StyleSheet, Text, View, ScrollView, TextInput, Pressable, ActivityIndicator, Platform, Alert, Modal, KeyboardAvoidingView, Switch } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import AddressAutocomplete from '@/components/AddressAutocomplete';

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

function getMetaValue(metaData: any[] | undefined, key: string): string {
  if (!metaData) return '';
  const meta = metaData.find((m: any) => m.key === key);
  return meta?.value || '';
}

function addressesMatch(a: AddressFields, b: AddressFields): boolean {
  return a.first_name === b.first_name &&
    a.last_name === b.last_name &&
    a.address_1 === b.address_1 &&
    a.city === b.city &&
    a.postcode === b.postcode &&
    a.country === b.country;
}

export default function AddressesScreen() {
  const insets = useSafeAreaInsets();
  const { customer, isLoggedIn, updateCustomer } = useAuth();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPadding = Platform.OS === 'web' ? 34 : insets.bottom;

  const [editMode, setEditMode] = useState<AddressType | null>(null);
  const [formData, setFormData] = useState<AddressFields>({ ...EMPTY_ADDRESS });
  const [saving, setSaving] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const [invoiceVat, setInvoiceVat] = useState('');
  const [invoiceSdi, setInvoiceSdi] = useState('');
  const [invoicePec, setInvoicePec] = useState('');

  const billingAddress = getAddressFromCustomer(customer, 'billing');
  const shippingAddress = getAddressFromCustomer(customer, 'shipping');

  const savedVat = getMetaValue(customer?.meta_data, 'billing_vat_number');
  const savedSdi = getMetaValue(customer?.meta_data, 'billing_sdi_code');
  const savedPec = getMetaValue(customer?.meta_data, 'billing_pec');
  const hasInvoiceData = !!savedVat;

  const billingFilled = isAddressFilled(billingAddress);
  const shippingFilled = isAddressFilled(shippingAddress);
  const sameAddress = billingFilled && shippingFilled && addressesMatch(billingAddress, shippingAddress);

  const openEdit = useCallback((type: AddressType) => {
    setFocusedField(null);
    const addr = type === 'billing' ? billingAddress : shippingAddress;
    setFormData({ ...addr });
    if (type === 'billing') {
      setInvoiceVat(savedVat);
      setInvoiceSdi(savedSdi);
      setInvoicePec(savedPec);
    }
    setEditMode(type);
  }, [customer]);

  const closeEdit = () => {
    setEditMode(null);
    setFocusedField(null);
  };

  const updateField = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleCopyBillingToShipping = async () => {
    if (!billingFilled) {
      Alert.alert('Indirizzo mancante', 'Inserisci prima l\'indirizzo di fatturazione.');
      return;
    }
    setSaving(true);
    try {
      const shippingData = {
        first_name: billingAddress.first_name,
        last_name: billingAddress.last_name,
        company: billingAddress.company,
        address_1: billingAddress.address_1,
        address_2: billingAddress.address_2,
        city: billingAddress.city,
        state: billingAddress.state,
        postcode: billingAddress.postcode,
        country: billingAddress.country,
      };
      await updateCustomer({ shipping: shippingData });
      Alert.alert('Fatto', 'Indirizzo di spedizione impostato uguale a quello di fatturazione.');
    } catch (e: any) {
      Alert.alert('Errore', 'Impossibile aggiornare l\'indirizzo.');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!editMode) return;
    if (!formData.first_name || !formData.last_name || !formData.address_1 || !formData.city || !formData.postcode || !formData.country) {
      Alert.alert('Campi obbligatori', 'Compila nome, cognome, indirizzo, città, CAP e paese.');
      return;
    }
    if (!/\d/.test(formData.address_1)) {
      Alert.alert('Dati mancanti', 'L\'indirizzo deve includere il numero civico.');
      return;
    }
    if (editMode === 'billing' && !formData.email) {
      Alert.alert('Campi obbligatori', 'L\'email è obbligatoria per l\'indirizzo di fatturazione.');
      return;
    }

    if (editMode === 'billing' && invoiceVat.trim()) {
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
    }

    setSaving(true);
    try {
      const payload: any = {};
      payload[editMode] = formData;

      if (editMode === 'billing') {
        payload.meta_data = [
          { key: 'billing_vat_number', value: invoiceVat.trim() },
          { key: 'billing_sdi_code', value: invoiceSdi.trim().toUpperCase() },
          { key: 'billing_pec', value: invoicePec.trim().toLowerCase() },
        ];
      }

      await updateCustomer(payload);
      Alert.alert('Salvato', `Indirizzo di ${editMode === 'billing' ? 'fatturazione' : 'spedizione'} aggiornato.`);
      closeEdit();
    } catch (e: any) {
      Alert.alert('Errore', 'Impossibile salvare l\'indirizzo.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteInvoiceData = () => {
    Alert.alert(
      'Rimuovi dati fiscali',
      'Vuoi rimuovere P.IVA, SDI e PEC dal tuo account?',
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
              Alert.alert('Rimosso', 'Dati fiscali rimossi.');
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
    { key: 'address_1', label: 'Indirizzo e N. Civico', required: true },
    { key: 'address_2', label: 'Interno / Scala' },
    { key: 'city', label: 'Città', required: true, half: true },
    { key: 'state', label: 'Provincia', half: true },
    { key: 'postcode', label: 'CAP', required: true, keyboard: 'numeric', half: true },
    { key: 'country', label: 'Paese', required: true, half: true },
    { key: 'email', label: 'Email', required: true, keyboard: 'email-address', billingOnly: true },
    { key: 'phone', label: 'Telefono', keyboard: 'phone-pad', billingOnly: true },
  ];

  const filteredFields = addressFields.filter(f => !f.billingOnly || editMode === 'billing');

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
          placeholder={f.label}
          keyboardType={f.keyboard || 'default'}
          autoCapitalize={f.key === 'email' ? 'none' : 'sentences'}
          onFocus={() => setFocusedField(f.key)}
          onBlur={() => setFocusedField(null)}
        />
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

  const renderBillingCard = () => {
    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardIconWrap}>
            <Ionicons name="receipt-outline" size={18} color={Colors.dark.accent} />
          </View>
          <View style={styles.cardTitleWrap}>
            <Text style={styles.cardTitle}>Fatturazione</Text>
            {hasInvoiceData && (
              <View style={styles.invoiceBadge}>
                <Ionicons name="document-text" size={10} color={Colors.dark.accent} />
                <Text style={styles.invoiceBadgeText}>Dati fiscali</Text>
              </View>
            )}
          </View>
        </View>

        {billingFilled ? (
          <View style={styles.cardBody}>
            <Text style={styles.addressPreview}>{formatAddress(billingAddress)}</Text>
            {hasInvoiceData && (
              <View style={styles.invoicePreview}>
                <View style={styles.invoicePreviewRow}>
                  <Text style={styles.invoiceLabel}>P.IVA</Text>
                  <Text style={styles.invoiceValue}>{savedVat}</Text>
                </View>
                {savedSdi ? (
                  <View style={styles.invoicePreviewRow}>
                    <Text style={styles.invoiceLabel}>SDI</Text>
                    <Text style={styles.invoiceValue}>{savedSdi}</Text>
                  </View>
                ) : null}
                {savedPec ? (
                  <View style={styles.invoicePreviewRow}>
                    <Text style={styles.invoiceLabel}>PEC</Text>
                    <Text style={styles.invoiceValue}>{savedPec}</Text>
                  </View>
                ) : null}
              </View>
            )}
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="add-circle-outline" size={28} color={Colors.dark.textTertiary} />
            <Text style={styles.emptyCardText}>Nessun indirizzo inserito</Text>
          </View>
        )}

        <View style={styles.cardActions}>
          <Pressable style={styles.actionBtn} onPress={() => openEdit('billing')}>
            <Ionicons name={billingFilled ? 'create-outline' : 'add'} size={16} color={Colors.dark.accent} />
            <Text style={styles.actionBtnText}>{billingFilled ? 'Modifica' : 'Aggiungi'}</Text>
          </Pressable>
          {hasInvoiceData && (
            <Pressable style={styles.actionBtnDanger} onPress={handleDeleteInvoiceData}>
              <Ionicons name="trash-outline" size={16} color={Colors.dark.error} />
            </Pressable>
          )}
        </View>
      </View>
    );
  };

  const renderShippingCard = () => {
    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardIconWrap}>
            <Ionicons name="car-outline" size={18} color={Colors.dark.accent} />
          </View>
          <Text style={styles.cardTitle}>Spedizione</Text>
        </View>

        {sameAddress && shippingFilled ? (
          <View style={styles.sameAddressRow}>
            <Ionicons name="checkmark-circle" size={18} color={Colors.dark.success} />
            <Text style={styles.sameAddressText}>Stesso indirizzo di fatturazione</Text>
          </View>
        ) : shippingFilled ? (
          <Text style={styles.addressPreview}>{formatAddress(shippingAddress)}</Text>
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="add-circle-outline" size={28} color={Colors.dark.textTertiary} />
            <Text style={styles.emptyCardText}>Nessun indirizzo inserito</Text>
          </View>
        )}

        <View style={styles.cardActions}>
          {billingFilled && !sameAddress && (
            <Pressable style={styles.actionBtn} onPress={handleCopyBillingToShipping}>
              <Ionicons name="copy-outline" size={16} color={Colors.dark.accent} />
              <Text style={styles.actionBtnText}>Usa fatturazione</Text>
            </Pressable>
          )}
          <Pressable style={[styles.actionBtn, { flex: 1 }]} onPress={() => openEdit('shipping')}>
            <Ionicons name={shippingFilled ? 'create-outline' : 'add'} size={16} color={Colors.dark.accent} />
            <Text style={styles.actionBtnText}>{shippingFilled ? 'Modifica' : 'Aggiungi'}</Text>
          </Pressable>
        </View>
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
        {renderBillingCard()}
        {renderShippingCard()}
      </ScrollView>

      <Modal
        visible={editMode !== null}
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

          <View style={styles.modalHeader}>
            <Pressable style={styles.modalCloseBtn} onPress={closeEdit}>
              <Ionicons name="close" size={20} color={Colors.dark.textSecondary} />
            </Pressable>
            <Text style={styles.modalTitle}>
              {editMode === 'billing' ? 'Fatturazione' : 'Spedizione'}
            </Text>
            <View style={{ width: 36 }} />
          </View>

          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {editMode === 'shipping' && billingFilled && (
              <Pressable style={styles.copyBillingBtn} onPress={() => {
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
              }}>
                <Ionicons name="copy-outline" size={16} color={Colors.dark.accent} />
                <Text style={styles.copyBillingText}>Copia da fatturazione</Text>
              </Pressable>
            )}

            <AddressAutocomplete
              focusedField={focusedField}
              onFocusChange={setFocusedField}
              onSelect={(addr) => {
                setFormData(prev => ({
                  ...prev,
                  address_1: addr.address_1,
                  city: addr.city,
                  state: addr.state,
                  postcode: addr.postcode,
                  country: addr.country,
                }));
              }}
            />

            <Text style={styles.sectionLabel}>Indirizzo</Text>
            <View style={styles.formFields}>
              {renderFieldRows()}
            </View>

            {editMode === 'billing' && (
              <>
                <View style={styles.invoiceDivider}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerLabel}>Dati fiscali (opzionale)</Text>
                  <View style={styles.dividerLine} />
                </View>

                <Text style={styles.invoiceHint}>
                  Compila per ricevere fattura elettronica al checkout
                </Text>

                <View style={styles.formFields}>
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Partita IVA</Text>
                    <TextInput
                      style={[styles.input, focusedField === 'vat' && styles.inputFocused]}
                      value={invoiceVat}
                      onChangeText={v => setInvoiceVat(v.replace(/\D/g, '').slice(0, 11))}
                      placeholder="11 cifre"
                      placeholderTextColor={Colors.dark.textTertiary}
                      keyboardType="numeric"
                      maxLength={11}
                      onFocus={() => setFocusedField('vat')}
                      onBlur={() => setFocusedField(null)}
                    />
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Codice Destinatario (SDI)</Text>
                    <TextInput
                      style={[styles.input, focusedField === 'sdi' && styles.inputFocused]}
                      value={invoiceSdi}
                      onChangeText={v => setInvoiceSdi(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7))}
                      placeholder="7 caratteri"
                      placeholderTextColor={Colors.dark.textTertiary}
                      autoCapitalize="characters"
                      maxLength={7}
                      onFocus={() => setFocusedField('sdi')}
                      onBlur={() => setFocusedField(null)}
                    />
                  </View>

                  <View style={styles.orDivider}>
                    <View style={styles.orLine} />
                    <Text style={styles.orText}>oppure</Text>
                    <View style={styles.orLine} />
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>PEC</Text>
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
              </>
            )}

            <Pressable
              style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.saveBtnText}>Salva</Text>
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
  card: {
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
  cardTitleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  invoiceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.dark.accentLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  invoiceBadgeText: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.accent,
  },
  cardBody: {
    gap: 12,
  },
  addressPreview: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
    lineHeight: 22,
    paddingLeft: 46,
  },
  invoicePreview: {
    paddingLeft: 46,
    gap: 4,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: Colors.dark.border,
  },
  invoicePreviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  invoiceLabel: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
  },
  invoiceValue: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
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
  cardActions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.dark.accentLight,
  },
  actionBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.accent,
  },
  actionBtnDanger: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: `${Colors.dark.error}15`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sameAddressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 46,
    paddingVertical: 8,
  },
  sameAddressText: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.success,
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
    paddingTop: 4,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  modalCloseBtn: {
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
  },
  modalContent: {
    padding: 20,
    paddingBottom: 40,
    gap: 16,
  },
  copyBillingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.dark.accentLight,
  },
  copyBillingText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.accent,
  },
  sectionLabel: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.textSecondary,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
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
  invoiceDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.dark.border,
  },
  dividerLabel: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.textSecondary,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  invoiceHint: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
    textAlign: 'center',
  },
  orDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 2,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.dark.border,
  },
  orText: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
  },
  saveBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.dark.accent,
    paddingVertical: 16,
    borderRadius: 14,
    marginTop: 8,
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
