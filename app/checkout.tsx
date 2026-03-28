import { useState, useEffect, useMemo } from 'react';
import { StyleSheet, Text, View, ScrollView, TextInput, Pressable, ActivityIndicator, Platform, Alert, Switch, FlatList, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import * as WebBrowser from 'expo-web-browser';
import { isStripeAvailable } from '@/lib/stripe-available';
import { useTheme } from '@/contexts/ThemeContext';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest, getQueryFn } from '@/lib/query-client';
import AddressAutocomplete from '@/components/AddressAutocomplete';
import ProductCard from '@/components/ProductCard';
import { ThemeColors } from '@/constants/colors';

const safeUseStripe: () => { initPaymentSheet: (p: any) => Promise<any>; presentPaymentSheet: () => Promise<any> } =
  isStripeAvailable
    ? require('@stripe/stripe-react-native').useStripe
    : () => ({ initPaymentSheet: async () => ({}), presentPaymentSheet: async () => ({}) });

interface ShippingMethod {
  id: number;
  method_id: string;
  title: string;
  cost: number;
  eligible: boolean;
  min_amount: number | null;
}

const PAYMENT_ICONS: Record<string, { icon: string; color?: string }> = {
  'revolut_cc': { icon: 'card-outline' },
  'revolut_payment_request': { icon: 'wallet-outline', color: '#fff' },
  'ppcp-gateway': { icon: 'logo-paypal', color: '#0070BA' },
  'scalapay': { icon: 'timer-outline', color: '#6B4EFF' },
  'klarna_payments': { icon: 'time-outline', color: '#FFB3C7' },
  'bacs': { icon: 'business-outline' },
  'cod': { icon: 'cash-outline' },
  'cheque': { icon: 'storefront-outline' },
};

const QUICK_PAY_METHODS = new Set(['revolut_payment_request', 'ppcp-gateway']);
const EXPRESS_METHODS = new Set(['revolut_payment_request', 'ppcp-gateway', 'scalapay', 'klarna_payments']);

function cleanDescription(raw: string): string {
  if (!raw) return '';
  const stripped = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (stripped.length < 4) return '';
  return stripped.length > 90 ? stripped.slice(0, 87) + '…' : stripped;
}

