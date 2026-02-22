import { useState } from 'react';
import { StyleSheet, Text, View, ScrollView, TextInput, Pressable, ActivityIndicator, Platform, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Colors from '@/constants/colors';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest } from '@/lib/query-client';

export default function CheckoutScreen() {
  const insets = useSafeAreaInsets();
  const { items, total, clearCart } = useCart();
  const { customer, isLoggedIn } = useAuth();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPadding = Platform.OS === 'web' ? 34 : insets.bottom;
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [orderId, setOrderId] = useState<number | null>(null);

  const [billing, setBilling] = useState({
    first_name: customer?.billing?.first_name || customer?.first_name || '',
    last_name: customer?.billing?.last_name || customer?.last_name || '',
    email: customer?.billing?.email || customer?.email || '',
    phone: customer?.billing?.phone || '',
    address_1: customer?.billing?.address_1 || '',
    city: customer?.billing?.city || '',
    postcode: customer?.billing?.postcode || '',
    country: customer?.billing?.country || 'IT',
  });

  const shipping = total >= 39.99 ? 0 : 5.99;
  const grandTotal = total + shipping;

  const handleOrder = async () => {
    if (!billing.first_name || !billing.last_name || !billing.email || !billing.address_1 || !billing.city || !billing.postcode) {
      Alert.alert('Dati mancanti', 'Compila tutti i campi obbligatori.');
      return;
    }

    setLoading(true);
    try {
      const orderData = {
        payment_method: 'cod',
        payment_method_title: 'Pagamento alla consegna',
        set_paid: false,
        customer_id: customer?.id || 0,
        billing: { ...billing, state: '', country: 'IT' },
        shipping: { ...billing, state: '', country: 'IT' },
        line_items: items.map(item => ({
          product_id: item.id,
          quantity: item.quantity,
        })),
        shipping_lines: shipping > 0 ? [{
          method_id: 'flat_rate',
          method_title: 'Spedizione standard',
          total: shipping.toFixed(2),
        }] : [{
          method_id: 'free_shipping',
          method_title: 'Spedizione gratuita',
          total: '0.00',
        }],
      };

      const res = await apiRequest('POST', '/api/orders', orderData);
      const order = await res.json();
      setOrderId(order.id);
      setSuccess(true);
      clearCart();
    } catch (e: any) {
      Alert.alert('Errore', 'Impossibile completare l\'ordine. Riprova.');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <View style={[styles.container, styles.centered]}>
        <View style={styles.successIcon}>
          <Ionicons name="checkmark" size={48} color="#fff" />
        </View>
        <Text style={styles.successTitle}>Ordine confermato!</Text>
        <Text style={styles.successSubtitle}>
          Ordine #{orderId} creato con successo
        </Text>
        <Pressable style={styles.successBtn} onPress={() => router.dismissAll()}>
          <Text style={styles.successBtnText}>Torna alla Home</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Colors.dark.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Checkout</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 120 + bottomPadding }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Dati di fatturazione</Text>
          <View style={styles.row}>
            <View style={[styles.inputGroup, { flex: 1 }]}>
              <Text style={styles.inputLabel}>Nome *</Text>
              <TextInput
                style={styles.input}
                value={billing.first_name}
                onChangeText={v => setBilling(b => ({ ...b, first_name: v }))}
                placeholderTextColor={Colors.dark.textTertiary}
              />
            </View>
            <View style={[styles.inputGroup, { flex: 1 }]}>
              <Text style={styles.inputLabel}>Cognome *</Text>
              <TextInput
                style={styles.input}
                value={billing.last_name}
                onChangeText={v => setBilling(b => ({ ...b, last_name: v }))}
                placeholderTextColor={Colors.dark.textTertiary}
              />
            </View>
          </View>
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Email *</Text>
            <TextInput
              style={styles.input}
              value={billing.email}
              onChangeText={v => setBilling(b => ({ ...b, email: v }))}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholderTextColor={Colors.dark.textTertiary}
            />
          </View>
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Telefono</Text>
            <TextInput
              style={styles.input}
              value={billing.phone}
              onChangeText={v => setBilling(b => ({ ...b, phone: v }))}
              keyboardType="phone-pad"
              placeholderTextColor={Colors.dark.textTertiary}
            />
          </View>
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Indirizzo *</Text>
            <TextInput
              style={styles.input}
              value={billing.address_1}
              onChangeText={v => setBilling(b => ({ ...b, address_1: v }))}
              placeholderTextColor={Colors.dark.textTertiary}
            />
          </View>
          <View style={styles.row}>
            <View style={[styles.inputGroup, { flex: 2 }]}>
              <Text style={styles.inputLabel}>Citt&agrave; *</Text>
              <TextInput
                style={styles.input}
                value={billing.city}
                onChangeText={v => setBilling(b => ({ ...b, city: v }))}
                placeholderTextColor={Colors.dark.textTertiary}
              />
            </View>
            <View style={[styles.inputGroup, { flex: 1 }]}>
              <Text style={styles.inputLabel}>CAP *</Text>
              <TextInput
                style={styles.input}
                value={billing.postcode}
                onChangeText={v => setBilling(b => ({ ...b, postcode: v }))}
                keyboardType="numeric"
                placeholderTextColor={Colors.dark.textTertiary}
              />
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Riepilogo ordine</Text>
          {items.map(item => (
            <View key={item.id} style={styles.summaryItem}>
              <Text style={styles.summaryItemName} numberOfLines={1}>
                {item.name} x{item.quantity}
              </Text>
              <Text style={styles.summaryItemPrice}>
                {(parseFloat(item.price || '0') * item.quantity).toFixed(2)} &euro;
              </Text>
            </View>
          ))}
          <View style={styles.divider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Spedizione</Text>
            <Text style={[styles.summaryItemPrice, shipping === 0 && { color: Colors.dark.success }]}>
              {shipping === 0 ? 'Gratuita' : `${shipping.toFixed(2)} \u20AC`}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.summaryItem}>
            <Text style={styles.totalLabel}>Totale</Text>
            <Text style={styles.totalPrice}>{grandTotal.toFixed(2)} &euro;</Text>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.bottomBar, { paddingBottom: bottomPadding + 12 }]}>
        <Pressable
          style={[styles.orderBtn, loading && styles.orderBtnDisabled]}
          onPress={handleOrder}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Ionicons name="lock-closed" size={18} color="#fff" />
              <Text style={styles.orderBtnText}>Conferma ordine</Text>
            </>
          )}
        </Pressable>
      </View>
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
    gap: 16,
    padding: 24,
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
  section: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
    marginBottom: 4,
  },
  row: {
    flexDirection: 'row',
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
  summaryItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  summaryItemName: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
    flex: 1,
    marginRight: 16,
  },
  summaryItemPrice: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.text,
  },
  summaryLabel: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.dark.border,
    marginVertical: 6,
  },
  totalLabel: {
    fontSize: 17,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
  },
  totalPrice: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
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
  orderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.dark.accent,
    paddingVertical: 16,
    borderRadius: 14,
  },
  orderBtnDisabled: {
    opacity: 0.6,
  },
  orderBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  successIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.dark.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: {
    fontSize: 24,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
  },
  successSubtitle: {
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
  },
  successBtn: {
    backgroundColor: Colors.dark.accent,
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 8,
  },
  successBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
});
