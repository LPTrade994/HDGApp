import { useState, useEffect } from 'react';
import { StyleSheet, Text, View, ScrollView, TextInput, Pressable, ActivityIndicator, Platform, Alert, Switch, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import * as WebBrowser from 'expo-web-browser';
import Colors from '@/constants/colors';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest, getQueryFn } from '@/lib/query-client';
import AddressAutocomplete from '@/components/AddressAutocomplete';
import ProductCard from '@/components/ProductCard';

interface ShippingMethod {
  id: number;
  method_id: string;
  title: string;
  cost: number;
  eligible: boolean;
  min_amount: number | null;
}

const PAYMENT_ICONS: Record<string, { icon: string; color?: string }> = {
  'revolut_cc': { icon: 'card-outline', color: Colors.dark.accent },
  'revolut_payment_request': { icon: 'wallet-outline', color: '#fff' },
  'ppcp-gateway': { icon: 'logo-paypal', color: '#0070BA' },
  'scalapay': { icon: 'timer-outline', color: '#6B4EFF' },
  'klarna_payments': { icon: 'time-outline', color: '#FFB3C7' },
  'bacs': { icon: 'business-outline' },
  'cod': { icon: 'cash-outline', color: Colors.dark.success },
  'cheque': { icon: 'storefront-outline', color: Colors.dark.warning },
};

const EXPRESS_GATEWAY_IDS = ['revolut_payment_request'];

const EXPRESS_GATEWAY_LABELS: Record<string, { label: string; sublabel: string }> = {
  'revolut_payment_request': {
    label: 'Apple Pay / Google Pay',
    sublabel: 'Paga con il wallet del tuo dispositivo',
  },
};

function getPaymentIcon(id: string) {
  return PAYMENT_ICONS[id] || { icon: 'wallet-outline' };
}

const emptyAddress = {
  first_name: '',
  last_name: '',
  company: '',
  email: '',
  phone: '',
  address_1: '',
  address_2: '',
  city: '',
  state: '',
  postcode: '',
  country: 'IT',
};

