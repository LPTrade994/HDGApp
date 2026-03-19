import { useState, useMemo } from 'react';
import {
  StyleSheet, Text, View, ScrollView, Pressable, Platform,
  TextInput, Alert, ActivityIndicator, KeyboardAvoidingView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { ThemeColors } from '@/constants/colors';
import { apiRequest, getQueryFn } from '@/lib/query-client';

const CATEGORIES = [
  { value: 'order_issue', label: 'Problema con un ordine', icon: 'receipt-outline' },
  { value: 'product_question', label: 'Domanda su un prodotto', icon: 'help-circle-outline' },
  { value: 'shipping', label: 'Spedizione', icon: 'cube-outline' },
  { value: 'returns', label: 'Reso o rimborso', icon: 'return-up-back-outline' },
  { value: 'other', label: 'Altro', icon: 'chatbubble-ellipses-outline' },
];

const ORDER_CATEGORIES = ['order_issue', 'shipping', 'returns'];

const ORDER_STATUS_MAP: Record<string, { label: string; color: string }> = {
  pending: { label: 'In attesa', color: '#FF9500' },
  processing: { label: 'In elaborazione', color: '#3B82F6' },
  'on-hold': { label: 'In sospeso', color: '#FF9500' },
  completed: { label: 'Completato', color: '#34C759' },
  cancelled: { label: 'Annullato', color: '#EE3124' },
  refunded: { label: 'Rimborsato', color: '#8E8E93' },
  failed: { label: 'Fallito', color: '#EE3124' },
};

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function NewTicketScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const { customer, isLoggedIn } = useAuth();

  const [category, setCategory] = useState('other');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState(isLoggedIn && customer ? customer.email : '');
  const [name, setName] = useState(
    isLoggedIn && customer ? `${customer.first_name} ${customer.last_name}`.trim() : ''
  );
  const [loading, setLoading] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [showOrders, setShowOrders] = useState(false);

  const needsOrder = ORDER_CATEGORIES.includes(category);

  const ordersQuery = useQuery<any>({
    queryKey: [`/api/orders?customer=${customer?.id}&per_page=15`],
    queryFn: getQueryFn({ on401: 'returnNull' }),
    enabled: isLoggedIn && !!customer?.id && needsOrder,
  });

  const orders: any[] = ordersQuery.data?.orders || [];

  const selectedCategory = CATEGORIES.find(c => c.value === category) || CATEGORIES[4];

  function handleCategorySelect(value: string) {
    setCategory(value);
    setShowCategories(false);
    if (!ORDER_CATEGORIES.includes(value)) {
      setSelectedOrder(null);
    }
  }

  function handleOrderSelect(order: any) {
    setSelectedOrder(order);
    setShowOrders(false);
    const prefix = `Ordine #${order.id} - `;
    if (!subject.startsWith(prefix)) {
      setSubject(prefix);
    }
  }

  function handleClearOrder() {
    setSelectedOrder(null);
    if (subject.startsWith(`Ordine #`)) {
      setSubject('');
    }
  }

  async function handleSubmit() {
    if (!email.trim()) { Alert.alert('Errore', 'Inserisci la tua email'); return; }
    if (!subject.trim()) { Alert.alert('Errore', 'Inserisci un soggetto'); return; }
    if (!message.trim()) { Alert.alert('Errore', 'Scrivi il tuo messaggio'); return; }

    setLoading(true);
    try {
      const body: any = {
        customer_email: email.trim(),
        customer_name: name.trim() || 'Utente',
        subject: subject.trim(),
        category,
        message: message.trim(),
      };
      if (isLoggedIn && customer) {
        body.customer_id = customer.id;
      }
      if (selectedOrder) {
        body.order_id = selectedOrder.id;
        body.order_number = String(selectedOrder.id);
      }

      const res = await apiRequest('POST', '/api/tickets', body);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Errore invio ticket');

      const ticketId = data.ticket?.id;
      if (ticketId) {
        router.replace({ pathname: `/ticket/${ticketId}` as any, params: { awaitingAI: '1' } });
      } else if (isLoggedIn) {
        router.replace('/my-tickets' as any);
      } else {
        router.back();
      }
    } catch (e: any) {
      Alert.alert('Errore', e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Nuovo ticket</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.intro}>
          Il nostro assistente AI risponde in pochi secondi — disponibile 24/7. Compila il modulo e riceverai risposta quasi subito.
        </Text>

        {!isLoggedIn && (
          <>
            <Text style={styles.fieldLabel}>Nome</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Il tuo nome"
              placeholderTextColor={colors.textTertiary}
              autoCapitalize="words"
            />

            <Text style={styles.fieldLabel}>Email *</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="la-tua@email.it"
              placeholderTextColor={colors.textTertiary}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </>
        )}

        <Text style={styles.fieldLabel}>Categoria *</Text>
        <Pressable
          style={styles.pickerBtn}
          onPress={() => setShowCategories(!showCategories)}
        >
          <Ionicons name={selectedCategory.icon as any} size={18} color={colors.accent} />
          <Text style={styles.pickerBtnText}>{selectedCategory.label}</Text>
          <Ionicons name={showCategories ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textTertiary} />
        </Pressable>
        {showCategories && (
          <View style={styles.categoriesList}>
            {CATEGORIES.map(c => (
              <Pressable
                key={c.value}
                style={[styles.categoryOption, category === c.value && styles.categoryOptionSelected]}
                onPress={() => handleCategorySelect(c.value)}
              >
                <Ionicons name={c.icon as any} size={18} color={category === c.value ? colors.accent : colors.textSecondary} />
                <Text style={[styles.categoryOptionText, category === c.value && { color: colors.accent }]}>
                  {c.label}
                </Text>
                {category === c.value && <Ionicons name="checkmark" size={16} color={colors.accent} />}
              </Pressable>
            ))}
          </View>
        )}

        {needsOrder && isLoggedIn && (
          <>
            <Text style={styles.fieldLabel}>
              Ordine collegato
              <Text style={styles.fieldLabelOptional}> (consigliato)</Text>
            </Text>

            {selectedOrder ? (
              <View style={styles.selectedOrderCard}>
                <View style={styles.selectedOrderInfo}>
                  <View style={styles.selectedOrderTop}>
                    <Text style={styles.selectedOrderId}>Ordine #{selectedOrder.id}</Text>
                    <View style={[styles.orderStatusBadge, { backgroundColor: (ORDER_STATUS_MAP[selectedOrder.status]?.color || colors.textSecondary) + '22' }]}>
                      <Text style={[styles.orderStatusText, { color: ORDER_STATUS_MAP[selectedOrder.status]?.color || colors.textSecondary }]}>
                        {ORDER_STATUS_MAP[selectedOrder.status]?.label || selectedOrder.status}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.selectedOrderDate}>{formatDate(selectedOrder.date_created)}</Text>
                  {selectedOrder.line_items?.length > 0 && (
                    <Text style={styles.selectedOrderItems} numberOfLines={1}>
                      {selectedOrder.line_items.slice(0, 2).map((i: any) => i.name).join(', ')}
                      {selectedOrder.line_items.length > 2 ? ` +${selectedOrder.line_items.length - 2}` : ''}
                    </Text>
                  )}
                  <Text style={styles.selectedOrderTotal}>Totale: {parseFloat(selectedOrder.total).toFixed(2)} €</Text>
                </View>
                <Pressable style={styles.clearOrderBtn} onPress={handleClearOrder} hitSlop={8}>
                  <Ionicons name="close-circle" size={22} color={colors.textTertiary} />
                </Pressable>
              </View>
            ) : (
              <>
                <Pressable
                  style={styles.pickerBtn}
                  onPress={() => setShowOrders(!showOrders)}
                >
                  <Ionicons name="bag-handle-outline" size={18} color={colors.textSecondary} />
                  <Text style={[styles.pickerBtnText, { color: colors.textTertiary }]}>Seleziona un ordine...</Text>
                  <Ionicons name={showOrders ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textTertiary} />
                </Pressable>
                {showOrders && (
                  <View style={styles.ordersList}>
                    {ordersQuery.isLoading ? (
                      <View style={styles.ordersLoading}>
                        <ActivityIndicator size="small" color={colors.accent} />
                        <Text style={styles.ordersLoadingText}>Caricamento ordini...</Text>
                      </View>
                    ) : orders.length === 0 ? (
                      <View style={styles.ordersEmpty}>
                        <Text style={styles.ordersEmptyText}>Nessun ordine trovato</Text>
                      </View>
                    ) : (
                      orders.map((order: any) => {
                        const statusCfg = ORDER_STATUS_MAP[order.status];
                        return (
                          <Pressable
                            key={order.id}
                            style={styles.orderRow}
                            onPress={() => handleOrderSelect(order)}
                          >
                            <View style={styles.orderRowLeft}>
                              <View style={styles.orderRowTop}>
                                <Text style={styles.orderRowId}>#{order.id}</Text>
                                {statusCfg && (
                                  <View style={[styles.orderStatusBadge, { backgroundColor: statusCfg.color + '22' }]}>
                                    <Text style={[styles.orderStatusText, { color: statusCfg.color }]}>{statusCfg.label}</Text>
                                  </View>
                                )}
                              </View>
                              <Text style={styles.orderRowDate}>{formatDate(order.date_created)}</Text>
                              {order.line_items?.length > 0 && (
                                <Text style={styles.orderRowItems} numberOfLines={1}>
                                  {order.line_items.slice(0, 2).map((i: any) => i.name).join(', ')}
                                  {order.line_items.length > 2 ? ` +${order.line_items.length - 2}` : ''}
                                </Text>
                              )}
                            </View>
                            <View style={styles.orderRowRight}>
                              <Text style={styles.orderRowTotal}>{parseFloat(order.total).toFixed(2)} €</Text>
                              <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
                            </View>
                          </Pressable>
                        );
                      })
                    )}
                  </View>
                )}
              </>
            )}
          </>
        )}

        <Text style={styles.fieldLabel}>Soggetto *</Text>
        <TextInput
          style={styles.input}
          value={subject}
          onChangeText={setSubject}
          placeholder="Descrivi brevemente il problema"
          placeholderTextColor={colors.textTertiary}
          maxLength={120}
        />
        <Text style={[styles.charCounter, subject.length > 100 && styles.charCounterWarn]}>
          {subject.length}/120
        </Text>

        <Text style={styles.fieldLabel}>Messaggio *</Text>
        <TextInput
          style={[styles.input, styles.textarea]}
          value={message}
          onChangeText={setMessage}
          placeholder="Descrivi dettagliatamente la tua richiesta..."
          placeholderTextColor={colors.textTertiary}
          multiline
          numberOfLines={6}
          textAlignVertical="top"
          maxLength={2000}
        />
        <Text style={[styles.charCounter, message.length > 1800 && styles.charCounterWarn]}>
          {message.length}/2000
        </Text>

        <Pressable
          style={[styles.submitBtn, loading && { opacity: 0.6 }]}
          onPress={handleSubmit}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Ionicons name="send-outline" size={18} color="#fff" />
              <Text style={styles.submitBtnText}>Invia richiesta</Text>
            </>
          )}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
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
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  scroll: { flex: 1 },
  intro: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    lineHeight: 21,
    marginBottom: 24,
    marginTop: 8,
  },
  fieldLabel: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    color: colors.textSecondary,
    marginBottom: 8,
    marginTop: 16,
  },
  fieldLabelOptional: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
  },
  input: {
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
  },
  textarea: {
    minHeight: 120,
    paddingTop: 14,
  },
  charCounter: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
    textAlign: 'right',
    marginTop: 4,
  },
  charCounterWarn: {
    color: '#FF9500',
    fontFamily: 'Inter_600SemiBold',
  },
  pickerBtn: {
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pickerBtnText: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    color: colors.text,
  },
  categoriesList: {
    backgroundColor: colors.card,
    borderRadius: 12,
    marginTop: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  categoryOptionSelected: {
    backgroundColor: colors.accentLight,
  },
  categoryOptionText: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.text,
  },
  selectedOrderCard: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.accent + '55',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  selectedOrderInfo: {
    flex: 1,
    gap: 3,
  },
  selectedOrderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  selectedOrderId: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  selectedOrderDate: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
  },
  selectedOrderItems: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  selectedOrderTotal: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
    marginTop: 2,
  },
  clearOrderBtn: {
    paddingTop: 2,
  },
  ordersList: {
    backgroundColor: colors.card,
    borderRadius: 12,
    marginTop: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  ordersLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 16,
    justifyContent: 'center',
  },
  ordersLoadingText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  ordersEmpty: {
    padding: 20,
    alignItems: 'center',
  },
  ordersEmptyText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 10,
  },
  orderRowLeft: {
    flex: 1,
    gap: 2,
  },
  orderRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  orderRowId: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  orderStatusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  orderStatusText: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
  },
  orderRowDate: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
  },
  orderRowItems: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  orderRowRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  orderRowTotal: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  submitBtn: {
    backgroundColor: colors.accent,
    borderRadius: 14,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 28,
  },
  submitBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
});
