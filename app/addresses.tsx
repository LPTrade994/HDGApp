import { useState } from 'react';
import { StyleSheet, Text, View, ScrollView, TextInput, Pressable, ActivityIndicator, Platform, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';

export default function AddressesScreen() {
  const insets = useSafeAreaInsets();
  const { customer, isLoggedIn, updateCustomer } = useAuth();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPadding = Platform.OS === 'web' ? 34 : insets.bottom;
  const [activeTab, setActiveTab] = useState<'billing' | 'shipping'>('billing');
  const [saving, setSaving] = useState(false);
  const [edited, setEdited] = useState(false);

  const [billing, setBilling] = useState({
    first_name: customer?.billing?.first_name || '',
    last_name: customer?.billing?.last_name || '',
    company: customer?.billing?.company || '',
    address_1: customer?.billing?.address_1 || '',
    address_2: customer?.billing?.address_2 || '',
    city: customer?.billing?.city || '',
    state: customer?.billing?.state || '',
    postcode: customer?.billing?.postcode || '',
    country: customer?.billing?.country || 'IT',
    email: customer?.billing?.email || customer?.email || '',
    phone: customer?.billing?.phone || '',
  });

  const [shipping, setShipping] = useState({
    first_name: customer?.shipping?.first_name || '',
    last_name: customer?.shipping?.last_name || '',
    company: customer?.shipping?.company || '',
    address_1: customer?.shipping?.address_1 || '',
    address_2: customer?.shipping?.address_2 || '',
    city: customer?.shipping?.city || '',
    state: customer?.shipping?.state || '',
    postcode: customer?.shipping?.postcode || '',
    country: customer?.shipping?.country || 'IT',
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateCustomer({ billing: billing as any, shipping: shipping as any });
      setEdited(false);
      Alert.alert('Salvato', 'Indirizzi aggiornati con successo.');
    } catch (e: any) {
      Alert.alert('Errore', 'Impossibile salvare gli indirizzi.');
    } finally {
      setSaving(false);
    }
  };

  const updateField = (type: 'billing' | 'shipping', field: string, value: string) => {
    setEdited(true);
    if (type === 'billing') {
      setBilling(prev => ({ ...prev, [field]: value }));
    } else {
      setShipping(prev => ({ ...prev, [field]: value }));
    }
  };

  const renderForm = (type: 'billing' | 'shipping') => {
    const data = type === 'billing' ? billing : shipping;
    const fields = [
      { key: 'first_name', label: 'Nome', required: true },
      { key: 'last_name', label: 'Cognome', required: true },
      { key: 'company', label: 'Azienda' },
      { key: 'address_1', label: 'Indirizzo', required: true },
      { key: 'address_2', label: 'Indirizzo 2' },
      { key: 'city', label: 'Città', required: true },
      { key: 'state', label: 'Provincia' },
      { key: 'postcode', label: 'CAP', required: true, keyboard: 'numeric' as const },
      { key: 'country', label: 'Paese', required: true },
    ];
    if (type === 'billing') {
      fields.push(
        { key: 'email', label: 'Email', required: true },
        { key: 'phone', label: 'Telefono', required: false },
      );
    }

    return (
      <View style={styles.formSection}>
        {fields.map(f => (
          <View key={f.key} style={styles.inputGroup}>
            <Text style={styles.inputLabel}>{f.label}{f.required ? ' *' : ''}</Text>
            <TextInput
              style={styles.input}
              value={(data as any)[f.key] || ''}
              onChangeText={v => updateField(type, f.key, v)}
              placeholderTextColor={Colors.dark.textTertiary}
              keyboardType={(f as any).keyboard || 'default'}
              autoCapitalize={f.key === 'email' ? 'none' : 'sentences'}
            />
          </View>
        ))}
      </View>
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

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Colors.dark.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Indirizzi</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.tabs}>
        <Pressable
          style={[styles.tab, activeTab === 'billing' && styles.tabActive]}
          onPress={() => setActiveTab('billing')}
        >
          <Ionicons name="receipt-outline" size={16} color={activeTab === 'billing' ? Colors.dark.accent : Colors.dark.textTertiary} />
          <Text style={[styles.tabText, activeTab === 'billing' && styles.tabTextActive]}>Fatturazione</Text>
        </Pressable>
        <Pressable
          style={[styles.tab, activeTab === 'shipping' && styles.tabActive]}
          onPress={() => setActiveTab('shipping')}
        >
          <Ionicons name="car-outline" size={16} color={activeTab === 'shipping' ? Colors.dark.accent : Colors.dark.textTertiary} />
          <Text style={[styles.tabText, activeTab === 'shipping' && styles.tabTextActive]}>Spedizione</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 100 + bottomPadding }}
        showsVerticalScrollIndicator={false}
      >
        {renderForm(activeTab)}
      </ScrollView>

      {edited && (
        <View style={[styles.bottomBar, { paddingBottom: bottomPadding + 12 }]}>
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
                <Text style={styles.saveBtnText}>Salva indirizzi</Text>
              </>
            )}
          </Pressable>
        </View>
      )}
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
  tabs: {
    flexDirection: 'row',
    marginHorizontal: 20,
    backgroundColor: Colors.dark.card,
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  tabActive: {
    backgroundColor: Colors.dark.cardElevated,
  },
  tabText: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.textTertiary,
  },
  tabTextActive: {
    color: Colors.dark.accent,
  },
  scroll: {
    flex: 1,
  },
  formSection: {
    paddingHorizontal: 20,
    gap: 12,
  },
  inputGroup: {
    gap: 4,
  },
  inputLabel: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.textSecondary,
  },
  input: {
    backgroundColor: Colors.dark.card,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.text,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 14,
    backgroundColor: Colors.dark.background,
    borderTopWidth: 1,
    borderTopColor: Colors.dark.border,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.dark.accent,
    paddingVertical: 16,
    borderRadius: 14,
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