export default function CheckoutScreen() {
  const insets = useSafeAreaInsets();
  const { items, total, clearCart } = useCart();
  const { customer, isLoggedIn, updateCustomer } = useAuth();
  const params = useLocalSearchParams<{ guest?: string }>();
  const isGuest = params.guest === 'true' || !isLoggedIn;
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPadding = Platform.OS === 'web' ? 34 : insets.bottom;

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [orderedProductIds, setOrderedProductIds] = useState<number[]>([]);
  const [orderId, setOrderId] = useState<number | null>(null);
  const [paymentUrl, setPaymentUrl] = useState<string | null>(null);
  const [orderStatus, setOrderStatus] = useState<string>('pending');
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<string>('');
  const [selectedShipping, setSelectedShipping] = useState<string>('');
  const [sameAsShipping, setSameAsShipping] = useState(true);
  const [orderNotes, setOrderNotes] = useState('');
  const [editingBilling, setEditingBilling] = useState(isGuest);
  const [editingShipping, setEditingShipping] = useState(true);
  const [wantInvoice, setWantInvoice] = useState(false);
  const [invoiceVat, setInvoiceVat] = useState('');
  const [invoiceSdi, setInvoiceSdi] = useState('');
  const [invoicePec, setInvoicePec] = useState('');

  const [billing, setBilling] = useState({ ...emptyAddress });
  const [shipping, setShipping] = useState({ ...emptyAddress });
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [saveBillingToProfile, setSaveBillingToProfile] = useState(false);
  const [saveShippingToProfile, setSaveShippingToProfile] = useState(false);

  useEffect(() => {
    if (customer && !isGuest) {
      const hasBillingAddress = !!customer.billing?.address_1;
      setBilling({
        first_name: customer.billing?.first_name || customer.first_name || '',
        last_name: customer.billing?.last_name || customer.last_name || '',
        company: customer.billing?.company || '',
        email: customer.billing?.email || customer.email || '',
        phone: customer.billing?.phone || '',
        address_1: customer.billing?.address_1 || '',
        address_2: customer.billing?.address_2 || '',
        city: customer.billing?.city || '',
        state: customer.billing?.state || '',
        postcode: customer.billing?.postcode || '',
        country: customer.billing?.country || 'IT',
      });
      setEditingBilling(!hasBillingAddress);
      if (customer.shipping?.address_1) {
        setShipping({
          first_name: customer.shipping?.first_name || '',
          last_name: customer.shipping?.last_name || '',
          company: customer.shipping?.company || '',
          email: '',
          phone: '',
          address_1: customer.shipping?.address_1 || '',
          address_2: customer.shipping?.address_2 || '',
          city: customer.shipping?.city || '',
          state: customer.shipping?.state || '',
          postcode: customer.shipping?.postcode || '',
          country: customer.shipping?.country || 'IT',
        });
        setEditingShipping(false);
      }
      const meta = customer.meta_data || (customer as any).meta_data;
      if (meta && Array.isArray(meta)) {
        const vat = meta.find((m: any) => m.key === 'billing_vat_number')?.value || '';
        const sdi = meta.find((m: any) => m.key === 'billing_sdi_code')?.value || '';
        const pecVal = meta.find((m: any) => m.key === 'billing_pec')?.value || '';
        if (vat) {
          setInvoiceVat(vat);
          setInvoiceSdi(sdi);
          setInvoicePec(pecVal);
        }
      }
    }
  }, []);

  const gatewaysQuery = useQuery<any[]>({
    queryKey: ['/api/payment-gateways'],
    queryFn: getQueryFn({ on401: 'throw' }),
  });

  const gateways = gatewaysQuery.data || [];

  const destCountry = sameAsShipping ? (billing.country || 'IT') : (shipping.country || 'IT');
  const destPostcode = sameAsShipping ? billing.postcode : shipping.postcode;
  const hasAddress = sameAsShipping ? !!billing.address_1 : !!shipping.address_1;

  const shippingQuery = useQuery<ShippingMethod[]>({
    queryKey: [`/api/shipping-methods?country=${destCountry}&postcode=${destPostcode}&subtotal=${total}`],
    enabled: hasAddress,
  });

  const shippingMethods = (shippingQuery.data || []);
  const availableMethods = shippingMethods.filter(m => m.eligible || m.method_id === 'local_pickup');
  const selectedMethod = shippingMethods.find(m => String(m.id) === selectedShipping);
  const isPickup = selectedMethod?.method_id === 'local_pickup';
  const finalShipping = selectedMethod?.cost ?? 0;
  const grandTotal = total + finalShipping;

  const expressGateways = gateways.filter((g: any) => EXPRESS_GATEWAY_IDS.includes(g.id));
  const hasCompleteBilling = !!(
    billing.first_name && billing.last_name &&
    billing.email && billing.phone &&
    billing.address_1 && billing.city && billing.postcode
  );
  const canExpressCheckout = !isGuest && hasCompleteBilling && expressGateways.length > 0 && availableMethods.length > 0;

  useEffect(() => {
    if (availableMethods.length > 0 && !selectedShipping) {
      const defaultMethod = availableMethods.find(m => m.method_id === 'free_shipping' && m.eligible)
        || availableMethods.find(m => m.method_id === 'flat_rate')
        || availableMethods[0];
      if (defaultMethod) setSelectedShipping(String(defaultMethod.id));
    }
  }, [availableMethods.length, selectedShipping]);

  const validate = (overridePaymentId?: string) => {
    const activePaymentId = overridePaymentId || selectedPayment;
    if (!billing.first_name || !billing.last_name) {
      Alert.alert('Dati mancanti', 'Inserisci nome e cognome.');
      return false;
    }
    if (!billing.email || !billing.email.includes('@')) {
      Alert.alert('Dati mancanti', 'Inserisci un\'email valida.');
      return false;
    }
    if (!billing.phone) {
      Alert.alert('Dati mancanti', 'Inserisci il numero di telefono.');
      return false;
    }
    if (!isPickup) {
      if (!billing.address_1 || !billing.city || !billing.postcode) {
        Alert.alert('Dati mancanti', 'Completa l\'indirizzo di fatturazione.');
        return false;
      }
      if (!/\d/.test(billing.address_1)) {
        Alert.alert('Dati mancanti', 'L\'indirizzo di fatturazione deve includere il numero civico.');
        return false;
      }
      if (!sameAsShipping && (!shipping.address_1 || !shipping.city || !shipping.postcode)) {
        Alert.alert('Dati mancanti', 'Completa l\'indirizzo di spedizione.');
        return false;
      }
      if (!sameAsShipping && !/\d/.test(shipping.address_1)) {
        Alert.alert('Dati mancanti', 'L\'indirizzo di spedizione deve includere il numero civico.');
        return false;
      }
    }
    if (!selectedShipping || !selectedMethod) {
      Alert.alert('Spedizione', 'Seleziona un metodo di spedizione.');
      return false;
    }
    if (!activePaymentId) {
      Alert.alert('Pagamento', 'Seleziona un metodo di pagamento.');
      return false;
    }
    if (wantInvoice) {
      if (!invoiceVat || !/^\d{11}$/.test(invoiceVat)) {
        Alert.alert('Dati fattura', 'La Partita IVA deve essere composta da 11 cifre.');
        return false;
      }
      if (!invoiceSdi && !invoicePec) {
        Alert.alert('Dati fattura', 'Inserisci il Codice Destinatario (SDI) o la PEC.');
        return false;
      }
      if (invoiceSdi && !/^[A-Za-z0-9]{7}$/.test(invoiceSdi)) {
        Alert.alert('Dati fattura', 'Il Codice Destinatario deve essere di 7 caratteri alfanumerici.');
        return false;
      }
    }
    return true;
  };

  const handleOrder = async (overridePaymentId?: string) => {
    const activePaymentId = overridePaymentId || selectedPayment;
    if (!validate(activePaymentId)) return;

    setLoading(true);
    try {
      const selectedGateway = gateways.find((g: any) => g.id === activePaymentId);
      const shippingAddress = sameAsShipping
        ? { ...billing, email: undefined, phone: undefined }
        : { ...shipping };

      const orderData: any = {
        payment_method: activePaymentId,
        payment_method_title: selectedGateway?.title || activePaymentId,
        set_paid: false,
        customer_id: isGuest ? 0 : (customer?.id || 0),
        billing: { ...billing, state: billing.state || '', country: billing.country || 'IT' },
        shipping: isPickup
          ? { ...billing, email: undefined, phone: undefined, state: billing.state || '', country: billing.country || 'IT' }
          : { ...shippingAddress, state: (sameAsShipping ? billing.state : shipping.state) || '', country: (sameAsShipping ? billing.country : shipping.country) || 'IT' },
        line_items: items.map(item => ({
          product_id: item.id,
          quantity: item.quantity,
        })),
        shipping_lines: selectedMethod
          ? [{ method_id: selectedMethod.method_id, method_title: selectedMethod.title, total: selectedMethod.cost.toFixed(2) }]
          : [],
      };

      if (orderNotes.trim()) {
        orderData.customer_note = orderNotes.trim();
      }

      if (wantInvoice) {
        orderData.meta_data = [
          { key: 'billing_vat_number', value: invoiceVat.trim() },
          { key: 'billing_sdi_code', value: invoiceSdi.trim().toUpperCase() },
          { key: 'billing_pec', value: invoicePec.trim().toLowerCase() },
          { key: 'requires_invoice', value: 'yes' },
        ];
      }

      const res = await apiRequest('POST', '/api/orders', orderData);
      const order = await res.json();

      if (order.error) {
        Alert.alert('Errore', order.error);
        return;
      }

      if (!isGuest && customer?.id) {
        const profileUpdate: any = {};
        if (saveBillingToProfile && billing.address_1) {
          profileUpdate.billing = {
            first_name: billing.first_name,
            last_name: billing.last_name,
            company: billing.company,
            email: billing.email,
            phone: billing.phone,
            address_1: billing.address_1,
            address_2: billing.address_2,
            city: billing.city,
            state: billing.state,
            postcode: billing.postcode,
            country: billing.country,
          };
        }
        if (saveShippingToProfile) {
          const shipAddr = sameAsShipping ? billing : shipping;
          if (shipAddr.address_1) {
            profileUpdate.shipping = {
              first_name: shipAddr.first_name,
              last_name: shipAddr.last_name,
              company: shipAddr.company,
              address_1: shipAddr.address_1,
              address_2: shipAddr.address_2,
              city: shipAddr.city,
              state: shipAddr.state,
              postcode: shipAddr.postcode,
              country: shipAddr.country,
            };
          }
        }
        if (Object.keys(profileUpdate).length > 0) {
          try {
            await updateCustomer(profileUpdate);
          } catch {}
        }
      }

      setOrderedProductIds(items.map(item => item.id));
      setOrderId(order.id);
      setPaymentUrl(order.payment_url || null);
      setOrderStatus(order.status || 'pending');
      setSuccess(true);
      clearCart();
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }

      const isOnlinePayment = ['revolut_cc', 'revolut_payment_request', 'ppcp-gateway', 'scalapay', 'klarna_payments'].includes(activePaymentId);
      if (isOnlinePayment && order.payment_url && Platform.OS !== 'web') {
        try {
          await WebBrowser.openBrowserAsync(order.payment_url, {
            dismissButtonStyle: 'close',
            presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
          });
          await checkOrderStatus(order.id);
        } catch {}
      }
    } catch (e: any) {
      Alert.alert('Errore', 'Impossibile completare l\'ordine. Riprova.');
    } finally {
      setLoading(false);
    }
  };

  const checkOrderStatus = async (id: number) => {
    setCheckingPayment(true);
    try {
      const res = await apiRequest('GET', `/api/orders/${id}`);
      const orderData = await res.json();
      if (orderData.status) {
        setOrderStatus(orderData.status);
      }
    } catch {}
    setCheckingPayment(false);
  };

  const orderedProductsQuery = useQuery<any[]>({
    queryKey: [`/api/products/batch?ids=${orderedProductIds.join(',')}`],
    enabled: success && orderedProductIds.length > 0,
  });

  const relatedIds = (() => {
    if (!orderedProductsQuery.data) return [];
    const ids = new Set<number>();
    orderedProductsQuery.data.forEach((p: any) => {
      (p.related_ids || []).forEach((rid: number) => {
        if (!orderedProductIds.includes(rid)) ids.add(rid);
      });
    });
    return Array.from(ids).slice(0, 6);
  })();

  const suggestedProductsQuery = useQuery<any[]>({
    queryKey: [`/api/products/batch?ids=${relatedIds.join(',')}`],
    enabled: relatedIds.length > 0,
  });

  const suggestedProducts = suggestedProductsQuery.data || [];

  const handleExpressCheckout = (gatewayId: string) => {
    if (!selectedShipping && availableMethods.length > 0) {
      const best = availableMethods.find(m => m.method_id === 'free_shipping' && m.eligible)
        || availableMethods.find(m => m.method_id === 'flat_rate')
        || availableMethods[0];
      if (best) setSelectedShipping(String(best.id));
    }
    setSelectedPayment(gatewayId);
    handleOrder(gatewayId);
  };

  if (success) {
    const selectedGateway = gateways.find((g: any) => g.id === selectedPayment);
    const needsOnlinePayment = ['revolut_cc', 'revolut_payment_request', 'ppcp-gateway', 'scalapay', 'klarna_payments'].includes(selectedPayment);
    const isPaid = orderStatus === 'processing' || orderStatus === 'completed';
    const isPending = needsOnlinePayment && !isPaid;

    const handleOpenPayment = async () => {
      if (!paymentUrl) return;
      try {
        if (Platform.OS === 'web') {
          window.open(paymentUrl, '_blank');
        } else {
          await WebBrowser.openBrowserAsync(paymentUrl, {
            dismissButtonStyle: 'close',
            presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
          });
          if (orderId) await checkOrderStatus(orderId);
        }
      } catch {}
    };

    const handleCheckStatus = async () => {
      if (orderId) {
        await checkOrderStatus(orderId);
        if (Platform.OS !== 'web') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
      }
    };

    return (
      <ScrollView style={styles.container} contentContainerStyle={[styles.centered, { paddingBottom: bottomPadding + 24 }]}>
        {checkingPayment ? (
          <>
            <ActivityIndicator size="large" color={Colors.dark.accent} />
            <Text style={[styles.successSubtitle, { marginTop: 16 }]}>Verifica pagamento...</Text>
          </>
        ) : (
          <>
            <View style={[styles.successIcon, isPaid ? {} : isPending ? { backgroundColor: Colors.dark.warning } : {}]}>
              <Ionicons name={isPaid ? 'checkmark' : isPending ? 'time' : 'checkmark'} size={48} color="#fff" />
            </View>
            <Text style={styles.successTitle}>
              {isPaid ? 'Pagamento completato!' : isPending ? 'Ordine creato' : 'Ordine confermato!'}
            </Text>
            <Text style={styles.successSubtitle}>
              Ordine #{orderId}{isPaid ? ' — pagamento ricevuto' : ''}
            </Text>
            {isPending && (
              <>
                <View style={styles.paymentNotice}>
                  <Ionicons name="card-outline" size={20} color={Colors.dark.warning} />
                  <Text style={styles.paymentNoticeText}>
                    Completa il pagamento per finalizzare il tuo ordine.
                  </Text>
                </View>
                {paymentUrl && (
                  <Pressable style={styles.payNowBtn} onPress={handleOpenPayment}>
                    <Ionicons name="lock-closed" size={18} color="#fff" />
                    <Text style={styles.payNowBtnText}>Paga ora con {selectedGateway?.title || 'il metodo selezionato'}</Text>
                  </Pressable>
                )}
                <Pressable style={styles.checkStatusBtn} onPress={handleCheckStatus}>
                  <Ionicons name="refresh" size={18} color={Colors.dark.text} />
                  <Text style={styles.checkStatusBtnText}>Verifica pagamento</Text>
                </Pressable>
              </>
            )}
            {isPaid && needsOnlinePayment && (
              <View style={[styles.paymentNotice, { borderColor: 'rgba(52, 199, 89, 0.3)', backgroundColor: 'rgba(52, 199, 89, 0.08)' }]}>
                <Ionicons name="checkmark-circle" size={20} color={Colors.dark.success} />
                <Text style={[styles.paymentNoticeText, { color: Colors.dark.success }]}>
                  Pagamento ricevuto tramite {selectedGateway?.title}. Riceverai una conferma via email.
                </Text>
              </View>
            )}
            {selectedPayment === 'bacs' && (
              <View style={styles.paymentNotice}>
                <Ionicons name="business-outline" size={20} color={Colors.dark.warning} />
                <Text style={styles.paymentNoticeText}>
                  Riceverai i dati per il bonifico bancario via email. L'ordine verrà elaborato dopo la ricezione del pagamento.
                </Text>
              </View>
            )}
            {selectedPayment === 'cod' && (
              <View style={styles.paymentNotice}>
                <Ionicons name="cash-outline" size={20} color={Colors.dark.success} />
                <Text style={styles.paymentNoticeText}>
                  Pagherai al corriere al momento della consegna.
                </Text>
              </View>
            )}
            {isPickup && (
              <View style={styles.paymentNotice}>
                <Ionicons name="storefront-outline" size={20} color={Colors.dark.warning} />
                <Text style={styles.paymentNoticeText}>
                  Ritira il tuo ordine presso la nostra sede. Ti contatteremo per concordare il ritiro.
                </Text>
              </View>
            )}
            {suggestedProducts.length > 0 && (
              <View style={styles.suggestionsSection}>
                <Text style={styles.suggestionsSectionTitle}>Ti potrebbe piacere</Text>
                <FlatList
                  data={suggestedProducts}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyExtractor={(item) => String(item.id)}
                  contentContainerStyle={{ paddingHorizontal: 4 }}
                  ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
                  renderItem={({ item }) => (
                    <ProductCard product={item} size="small" />
                  )}
                />
              </View>
            )}
            <Pressable style={styles.successBtn} onPress={() => router.dismissAll()}>
              <Text style={styles.successBtnText}>Torna alla Home</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    );
  }

  const renderField = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    options?: { keyboard?: any; capitalize?: any; required?: boolean; flex?: number }
  ) => (
    <View style={[styles.inputGroup, options?.flex ? { flex: options.flex } : {}]}>
      <Text style={styles.inputLabel}>{label}{options?.required !== false ? ' *' : ''}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChange}
        keyboardType={options?.keyboard || 'default'}
        autoCapitalize={options?.capitalize || 'words'}
        placeholderTextColor={Colors.dark.textTertiary}
      />
    </View>
  );

  const renderAddressForm = (
    addr: typeof emptyAddress,
    setAddr: (fn: (prev: typeof emptyAddress) => typeof emptyAddress) => void,
    showContact: boolean
  ) => (
    <>
      <AddressAutocomplete
        focusedField={focusedField}
        onFocusChange={setFocusedField}
        onSelect={(result) => {
          setAddr(a => ({
            ...a,
            address_1: result.address_1,
            city: result.city,
            state: result.state,
            postcode: result.postcode,
            country: result.country,
          }));
        }}
      />
      <View style={styles.row}>
        {renderField('Nome', addr.first_name, v => setAddr(a => ({ ...a, first_name: v })), { flex: 1 })}
        {renderField('Cognome', addr.last_name, v => setAddr(a => ({ ...a, last_name: v })), { flex: 1 })}
      </View>
      {showContact && (
        <>
          {renderField('Email', addr.email, v => setAddr(a => ({ ...a, email: v })), { keyboard: 'email-address', capitalize: 'none' })}
          {renderField('Telefono', addr.phone, v => setAddr(a => ({ ...a, phone: v })), { keyboard: 'phone-pad' })}
        </>
      )}
      {renderField('Azienda', addr.company, v => setAddr(a => ({ ...a, company: v })), { required: false })}
      {renderField('Indirizzo e N. Civico', addr.address_1, v => setAddr(a => ({ ...a, address_1: v })))}
      {renderField('Interno / Scala', addr.address_2, v => setAddr(a => ({ ...a, address_2: v })), { required: false })}
      <View style={styles.row}>
        {renderField('Città', addr.city, v => setAddr(a => ({ ...a, city: v })), { flex: 2 })}
        {renderField('Prov.', addr.state, v => setAddr(a => ({ ...a, state: v })), { flex: 1 })}
      </View>
      <View style={styles.row}>
        {renderField('CAP', addr.postcode, v => setAddr(a => ({ ...a, postcode: v })), { keyboard: 'numeric', flex: 1 })}
        {renderField('Paese', addr.country, v => setAddr(a => ({ ...a, country: v })), { flex: 2 })}
      </View>
    </>
  );

  const renderSavedAddressCard = (
    addr: typeof emptyAddress,
    onEdit: () => void,
    showContact: boolean
  ) => (
    <View style={styles.addressCard}>
      <View style={styles.addressCardContent}>
        <View style={styles.addressCardIcon}>
          <Ionicons name="location" size={20} color={Colors.dark.accent} />
        </View>
        <View style={styles.addressCardInfo}>
          <Text style={styles.addressCardName}>
            {addr.first_name} {addr.last_name}
          </Text>
          <Text style={styles.addressCardLine}>
            {addr.address_1}{addr.address_2 ? `, ${addr.address_2}` : ''}
          </Text>
          <Text style={styles.addressCardLine}>
            {addr.postcode} {addr.city} {addr.state ? `(${addr.state})` : ''} — {addr.country}
          </Text>
          {showContact && addr.phone ? (
            <Text style={styles.addressCardContact}>{addr.phone} · {addr.email}</Text>
          ) : null}
        </View>
      </View>
      <Pressable style={styles.addressCardEditBtn} onPress={onEdit}>
        <Ionicons name="create-outline" size={16} color={Colors.dark.accent} />
        <Text style={styles.addressCardEditText}>Modifica</Text>
      </Pressable>
    </View>
  );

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
        contentContainerStyle={{ paddingBottom: 140 + bottomPadding }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {isGuest && (
          <View style={styles.guestBanner}>
            <Ionicons name="person-outline" size={18} color={Colors.dark.textSecondary} />
            <Text style={styles.guestBannerText}>Stai ordinando come ospite</Text>
            <Pressable onPress={() => router.push('/(auth)/login')}>
              <Text style={styles.guestLoginLink}>Accedi</Text>
            </Pressable>
          </View>
        )}

        {expressGateways.length > 0 && (
          <View style={styles.expressSection}>
            <View style={styles.expressSectionHeader}>
              <Ionicons name="flash" size={18} color={Colors.dark.warning} />
              <Text style={styles.expressSectionTitle}>Checkout Express</Text>
            </View>

            {canExpressCheckout ? (
              <>
                <View style={styles.expressReadyInfo}>
                  <Text style={styles.expressReadyTitle}>
                    Tutto pronto — ordina in un tap
                  </Text>
                  <View style={styles.expressChecks}>
                    <View style={styles.expressCheckRow}>
                      <Ionicons name="checkmark-circle" size={16} color={Colors.dark.success} />
                      <Text style={styles.expressCheckText}>
                        {billing.first_name} {billing.last_name} · {billing.email}
                      </Text>
                    </View>
                    <View style={styles.expressCheckRow}>
                      <Ionicons name="checkmark-circle" size={16} color={Colors.dark.success} />
                      <Text style={styles.expressCheckText}>
                        {billing.address_1}, {billing.postcode} {billing.city}
                      </Text>
                    </View>
                    {selectedMethod && (
                      <View style={styles.expressCheckRow}>
                        <Ionicons name="checkmark-circle" size={16} color={Colors.dark.success} />
                        <Text style={styles.expressCheckText}>
                          {selectedMethod.title} {selectedMethod.cost === 0 ? '(gratuita)' : `(${selectedMethod.cost.toFixed(2)} €)`}
                        </Text>
                      </View>
                    )}
                    <View style={styles.expressCheckRow}>
                      <Ionicons name="checkmark-circle" size={16} color={Colors.dark.success} />
                      <Text style={styles.expressCheckText}>
                        Dati di pagamento gestiti dal wallet
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.expressButtons}>
                  {expressGateways.map((gw: any) => {
                    const info = EXPRESS_GATEWAY_LABELS[gw.id];
                    return (
                      <Pressable
                        key={gw.id}
                        style={({ pressed }) => [
                          styles.expressBtn,
                          pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
                        ]}
                        onPress={() => handleExpressCheckout(gw.id)}
                        disabled={loading}
                      >
                        {loading && selectedPayment === gw.id ? (
                          <ActivityIndicator color="#fff" size="small" />
                        ) : (
                          <>
                            <Ionicons name="wallet-outline" size={20} color="#fff" />
                            <Text style={styles.expressBtnText}>
                              {info?.label || gw.title}
                            </Text>
                            <Ionicons name="arrow-forward" size={18} color="rgba(255,255,255,0.6)" />
                          </>
                        )}
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.expressNote}>
                  Nessun modulo da compilare. I dati di pagamento sono gestiti in sicurezza dal tuo wallet digitale.
                </Text>
              </>
            ) : isGuest ? (
              <View style={styles.expressUnavailable}>
                <Text style={styles.expressUnavailableText}>
                  Accedi al tuo account per attivare il checkout express e pagare in un tap.
                </Text>
                <Pressable style={styles.expressLoginBtn} onPress={() => router.push('/(auth)/login')}>
                  <Ionicons name="log-in-outline" size={16} color={Colors.dark.accent} />
                  <Text style={styles.expressLoginBtnText}>Accedi</Text>
                </Pressable>
              </View>
            ) : !hasCompleteBilling ? (
              <View style={styles.expressUnavailable}>
                <Text style={styles.expressUnavailableText}>
                  Compila i tuoi dati una sola volta. Dal prossimo ordine potrai pagare in un tap con Apple Pay.
                </Text>
                <View style={styles.expressMissingList}>
                  {(!billing.first_name || !billing.last_name) && (
                    <View style={styles.expressMissingRow}>
                      <Ionicons name="ellipse-outline" size={14} color={Colors.dark.textTertiary} />
                      <Text style={styles.expressMissingText}>Nome e cognome</Text>
                    </View>
                  )}
                  {(!billing.email) && (
                    <View style={styles.expressMissingRow}>
                      <Ionicons name="ellipse-outline" size={14} color={Colors.dark.textTertiary} />
                      <Text style={styles.expressMissingText}>Email</Text>
                    </View>
                  )}
                  {(!billing.phone) && (
                    <View style={styles.expressMissingRow}>
                      <Ionicons name="ellipse-outline" size={14} color={Colors.dark.textTertiary} />
                      <Text style={styles.expressMissingText}>Telefono</Text>
                    </View>
                  )}
                  {(!billing.address_1 || !billing.city || !billing.postcode) && (
                    <View style={styles.expressMissingRow}>
                      <Ionicons name="ellipse-outline" size={14} color={Colors.dark.textTertiary} />
                      <Text style={styles.expressMissingText}>Indirizzo di spedizione</Text>
                    </View>
                  )}
                </View>
              </View>
            ) : null}
          </View>
        )}

        {expressGateways.length > 0 && (
          <View style={styles.expressDivider}>
            <View style={styles.expressDividerLine} />
            <Text style={styles.expressDividerText}>oppure compila manualmente</Text>
            <View style={styles.expressDividerLine} />
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Dati di fatturazione</Text>
          {!editingBilling && billing.address_1 ? (
            renderSavedAddressCard(billing, () => setEditingBilling(true), true)
          ) : (
            <>
              {renderAddressForm(billing, setBilling, true)}
              {!isGuest && (
                <View style={styles.saveToggleRow}>
                  <Ionicons name="bookmark-outline" size={16} color={saveBillingToProfile ? Colors.dark.accent : Colors.dark.textTertiary} />
                  <Text style={styles.saveToggleText}>
                    {sameAsShipping && !isPickup ? 'Salva indirizzi sul profilo' : 'Salva sul profilo'}
                  </Text>
                  <Switch
                    value={saveBillingToProfile}
                    onValueChange={(val) => {
                      setSaveBillingToProfile(val);
                      if (sameAsShipping) setSaveShippingToProfile(val);
                    }}
                    trackColor={{ false: Colors.dark.border, true: Colors.dark.accent }}
                    thumbColor="#fff"
                  />
                </View>
              )}
            </>
          )}
        </View>

        {!isPickup && (
          <View style={styles.section}>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Spedisci allo stesso indirizzo</Text>
              <Switch
                value={sameAsShipping}
                onValueChange={(val) => {
                  setSameAsShipping(val);
                  if (!val && shipping.address_1) {
                    setEditingShipping(false);
                  }
                }}
                trackColor={{ false: Colors.dark.border, true: Colors.dark.accent }}
                thumbColor="#fff"
              />
            </View>
            {!sameAsShipping && (
              <>
                <Text style={[styles.sectionTitle, { marginTop: 16 }]}>Indirizzo di spedizione</Text>
                {!editingShipping && shipping.address_1 ? (
                  renderSavedAddressCard(shipping, () => setEditingShipping(true), false)
                ) : (
                  <>
                    {renderAddressForm(shipping, setShipping, false)}
                    {!isGuest && (
                      <View style={styles.saveToggleRow}>
                        <Ionicons name="bookmark-outline" size={16} color={saveShippingToProfile ? Colors.dark.accent : Colors.dark.textTertiary} />
                        <Text style={styles.saveToggleText}>Salva sul profilo</Text>
                        <Switch
                          value={saveShippingToProfile}
                          onValueChange={setSaveShippingToProfile}
                          trackColor={{ false: Colors.dark.border, true: Colors.dark.accent }}
                          thumbColor="#fff"
                        />
                      </View>
                    )}
                  </>
                )}
              </>
            )}
          </View>
        )}

        {hasAddress && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Metodo di spedizione</Text>
            {shippingQuery.isLoading ? (
              <ActivityIndicator color={Colors.dark.accent} style={{ paddingVertical: 20 }} />
            ) : availableMethods.length === 0 ? (
              <Text style={styles.noShippingText}>
                {hasAddress ? 'Nessun metodo di spedizione disponibile per questo indirizzo.' : 'Compila l\'indirizzo per vedere i metodi di spedizione.'}
              </Text>
            ) : (
              <View style={styles.paymentList}>
                {availableMethods.map((method) => {
                  const isSelected = selectedShipping === String(method.id);
                  const shippingIcon = method.method_id === 'local_pickup' ? 'storefront-outline'
                    : method.method_id === 'free_shipping' ? 'gift-outline'
                    : 'car-outline';
                  return (
                    <Pressable
                      key={method.id}
                      style={[styles.paymentOption, isSelected && styles.paymentOptionSelected]}
                      onPress={() => setSelectedShipping(String(method.id))}
                    >
                      <View style={styles.paymentOptionLeft}>
                        <View style={[styles.paymentIconWrap, isSelected && styles.paymentIconWrapSelected]}>
                          <Ionicons
                            name={shippingIcon as any}
                            size={20}
                            color={isSelected ? '#fff' : Colors.dark.textSecondary}
                          />
                        </View>
                        <View style={styles.paymentTextWrap}>
                          <Text style={[styles.paymentTitle, isSelected && styles.paymentTitleSelected]}>
                            {method.title}
                          </Text>
                          {method.method_id === 'local_pickup' ? (
                            <Text style={styles.paymentDesc}>San Nicola La Strada (CE)</Text>
                          ) : method.min_amount && method.method_id === 'free_shipping' ? (
                            <Text style={styles.paymentDesc}>Per ordini sopra {method.min_amount.toFixed(2)} €</Text>
                          ) : null}
                        </View>
                      </View>
                      <View style={styles.shippingCostWrap}>
                        <Text style={[styles.shippingCostText, method.cost === 0 && { color: Colors.dark.success }]}>
                          {method.cost === 0 ? 'Gratuita' : `${method.cost.toFixed(2)} €`}
                        </Text>
                        <View style={[styles.paymentRadio, isSelected && styles.paymentRadioSelected]}>
                          {isSelected && <View style={styles.paymentRadioDot} />}
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
                {shippingMethods.some(m => m.method_id === 'free_shipping' && !m.eligible && m.min_amount) && (
                  <View style={styles.freeShippingHint}>
                    <Ionicons name="information-circle-outline" size={16} color={Colors.dark.textTertiary} />
                    <Text style={styles.freeShippingHintText}>
                      Spedizione gratuita per ordini da {shippingMethods.find(m => m.method_id === 'free_shipping')?.min_amount?.toFixed(2)} €
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Metodo di pagamento</Text>
          {gatewaysQuery.isLoading ? (
            <ActivityIndicator color={Colors.dark.accent} style={{ paddingVertical: 20 }} />
          ) : (
            <View style={styles.paymentList}>
              {gateways.map((gw: any) => {
                const pi = getPaymentIcon(gw.id);
                const isSelected = selectedPayment === gw.id;
                const isExpress = EXPRESS_GATEWAY_IDS.includes(gw.id);
                const expressInfo = EXPRESS_GATEWAY_LABELS[gw.id];
                return (
                  <Pressable
                    key={gw.id}
                    style={[styles.paymentOption, isSelected && styles.paymentOptionSelected]}
                    onPress={() => setSelectedPayment(gw.id)}
                  >
                    <View style={styles.paymentOptionLeft}>
                      <View style={[styles.paymentIconWrap, isSelected && styles.paymentIconWrapSelected]}>
                        <Ionicons
                          name={pi.icon as any}
                          size={20}
                          color={isSelected ? '#fff' : (pi.color || Colors.dark.textSecondary)}
                        />
                      </View>
                      <View style={styles.paymentTextWrap}>
                        <View style={styles.paymentTitleRow}>
                          <Text style={[styles.paymentTitle, isSelected && styles.paymentTitleSelected]}>
                            {gw.title}
                          </Text>
                          {isExpress && (
                            <View style={styles.expressBadge}>
                              <Ionicons name="flash" size={10} color={Colors.dark.warning} />
                              <Text style={styles.expressBadgeText}>Express</Text>
                            </View>
                          )}
                        </View>
                        {isExpress && expressInfo ? (
                          <Text style={styles.paymentDesc}>{expressInfo.sublabel}</Text>
                        ) : gw.description ? (
                          <Text style={styles.paymentDesc} numberOfLines={2}>{gw.description}</Text>
                        ) : null}
                      </View>
                    </View>
                    <View style={[styles.radioOuter, isSelected && styles.radioOuterSelected]}>
                      {isSelected && <View style={styles.radioInner} />}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Note ordine</Text>
          <TextInput
            style={[styles.input, styles.notesInput]}
            value={orderNotes}
            onChangeText={setOrderNotes}
            placeholder="Aggiungi note per il tuo ordine (opzionale)"
            placeholderTextColor={Colors.dark.textTertiary}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />
        </View>

        <View style={styles.section}>
          <View style={styles.invoiceToggleRow}>
            <View style={styles.invoiceToggleLeft}>
              <Ionicons name="document-text-outline" size={20} color={Colors.dark.accent} />
              <Text style={styles.sectionTitle}>Richiedi fattura</Text>
            </View>
            <Switch
              value={wantInvoice}
              onValueChange={setWantInvoice}
              trackColor={{ false: Colors.dark.border, true: Colors.dark.accent }}
              thumbColor="#fff"
            />
          </View>
          {wantInvoice && (
            <View style={styles.invoiceFields}>
              <View style={styles.invoiceField}>
                <Text style={styles.invoiceFieldLabel}>Partita IVA *</Text>
                <TextInput
                  style={styles.input}
                  value={invoiceVat}
                  onChangeText={v => setInvoiceVat(v.replace(/\D/g, '').slice(0, 11))}
                  placeholder="12345678901"
                  placeholderTextColor={Colors.dark.textTertiary}
                  keyboardType="numeric"
                  maxLength={11}
                />
              </View>
              <View style={styles.invoiceField}>
                <Text style={styles.invoiceFieldLabel}>Codice Destinatario (SDI)</Text>
                <TextInput
                  style={styles.input}
                  value={invoiceSdi}
                  onChangeText={v => setInvoiceSdi(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7))}
                  placeholder="ABC1234"
                  placeholderTextColor={Colors.dark.textTertiary}
                  autoCapitalize="characters"
                  maxLength={7}
                />
              </View>
              <View style={styles.invoiceField}>
                <Text style={styles.invoiceFieldLabel}>PEC (alternativa al codice SDI)</Text>
                <TextInput
                  style={styles.input}
                  value={invoicePec}
                  onChangeText={setInvoicePec}
                  placeholder="azienda@pec.it"
                  placeholderTextColor={Colors.dark.textTertiary}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Riepilogo ordine</Text>
          {items.map(item => (
            <View key={item.id} style={styles.summaryItem}>
              <Text style={styles.summaryItemName} numberOfLines={1}>
                {item.name} x{item.quantity}
              </Text>
              <Text style={styles.summaryItemPrice}>
                {(parseFloat(item.price || '0') * item.quantity).toFixed(2)} €
              </Text>
            </View>
          ))}
          <View style={styles.divider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Subtotale</Text>
            <Text style={styles.summaryItemPrice}>{total.toFixed(2)} €</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>
              {selectedMethod?.title || (isPickup ? 'Ritiro in sede' : 'Spedizione')}
            </Text>
            <Text style={[styles.summaryItemPrice, finalShipping === 0 && { color: Colors.dark.success }]}>
              {finalShipping === 0 ? 'Gratuita' : `${finalShipping.toFixed(2)} €`}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.summaryItem}>
            <Text style={styles.totalLabel}>Totale</Text>
            <Text style={styles.totalPrice}>{grandTotal.toFixed(2)} €</Text>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.bottomBar, { paddingBottom: bottomPadding + 12 }]}>
        <View style={styles.bottomTotal}>
          <Text style={styles.bottomTotalLabel}>Totale</Text>
          <Text style={styles.bottomTotalValue}>{grandTotal.toFixed(2)} €</Text>
        </View>
        <Pressable
          style={[styles.orderBtn, (loading || !selectedPayment) && styles.orderBtnDisabled]}
          onPress={handleOrder}
          disabled={loading || !selectedPayment}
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
    flexGrow: 1,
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
  guestBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 20,
    marginBottom: 16,
    backgroundColor: Colors.dark.card,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  guestBannerText: {
    flex: 1,
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
  },
  guestLoginLink: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.accent,
  },
  expressSection: {
    marginHorizontal: 20,
    marginBottom: 8,
    backgroundColor: Colors.dark.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 149, 0, 0.2)',
    padding: 18,
    gap: 14,
  },
  expressSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  expressSectionTitle: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
  },
  expressReadyInfo: {
    gap: 10,
  },
  expressReadyTitle: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  expressChecks: {
    gap: 6,
  },
  expressCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  expressCheckText: {
    flex: 1,
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
  },
  expressButtons: {
    gap: 8,
  },
  expressBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#1A1A1A',
    paddingVertical: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#333',
  },
  expressBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
    flex: 1,
    textAlign: 'center',
  },
  expressNote: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
    textAlign: 'center',
    lineHeight: 17,
  },
  expressUnavailable: {
    gap: 10,
  },
  expressUnavailableText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
    lineHeight: 19,
  },
  expressLoginBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: Colors.dark.accentLight,
  },
  expressLoginBtnText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.accent,
  },
  expressMissingList: {
    gap: 4,
    paddingLeft: 2,
  },
  expressMissingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  expressMissingText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
  },
  expressDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 20,
    marginVertical: 16,
    gap: 12,
  },
  expressDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.dark.border,
  },
  expressDividerText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.textTertiary,
  },
  expressBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(255, 149, 0, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  expressBadgeText: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.warning,
  },
  paymentTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addressCard: {
    backgroundColor: Colors.dark.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    padding: 16,
    gap: 12,
  },
  addressCardContent: {
    flexDirection: 'row',
    gap: 12,
  },
  addressCardIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: 'rgba(238, 49, 36, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addressCardInfo: {
    flex: 1,
    gap: 2,
  },
  addressCardName: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  addressCardLine: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
    lineHeight: 18,
  },
  addressCardContact: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
    marginTop: 2,
  },
  addressCardEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(238, 49, 36, 0.1)',
  },
  addressCardEditText: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.accent,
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
  notesInput: {
    minHeight: 80,
    paddingTop: 12,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchLabel: {
    fontSize: 15,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.text,
  },
  saveToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.dark.border,
    gap: 8,
  },
  saveToggleText: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
  },
  noShippingText: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
    textAlign: 'center',
    paddingVertical: 16,
  },
  shippingCostWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  shippingCostText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  freeShippingHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
    paddingTop: 4,
  },
  freeShippingHintText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
  },
  paymentList: {
    gap: 8,
  },
  paymentOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: Colors.dark.card,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  paymentOptionSelected: {
    borderColor: Colors.dark.accent,
    backgroundColor: 'rgba(238, 49, 36, 0.06)',
  },
  paymentOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  paymentIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: Colors.dark.cardElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentIconWrapSelected: {
    backgroundColor: Colors.dark.accent,
  },
  paymentTextWrap: {
    flex: 1,
    gap: 2,
  },
  paymentTitle: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  paymentTitleSelected: {
    color: '#fff',
  },
  paymentDesc: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
    lineHeight: 16,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: Colors.dark.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterSelected: {
    borderColor: Colors.dark.accent,
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: Colors.dark.accent,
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
    gap: 10,
  },
  bottomTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bottomTotalLabel: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.textSecondary,
  },
  bottomTotalValue: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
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
    opacity: 0.5,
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
  paymentNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: Colors.dark.card,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    marginHorizontal: 4,
  },
  paymentNoticeText: {
    flex: 1,
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
    lineHeight: 18,
  },
  payNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.dark.success,
    paddingHorizontal: 28,
    paddingVertical: 16,
    borderRadius: 14,
    marginTop: 4,
    width: '100%',
    maxWidth: 340,
  },
  payNowBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  checkStatusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.dark.cardElevated,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 14,
    width: '100%',
    maxWidth: 340,
  },
  checkStatusBtnText: {
    fontSize: 15,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.text,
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
  invoiceToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  invoiceToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  suggestionsSection: {
    width: '100%',
    marginTop: 8,
  },
  suggestionsSectionTitle: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
    marginBottom: 14,
  },
  invoiceFields: {
    gap: 14,
    marginTop: 4,
  },
  invoiceField: {
    gap: 6,
  },
  invoiceFieldLabel: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.textSecondary,
  },
});