function getPaymentIcon(id: string, colors: ThemeColors) {
  const data = PAYMENT_ICONS[id] || { icon: 'wallet-outline' };
  if (id === 'revolut_cc') return { ...data, color: colors.accent };
  if (id === 'cod') return { ...data, color: colors.success };
  if (id === 'cheque') return { ...data, color: colors.warning };
  return data;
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
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { items, total, clearCart } = useCart();
  const { customer, isLoggedIn, updateCustomer } = useAuth();
  const params = useLocalSearchParams<{ guest?: string }>();
  const isGuest = params.guest === 'true' || !isLoggedIn;
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPadding = Platform.OS === 'web' ? 34 : insets.bottom;
  const { initPaymentSheet, presentPaymentSheet } = safeUseStripe();

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [orderedProductIds, setOrderedProductIds] = useState<number[]>([]);
  const [orderId, setOrderId] = useState<number | null>(null);
  const [paymentUrl, setPaymentUrl] = useState<string | null>(null);
  const [orderStatus, setOrderStatus] = useState<string>('pending');
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [expressCheckoutLoading, setExpressCheckoutLoading] = useState<string | null>(null);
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
  const [loyaltyCode, setLoyaltyCode] = useState('');
  const [loyaltyCodeInput, setLoyaltyCodeInput] = useState('');
  const [loyaltyDiscount, setLoyaltyDiscount] = useState<{ discount_euro: number; points_used: number } | null>(null);
  const [loyaltyCodeError, setLoyaltyCodeError] = useState('');
  const [validatingCode, setValidatingCode] = useState(false);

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

  const loyaltyPublicQuery = useQuery<any>({
    queryKey: ['/api/loyalty/public-settings'],
    queryFn: getQueryFn({ on401: 'returnNull' }),
  });
  const loyaltyProgramActive: boolean = loyaltyPublicQuery.data?.program_active ?? false;
  const loyaltyPointsPerEuro: number = loyaltyPublicQuery.data?.points_per_euro ?? 0;
  const loyaltyEuroPerPoint: number = loyaltyPublicQuery.data?.euro_per_point ?? 0;

  const loyaltyCardQuery = useQuery<any>({
    queryKey: [`/api/loyalty/card?customer_id=${customer?.id}`],
    queryFn: getQueryFn({ on401: 'returnNull' }),
    enabled: isLoggedIn && !!customer?.id,
  });
  const isLoyaltySubscribed: boolean = !!loyaltyCardQuery.data?.subscribed;
  const loyaltyPoints: number = loyaltyCardQuery.data?.points || 0;
  const loyaltyLevel: string = loyaltyCardQuery.data?.level || 'Bronzo';
  const TIER_MULTIPLIERS: Record<string, number> = { Bronzo: 1, Argento: 1.2, Oro: 1.5, Platino: 2 };
  const tierMultiplier = TIER_MULTIPLIERS[loyaltyLevel] || 1;

  const orderPointsQuery = useQuery<{ points: number; status: string | null }>({
    queryKey: [`/api/loyalty/order-points?order_id=${orderId}&customer_id=${customer?.id}`],
    queryFn: getQueryFn({ on401: 'returnNull' }),
    enabled: success && !!orderId && isLoyaltySubscribed && !!customer?.id,
    retry: 3,
    retryDelay: 2000,
  });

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
  const loyaltyDiscountAmount = loyaltyDiscount?.discount_euro || 0;
  const grandTotal = Math.max(0, total + finalShipping - loyaltyDiscountAmount);

  useEffect(() => {
    if (availableMethods.length > 0 && !selectedShipping) {
      const defaultMethod = availableMethods.find(m => m.method_id === 'free_shipping' && m.eligible)
        || availableMethods.find(m => m.method_id === 'flat_rate')
        || availableMethods[0];
      if (defaultMethod) setSelectedShipping(String(defaultMethod.id));
    }
  }, [availableMethods.length, selectedShipping]);

  const validateLoyaltyCode = async () => {
    const code = loyaltyCodeInput.trim().toUpperCase();
    if (!code) return;
    setValidatingCode(true);
    setLoyaltyCodeError('');
    try {
      const res = await apiRequest('POST', '/api/loyalty/validate-code', {
        code,
        customer_id: customer?.id,
      });
      const data = await res.json();
      if (data.valid) {
        setLoyaltyCode(code);
        setLoyaltyDiscount({ discount_euro: data.discount_euro, points_used: data.points_used });
        setLoyaltyCodeError('');
      } else {
        setLoyaltyCodeError(data.error || 'Codice non valido');
        setLoyaltyDiscount(null);
        setLoyaltyCode('');
      }
    } catch {
      setLoyaltyCodeError('Errore durante la verifica del codice');
    } finally {
      setValidatingCode(false);
    }
  };

  const removeLoyaltyCode = () => {
    setLoyaltyCode('');
    setLoyaltyDiscount(null);
    setLoyaltyCodeInput('');
    setLoyaltyCodeError('');
  };

  const validate = () => {
    const activePaymentId = selectedPayment;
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

  const handleOrder = async () => {
    const activePaymentId = selectedPayment;
    if (!validate()) return;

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

      if (loyaltyCode) {
        orderData.loyalty_code = loyaltyCode;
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

      const isOnlinePayment = ['revolut_cc', 'revolut_payment_request', 'ppcp-gateway', 'scalapay', 'klarna_payments'].includes(activePaymentId);

      clearCart();
      setOrderedProductIds(items.map(item => item.id));
      setOrderId(order.id);
      setPaymentUrl(order.payment_url || null);
      setOrderStatus(order.status || 'pending');
      setSuccess(true);

      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }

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

  const expressGateways = gateways.filter((g: any) => QUICK_PAY_METHODS.has(g.id));

  const handleExpressCheckout = async (gateway: any) => {
    if (expressCheckoutLoading) return;
    setExpressCheckoutLoading(gateway.id);
    const cartSnapshot = items.map(item => item.id);
    try {
      if (Platform.OS !== 'web') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }
      const res = await apiRequest('POST', '/api/express-checkout', {
        customer_id: isGuest ? 0 : (customer?.id || 0),
        payment_method: gateway.id,
        payment_method_title: gateway.title,
        items: items.map(item => ({ id: item.id, quantity: item.quantity })),
        total,
      });
      const order = await res.json();
      if (order.error) {
        Alert.alert('Errore', order.error);
        return;
      }
      if (!order.payment_url) {
        Alert.alert('Errore', 'Il gateway non ha restituito un URL di pagamento. Riprova o usa un altro metodo.');
        return;
      }
      setOrderedProductIds(cartSnapshot);
      setOrderId(order.id);
      setPaymentUrl(order.payment_url);
      setOrderStatus(order.status || 'pending');
      setSelectedPayment(gateway.id);
      clearCart();
      setSuccess(true);
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      if (Platform.OS === 'web') {
        Linking.openURL(order.payment_url);
      } else {
        try {
          await WebBrowser.openBrowserAsync(order.payment_url, {
            dismissButtonStyle: 'close',
            presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
          });
          await checkOrderStatus(order.id);
        } catch {}
      }
    } catch {
      Alert.alert('Errore', 'Impossibile completare il checkout rapido. Riprova.');
    } finally {
      setExpressCheckoutLoading(null);
    }
  };

  const handleStripePayment = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      if (Platform.OS !== 'web') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }

      const shippingAddress = sameAsShipping
        ? { ...billing, email: undefined, phone: undefined }
        : { ...shipping };

      const res = await apiRequest('POST', '/api/stripe/payment-intent', {
        billing,
        shipping: shippingAddress,
        sameAsShipping,
        items: items.map(item => ({ id: item.id, quantity: item.quantity })),
        shippingMethod: selectedMethod || null,
        orderNotes,
        wantInvoice,
        invoiceVat,
        invoiceSdi,
        invoicePec,
        customer_id: isGuest ? 0 : (customer?.id || 0),
        loyalty_code: loyaltyCode || undefined,
      });

      const data = await res.json();

      if (data.error) {
        Alert.alert('Errore', data.error);
        return;
      }

      const { clientSecret, orderId: newOrderId } = data;

      const { error: initError } = await initPaymentSheet({
        paymentIntentClientSecret: clientSecret,
        merchantDisplayName: 'HDGaming',
        defaultBillingDetails: {
          name: `${billing.first_name} ${billing.last_name}`.trim(),
          email: billing.email,
          phone: billing.phone,
          address: {
            line1: billing.address_1,
            line2: billing.address_2 || '',
            city: billing.city,
            state: billing.state,
            postalCode: billing.postcode,
            country: billing.country || 'IT',
          },
        },
        appearance: {
          colors: {
            primary: isDark ? '#EE3124' : '#CC0000',
            background: isDark ? '#0A0A0A' : '#FFFFFF',
            componentBackground: isDark ? '#1A1A1A' : '#F4F4F4',
            componentBorder: isDark ? '#333333' : '#DEDEDE',
            componentDivider: isDark ? '#333333' : '#E8E8E8',
            primaryText: isDark ? '#FFFFFF' : '#0D0D0D',
            secondaryText: isDark ? '#AAAAAA' : '#555555',
            componentText: isDark ? '#FFFFFF' : '#0D0D0D',
            placeholderText: isDark ? '#666666' : '#AAAAAA',
            icon: isDark ? '#AAAAAA' : '#888888',
          },
        },
        allowsDelayedPaymentMethods: false,
      });

      if (initError) {
        Alert.alert('Errore', initError.message);
        return;
      }

      const { error: presentError } = await presentPaymentSheet();

      if (presentError) {
        if (presentError.code !== 'Canceled') {
          Alert.alert('Pagamento fallito', presentError.message);
        }
        return;
      }

      if (!isGuest && customer?.id) {
        const profileUpdate: any = {};
        if (saveBillingToProfile && billing.address_1) {
          profileUpdate.billing = { ...billing };
        }
        if (saveShippingToProfile) {
          const shipAddr = sameAsShipping ? billing : shipping;
          if (shipAddr.address_1) profileUpdate.shipping = { ...shipAddr };
        }
        if (Object.keys(profileUpdate).length > 0) {
          try { await updateCustomer(profileUpdate); } catch {}
        }
      }

      clearCart();
      setOrderedProductIds(items.map(item => item.id));
      setOrderId(newOrderId);
      setOrderStatus('processing');
      setSelectedPayment('stripe');
      setSuccess(true);

      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (e: any) {
      Alert.alert('Errore', 'Impossibile completare il pagamento. Riprova.');
    } finally {
      setLoading(false);
    }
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

  if (success) {
    const selectedGateway = gateways.find((g: any) => g.id === selectedPayment);
    const isStripePayment = selectedPayment === 'stripe';
    const needsOnlinePayment = ['revolut_cc', 'revolut_payment_request', 'ppcp-gateway', 'scalapay', 'klarna_payments'].includes(selectedPayment);
    const isPaid = orderStatus === 'processing' || orderStatus === 'completed' || isStripePayment;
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
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={[styles.successSubtitle, { marginTop: 16 }]}>Verifica pagamento...</Text>
          </>
        ) : (
          <>
            <View style={[styles.successIcon, isPaid ? {} : isPending ? { backgroundColor: colors.warning } : {}]}>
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
                  <Ionicons name="card-outline" size={20} color={colors.warning} />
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
                  <Ionicons name="refresh" size={18} color={colors.text} />
                  <Text style={styles.checkStatusBtnText}>Verifica pagamento</Text>
                </Pressable>
              </>
            )}
            {isPaid && isStripePayment && (
              <View style={[styles.paymentNotice, { borderColor: 'rgba(52, 199, 89, 0.3)', backgroundColor: 'rgba(52, 199, 89, 0.08)' }]}>
                <Ionicons name="checkmark-circle" size={20} color={colors.success} />
                <Text style={[styles.paymentNoticeText, { color: colors.success }]}>
                  Pagamento completato con carta. Riceverai una conferma via email.
                </Text>
              </View>
            )}
            {isPaid && needsOnlinePayment && !isStripePayment && (
              <View style={[styles.paymentNotice, { borderColor: 'rgba(52, 199, 89, 0.3)', backgroundColor: 'rgba(52, 199, 89, 0.08)' }]}>
                <Ionicons name="checkmark-circle" size={20} color={colors.success} />
                <Text style={[styles.paymentNoticeText, { color: colors.success }]}>
                  Pagamento ricevuto tramite {selectedGateway?.title}. Riceverai una conferma via email.
                </Text>
              </View>
            )}
            {selectedPayment === 'bacs' && (
              <View style={styles.paymentNotice}>
                <Ionicons name="business-outline" size={20} color={colors.warning} />
                <Text style={styles.paymentNoticeText}>
                  Riceverai i dati per il bonifico bancario via email. L'ordine verrà elaborato dopo la ricezione del pagamento.
                </Text>
              </View>
            )}
            {selectedPayment === 'cod' && (
              <View style={styles.paymentNotice}>
                <Ionicons name="cash-outline" size={20} color={colors.success} />
                <Text style={styles.paymentNoticeText}>
                  Pagherai al corriere al momento della consegna.
                </Text>
              </View>
            )}
            {isPickup && (
              <View style={styles.paymentNotice}>
                <Ionicons name="storefront-outline" size={20} color={colors.warning} />
                <Text style={styles.paymentNoticeText}>
                  Ritira il tuo ordine presso la nostra sede. Ti contatteremo per concordare il ritiro.
                </Text>
              </View>
            )}
            {(() => {
              if (!isLoyaltySubscribed || !loyaltyProgramActive) return null;
              if (orderPointsQuery.isLoading) {
                return (
                  <View style={[styles.paymentNotice, { borderColor: 'rgba(255, 215, 0, 0.35)', backgroundColor: 'rgba(255, 215, 0, 0.07)' }]}>
                    <ActivityIndicator size="small" color="#C8A800" />
                    <Text style={[styles.paymentNoticeText, { color: colors.textSecondary }]}>
                      Calcolo punti HDGaming Plus in corso...
                    </Text>
                  </View>
                );
              }
              const earnedPts = orderPointsQuery.data?.points ?? 0;
              if (earnedPts <= 0) return null;
              const ptStatus = orderPointsQuery.data?.status;
              const isConfirmed = ptStatus === 'confirmed';
              return (
                <View style={[styles.paymentNotice, { borderColor: isConfirmed ? 'rgba(0, 200, 100, 0.35)' : 'rgba(255, 215, 0, 0.35)', backgroundColor: isConfirmed ? 'rgba(0, 200, 100, 0.07)' : 'rgba(255, 215, 0, 0.07)' }]}>
                  <Ionicons name={isConfirmed ? 'checkmark-circle' : 'star'} size={20} color={isConfirmed ? colors.success : '#C8A800'} />
                  <Text style={[styles.paymentNoticeText, { color: isConfirmed ? colors.success : '#C8A800' }]}>
                    +{earnedPts.toLocaleString('it-IT')} pt{' '}
                    <Text style={{ fontFamily: 'Inter_400Regular', color: colors.textSecondary }}>
                      {isConfirmed
                        ? 'aggiunti al tuo account HDGaming Plus.'
                        : 'in arrivo sul tuo account HDGaming Plus. Saranno confermati entro 24h.'}
                    </Text>
                  </Text>
                </View>
              );
            })()}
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
        placeholderTextColor={colors.textTertiary}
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
          <Ionicons name="location" size={20} color={colors.accent} />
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
        <Ionicons name="create-outline" size={16} color={colors.accent} />
        <Text style={styles.addressCardEditText}>Modifica</Text>
      </Pressable>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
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
        {expressGateways.length > 0 && (
          <>
            <View style={styles.expressCheckoutSection}>
              <View style={styles.expressCheckoutHeader}>
                <View style={styles.expressCheckoutIconWrap}>
                  <Ionicons name="flash" size={20} color="#fff" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.expressCheckoutTitle}>Paga subito</Text>
                  <Text style={styles.expressCheckoutSubtitle}>Senza compilare nessun dato</Text>
                </View>
              </View>
              <View style={styles.expressCheckoutButtons}>
                {(() => {
                  const appleGateway = expressGateways.find((g: any) => g.id === 'revolut_payment_request');
                  const paypalGateway = expressGateways.find((g: any) => g.id === 'ppcp-gateway');
                  return (
                    <>
                      {appleGateway && (
                        <Pressable
                          style={[styles.expressCheckoutBtnPrimary, expressCheckoutLoading === appleGateway.id && { opacity: 0.7 }]}
                          onPress={() => handleExpressCheckout(appleGateway)}
                          disabled={!!expressCheckoutLoading}
                        >
                          {expressCheckoutLoading === appleGateway.id ? (
                            <ActivityIndicator size="small" color="#000" />
                          ) : (
                            <>
                              <Ionicons name="wallet-outline" size={22} color="#000" />
                              <Text style={styles.expressCheckoutBtnPrimaryText}>Apple Pay / Google Pay</Text>
                            </>
                          )}
                        </Pressable>
                      )}
                      {paypalGateway && (
                        <Pressable
                          style={[styles.expressCheckoutBtnSecondary, expressCheckoutLoading === paypalGateway.id && { opacity: 0.7 }]}
                          onPress={() => handleExpressCheckout(paypalGateway)}
                          disabled={!!expressCheckoutLoading}
                        >
                          {expressCheckoutLoading === paypalGateway.id ? (
                            <ActivityIndicator size="small" color="#fff" />
                          ) : (
                            <>
                              <Ionicons name="logo-paypal" size={18} color="#009cde" />
                              <Text style={styles.expressCheckoutBtnSecondaryText}>PayPal</Text>
                            </>
                          )}
                        </Pressable>
                      )}
                    </>
                  );
                })()}
              </View>
              <View style={styles.expressCheckoutInfo}>
                <Ionicons name="shield-checkmark-outline" size={14} color={colors.textTertiary} />
                <Text style={styles.expressCheckoutInfoText}>Indirizzo e dati gestiti dal metodo di pagamento</Text>
              </View>
            </View>

            <View style={styles.orDivider}>
              <View style={styles.orDividerLine} />
              <Text style={styles.orDividerText}>Oppure compila i dati</Text>
              <View style={styles.orDividerLine} />
            </View>
          </>
        )}

        {isGuest && (
          <View style={styles.guestBanner}>
            <Ionicons name="person-outline" size={18} color={colors.textSecondary} />
            <Text style={styles.guestBannerText}>Stai ordinando come ospite</Text>
            <Pressable onPress={() => router.push('/(auth)/login')}>
              <Text style={styles.guestLoginLink}>Accedi</Text>
            </Pressable>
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
                  <Ionicons name="bookmark-outline" size={16} color={saveBillingToProfile ? colors.accent : colors.textTertiary} />
                  <Text style={styles.saveToggleText}>
                    {sameAsShipping && !isPickup ? 'Salva indirizzi sul profilo' : 'Salva sul profilo'}
                  </Text>
                  <Switch
                    value={saveBillingToProfile}
                    onValueChange={(val) => {
                      setSaveBillingToProfile(val);
                      if (sameAsShipping) setSaveShippingToProfile(val);
                    }}
                    trackColor={{ false: colors.border, true: colors.accent }}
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
                trackColor={{ false: colors.border, true: colors.accent }}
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
                        <Ionicons name="bookmark-outline" size={16} color={saveShippingToProfile ? colors.accent : colors.textTertiary} />
                        <Text style={styles.saveToggleText}>Salva sul profilo</Text>
                        <Switch
                          value={saveShippingToProfile}
                          onValueChange={setSaveShippingToProfile}
                          trackColor={{ false: colors.border, true: colors.accent }}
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
              <ActivityIndicator color={colors.accent} style={{ paddingVertical: 20 }} />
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
                            color={isSelected ? '#fff' : colors.textSecondary}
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
                        <Text style={[styles.shippingCostText, method.cost === 0 && { color: colors.success }]}>
                          {method.cost === 0 ? 'Gratuita' : `${method.cost.toFixed(2)} €`}
                        </Text>
                        <View style={[styles.radioOuter, isSelected && styles.radioOuterSelected]}>
                          {isSelected && <View style={styles.radioInner} />}
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
                {shippingMethods.some(m => m.method_id === 'free_shipping' && !m.eligible && m.min_amount) && (
                  <View style={styles.freeShippingHint}>
                    <Ionicons name="information-circle-outline" size={16} color={colors.textTertiary} />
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
            <ActivityIndicator color={colors.accent} style={{ paddingVertical: 20 }} />
          ) : (
            <View style={styles.paymentList}>
              {/* Stripe - solo in build native (non Expo Go) */}
              {isStripeAvailable && (() => {
                const isSelected = selectedPayment === 'stripe';
                return (
                  <Pressable
                    key="stripe"
                    style={[styles.paymentOption, isSelected && styles.paymentOptionSelected]}
                    onPress={() => setSelectedPayment('stripe')}
                  >
                    <View style={styles.paymentOptionLeft}>
                      <View style={[styles.paymentIconWrap, isSelected && styles.paymentIconWrapSelected]}>
                        <Ionicons
                          name="card-outline"
                          size={20}
                          color={isSelected ? '#fff' : '#EE3124'}
                        />
                      </View>
                      <View style={styles.paymentTextWrap}>
                        <Text style={[styles.paymentTitle, isSelected && styles.paymentTitleSelected]}>
                          Carta / Apple Pay / Google Pay
                        </Text>
                        <Text style={styles.paymentDesc}>Pagamento sicuro in-app con Stripe</Text>
                      </View>
                    </View>
                    <View style={[styles.radioOuter, isSelected && styles.radioOuterSelected]}>
                      {isSelected && <View style={styles.radioInner} />}
                    </View>
                  </Pressable>
                );
              })()}
              {gateways.map((gw: any) => {
                const pi = getPaymentIcon(gw.id, colors);
                const isSelected = selectedPayment === gw.id;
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
                          color={isSelected ? '#fff' : (pi.color || colors.textSecondary)}
                        />
                      </View>
                      <View style={styles.paymentTextWrap}>
                        <Text style={[styles.paymentTitle, isSelected && styles.paymentTitleSelected]}>
                          {gw.title}
                        </Text>
                        {!QUICK_PAY_METHODS.has(gw.id) && (() => {
                          const desc = cleanDescription(gw.description || '');
                          return desc ? (
                            <Text style={styles.paymentDesc} numberOfLines={2}>{desc}</Text>
                          ) : null;
                        })()}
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
            placeholderTextColor={colors.textTertiary}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />
        </View>

        <View style={styles.section}>
          <View style={styles.invoiceToggleRow}>
            <View style={styles.invoiceToggleLeft}>
              <Ionicons name="document-text-outline" size={20} color={colors.accent} />
              <Text style={styles.sectionTitle}>Richiedi fattura</Text>
            </View>
            <Switch
              value={wantInvoice}
              onValueChange={setWantInvoice}
              trackColor={{ false: colors.border, true: colors.accent }}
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
                  placeholderTextColor={colors.textTertiary}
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
                  placeholderTextColor={colors.textTertiary}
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
                  placeholderTextColor={colors.textTertiary}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>
            </View>
          )}
        </View>

        {loyaltyProgramActive && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Punti HDGaming Plus</Text>
            {!isLoggedIn ? (
              <Pressable style={styles.loyaltyPromoCard} onPress={() => router.push('/(auth)/login' as any)}>
                <View style={styles.loyaltyPromoIcon}>
                  <Ionicons name="star-outline" size={20} color={colors.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.loyaltyPromoTitle}>Accedi e guadagna punti</Text>
                  <Text style={styles.loyaltyPromoSub}>
                    {loyaltyPointsPerEuro > 0 && total > 0
                      ? `Perdi +${Math.floor(total * loyaltyPointsPerEuro).toLocaleString('it-IT')} pt su questo ordine`
                      : 'Guadagna punti con HDGaming Plus su ogni acquisto'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
              </Pressable>
            ) : loyaltyDiscount ? (
              <View style={styles.loyaltyApplied}>
                <View style={styles.loyaltyAppliedLeft}>
                  <Ionicons name="gift" size={20} color={colors.success} />
                  <View>
                    <Text style={styles.loyaltyAppliedText}>Codice {loyaltyCode} applicato</Text>
                    <Text style={styles.loyaltyAppliedSub}>Sconto: -{loyaltyDiscount.discount_euro.toFixed(2)} € ({loyaltyDiscount.points_used} punti)</Text>
                  </View>
                </View>
                <Pressable onPress={removeLoyaltyCode} style={styles.loyaltyRemoveBtn}>
                  <Ionicons name="close-circle" size={20} color={colors.error} />
                </Pressable>
              </View>
            ) : isLoyaltySubscribed ? (
              <>
                <View style={styles.loyaltyBalanceCard}>
                  <View style={styles.loyaltyBalanceLeft}>
                    <Ionicons name="star" size={18} color="#C8A800" />
                    <View>
                      <Text style={styles.loyaltyBalanceTitle}>
                        {loyaltyPoints.toLocaleString('it-IT')} pt disponibili
                      </Text>
                      <Text style={styles.loyaltyBalanceSub}>
                        {loyaltyEuroPerPoint > 0 && loyaltyPoints > 0
                          ? `≈ €${(loyaltyPoints * loyaltyEuroPerPoint).toFixed(2)} di sconto · livello ${loyaltyLevel}`
                          : `Livello ${loyaltyLevel}`}
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.loyaltyInputRow}>
                  <TextInput
                    style={[styles.loyaltyInput, loyaltyCodeError ? styles.loyaltyInputError : null]}
                    value={loyaltyCodeInput}
                    onChangeText={setLoyaltyCodeInput}
                    placeholder="Codice sconto punti"
                    placeholderTextColor={colors.textTertiary}
                    autoCapitalize="characters"
                    editable={!validatingCode}
                  />
                  <Pressable
                    style={[styles.loyaltyApplyBtn, validatingCode && { opacity: 0.6 }]}
                    onPress={validateLoyaltyCode}
                    disabled={validatingCode || !loyaltyCodeInput.trim()}
                  >
                    {validatingCode ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text style={styles.loyaltyApplyBtnText}>Applica</Text>
                    )}
                  </Pressable>
                </View>
                {loyaltyCodeError ? (
                  <Text style={styles.loyaltyCodeError}>{loyaltyCodeError}</Text>
                ) : null}
                <Pressable onPress={() => router.push('/loyalty-card' as any)} style={styles.loyaltyCardLink}>
                  <Ionicons name="star-outline" size={14} color={colors.accent} />
                  <Text style={styles.loyaltyCardLinkText}>Vai a HDGaming Plus per generare un codice</Text>
                </Pressable>
              </>
            ) : (
              <Pressable style={styles.loyaltyPromoCard} onPress={() => router.push('/loyalty-card' as any)}>
                <View style={styles.loyaltyPromoIcon}>
                  <Ionicons name="star-outline" size={20} color={colors.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.loyaltyPromoTitle}>Attiva HDGaming Plus</Text>
                  <Text style={styles.loyaltyPromoSub}>
                    {loyaltyPointsPerEuro > 0 && total > 0
                      ? `Perdi +${Math.floor(total * loyaltyPointsPerEuro).toLocaleString('it-IT')} pt su questo ordine`
                      : 'Guadagna punti su ogni acquisto'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
              </Pressable>
            )}
          </View>
        )}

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
            <Text style={[styles.summaryItemPrice, finalShipping === 0 && { color: colors.success }]}>
              {finalShipping === 0 ? 'Gratuita' : `${finalShipping.toFixed(2)} €`}
            </Text>
          </View>
          {loyaltyDiscount && (
            <View style={styles.summaryItem}>
              <Text style={[styles.summaryLabel, { color: colors.success }]}>Sconto HDGaming Plus</Text>
              <Text style={[styles.summaryItemPrice, { color: colors.success }]}>-{loyaltyDiscount.discount_euro.toFixed(2)} €</Text>
            </View>
          )}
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
          onPress={selectedPayment === 'stripe' ? handleStripePayment : handleOrder}
          disabled={loading || !selectedPayment}
        >
          {loading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Ionicons name="lock-closed" size={18} color="#fff" />
              <Text style={styles.orderBtnText}>
                {selectedPayment === 'stripe' ? 'Paga ora' : 'Conferma ordine'}
              </Text>
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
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
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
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
    backgroundColor: colors.card,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  guestBannerText: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  guestLoginLink: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: colors.accent,
  },
  addressCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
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
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  addressCardLine: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    lineHeight: 20,
  },
  addressCardContact: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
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
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: colors.accent,
  },
  section: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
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
    color: colors.textSecondary,
  },
  input: {
    backgroundColor: colors.card,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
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
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.text,
  },
  saveToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 8,
  },
  saveToggleText: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  noShippingText: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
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
    color: colors.text,
  },
  freeShippingHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
    paddingTop: 4,
  },
  freeShippingHintText: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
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
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  paymentOptionSelected: {
    borderColor: colors.accent,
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
    backgroundColor: colors.cardElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentIconWrapSelected: {
    backgroundColor: colors.accent,
  },
  paymentTextWrap: {
    flex: 1,
    gap: 2,
  },
  paymentTitle: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  paymentTitleSelected: {
    color: '#fff',
  },
  paymentDesc: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
    lineHeight: 16,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterSelected: {
    borderColor: colors.accent,
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.accent,
  },
  expressCheckoutSection: {
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: colors.cardElevated,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(204, 0, 0, 0.25)',
    padding: 16,
    gap: 14,
  },
  expressCheckoutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  expressCheckoutIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expressCheckoutTitle: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  expressCheckoutSubtitle: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    marginTop: 1,
  },
  expressCheckoutButtons: {
    gap: 10,
  },
  expressCheckoutBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingVertical: 16,
    gap: 10,
  },
  expressCheckoutBtnPrimaryText: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: '#000000',
  },
  expressCheckoutBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 13,
    gap: 8,
  },
  expressCheckoutBtnSecondaryText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  expressCheckoutInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  expressCheckoutInfoText: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
  },
  orDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 20,
    marginVertical: 16,
    gap: 10,
  },
  orDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  orDividerText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: colors.textTertiary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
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
    color: colors.textSecondary,
    flex: 1,
    marginRight: 16,
  },
  summaryItemPrice: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.text,
  },
  summaryLabel: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 6,
  },
  totalLabel: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  totalPrice: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 14,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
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
    color: colors.textSecondary,
  },
  bottomTotalValue: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  orderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.accent,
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
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: {
    fontSize: 24,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  successSubtitle: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  paymentNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: colors.card,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    marginHorizontal: 4,
  },
  paymentNoticeText: {
    flex: 1,
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    lineHeight: 18,
  },
  payNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.success,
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
    backgroundColor: colors.cardElevated,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 14,
    width: '100%',
    maxWidth: 340,
  },
  checkStatusBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  successBtn: {
    backgroundColor: colors.accent,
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
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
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
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: colors.textSecondary,
  },
  loyaltyInputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  loyaltyInput: {
    flex: 1,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.text,
  },
  loyaltyInputError: {
    borderColor: colors.error,
  },
  loyaltyApplyBtn: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 70,
  },
  loyaltyApplyBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  loyaltyCodeError: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.error,
    marginTop: 4,
  },
  loyaltyApplied: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: `${colors.success}15`,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: `${colors.success}30`,
  },
  loyaltyAppliedLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    flex: 1,
  },
  loyaltyAppliedText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  loyaltyAppliedSub: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.success,
    marginTop: 2,
  },
  loyaltyRemoveBtn: {
    padding: 4,
  },
  loyaltyCardLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  loyaltyCardLinkText: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.accent,
  },
  loyaltyBalanceCard: {
    backgroundColor: 'rgba(255, 215, 0, 0.07)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 215, 0, 0.3)',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  loyaltyBalanceLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  loyaltyBalanceTitle: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: '#C8A800',
    marginBottom: 2,
  },
  loyaltyBalanceSub: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  loyaltyPromoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  loyaltyPromoIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: 'rgba(238, 49, 36, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loyaltyPromoTitle: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
    marginBottom: 2,
  },
  loyaltyPromoSub: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
});
