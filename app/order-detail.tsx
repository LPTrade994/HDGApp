import { StyleSheet, Text, View, ScrollView, Pressable, ActivityIndicator, Platform, RefreshControl, Linking, Alert, Clipboard } from 'react-native';
import { useState, useCallback, useMemo } from 'react';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { getQueryFn } from '@/lib/query-client';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { ThemeColors } from '@/constants/colors';
import { computeOrderDeliveryDates } from '@/utils/orderDeliveryDate';

const getStatusMap = (colors: ThemeColors): Record<string, { label: string; color: string; icon: string }> => ({
  pending: { label: 'In attesa di pagamento', color: colors.warning, icon: 'time-outline' },
  processing: { label: 'In elaborazione', color: '#3B82F6', icon: 'sync-outline' },
  'on-hold': { label: 'In sospeso', color: colors.warning, icon: 'pause-circle-outline' },
  completed: { label: 'Completato', color: colors.success, icon: 'checkmark-circle-outline' },
  cancelled: { label: 'Annullato', color: colors.error, icon: 'close-circle-outline' },
  refunded: { label: 'Rimborsato', color: colors.textSecondary, icon: 'arrow-undo-outline' },
  failed: { label: 'Fallito', color: colors.error, icon: 'alert-circle-outline' },
});

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('it-IT', { day: '2-digit', month: 'long', year: 'numeric' });
}

const TRACKING_STEPS = [
  { key: 'received', label: 'Ricevuto', icon: 'checkmark-circle-outline' },
  { key: 'processing', label: 'In lavorazione', icon: 'construct-outline' },
  { key: 'shipped', label: 'Spedito', icon: 'airplane-outline' },
  { key: 'delivered', label: 'Consegnato', icon: 'home-outline' },
];

function getActiveStep(status: string, hasTracking: boolean): number {
  if (hasTracking) return 3;
  if (status === 'processing' || status === 'completed' || status === 'on-hold') return 2;
  return 1;
}

function TrackingProgress({ status, hasTracking, colors, styles }: { status: string; hasTracking: boolean; colors: any; styles: any }) {
  const activeStep = getActiveStep(status, hasTracking);
  return (
    <View style={styles.progressContainer}>
      {TRACKING_STEPS.map((step, idx) => {
        const stepNum = idx + 1;
        const isActive = stepNum <= activeStep;
        const isCurrent = stepNum === activeStep;
        const isLast = idx === TRACKING_STEPS.length - 1;
        return (
          <View key={step.key} style={styles.progressStepWrap}>
            <View style={styles.progressStepCol}>
              <View style={[
                styles.progressDot,
                isActive && { backgroundColor: colors.accent, borderColor: colors.accent },
                isCurrent && { shadowColor: colors.accent, shadowOpacity: 0.5, shadowRadius: 6, elevation: 4 },
              ]}>
                <Ionicons
                  name={isActive ? step.icon as any : 'ellipse-outline'}
                  size={isActive ? 14 : 10}
                  color={isActive ? '#fff' : colors.textTertiary}
                />
              </View>
              {!isLast && (
                <View style={[styles.progressLine, isActive && stepNum < activeStep && { backgroundColor: colors.accent }]} />
              )}
            </View>
            <Text style={[styles.progressLabel, isActive && { color: colors.text }, isCurrent && { color: colors.accent, fontFamily: 'Inter_600SemiBold' }]}>
              {step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function parseShippingDate(dateShipped: any): Date | null {
  if (!dateShipped) return null;
  const num = Number(dateShipped);
  if (!isNaN(num) && num > 100000) return new Date(num * 1000);
  const d = new Date(dateShipped);
  return isNaN(d.getTime()) ? null : d;
}

function TrackingCard({ item, colors, styles }: { item: any; colors: any; styles: any }) {
  const trackingUrl = item.tracking_link || item.custom_tracking_link || '';
  const shippedDate = parseShippingDate(item.date_shipped);

  const handleCopy = () => {
    Clipboard.setString(item.tracking_number);
    Alert.alert('Copiato', 'Codice di tracciatura copiato negli appunti');
  };

  const handleOpen = () => {
    if (trackingUrl) Linking.openURL(trackingUrl);
  };

  return (
    <View style={styles.trackingCard}>
      <View style={styles.trackingCardRow}>
        <View style={[styles.trackingIconWrap, { backgroundColor: `${colors.accent}18` }]}>
          <Ionicons name="airplane-outline" size={20} color={colors.accent} />
        </View>
        <View style={{ flex: 1 }}>
          {item.tracking_provider ? (
            <Text style={styles.trackingProvider}>{item.tracking_provider}</Text>
          ) : null}
          <Text style={styles.trackingCode}>{item.tracking_number}</Text>
          {shippedDate ? (
            <Text style={styles.trackingDate}>
              Spedito il {shippedDate.toLocaleDateString('it-IT', { day: '2-digit', month: 'long', year: 'numeric' })}
            </Text>
          ) : null}
        </View>
        <Pressable style={styles.trackingCopyBtn} onPress={handleCopy}>
          <Ionicons name="copy-outline" size={16} color={colors.textSecondary} />
        </Pressable>
      </View>
      {trackingUrl ? (
        <Pressable style={styles.trackingLinkBtn} onPress={handleOpen}>
          <Ionicons name="open-outline" size={15} color="#fff" />
          <Text style={styles.trackingLinkText}>Traccia spedizione</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function OrderDetailScreen() {
  const { colors } = useTheme();
  const { customer } = useAuth();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const STATUS_MAP = useMemo(() => getStatusMap(colors), [colors]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;

  const orderQuery = useQuery<any>({
    queryKey: [`/api/orders/${id}`],
    queryFn: getQueryFn({ on401: 'throw' }),
    enabled: !!id,
  });

  const trackingQuery = useQuery<any[]>({
    queryKey: [`/api/orders/${id}/tracking`],
    queryFn: getQueryFn({ on401: 'returnNull' }),
    enabled: !!id,
  });

  const appConfigQuery = useQuery<any>({
    queryKey: ['/api/app-config'],
    queryFn: getQueryFn({ on401: 'returnNull' }),
    staleTime: 5 * 60 * 1000,
  });

  const order = orderQuery.data;
  const trackingItems: any[] = trackingQuery.data || [];
  const cutoffHour: number = appConfigQuery.data?.settings?.shipping_cutoff_hour?.value ?? 15;

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await orderQuery.refetch();
    setRefreshing(false);
  }, [orderQuery]);

  const deliveryInfo = useMemo(() => {
    if (!order) return null;
    const isActiveStatus = ['pending', 'processing', 'on-hold'].includes(order.status);
    const hasTracking = (trackingQuery.data || []).length > 0;
    if (!isActiveStatus || hasTracking || !order.line_items?.length) return null;
    const orderCap = order.shipping?.postcode || order.billing?.postcode || customer?.shipping?.postcode || customer?.billing?.postcode || '';
    const orderCountry = order.shipping?.country || order.billing?.country || customer?.shipping?.country || customer?.billing?.country || 'IT';
    return computeOrderDeliveryDates(order.line_items, order.date_created, orderCap, cutoffHour, orderCountry);
  }, [order, trackingQuery.data, customer, cutoffHour]);

  if (orderQuery.isLoading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (!order) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Ionicons name="alert-circle-outline" size={48} color={colors.textTertiary} />
        <Text style={styles.emptyText}>Ordine non trovato</Text>
      </View>
    );
  }

  const status = STATUS_MAP[order.status] || { label: order.status, color: colors.textSecondary, icon: 'help-circle-outline' };
  const billing = order.billing || {};
  const shippingAddr = order.shipping || {};

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Ordine #{order.id}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
      >
        <View style={styles.statusCard}>
          <View style={[styles.statusIconWrap, { backgroundColor: `${status.color}20` }]}>
            <Ionicons name={status.icon as any} size={28} color={status.color} />
          </View>
          <Text style={[styles.statusLabel, { color: status.color }]}>{status.label}</Text>
          <Text style={styles.dateText}>{formatDate(order.date_created)}</Text>
        </View>

        {order.status !== 'cancelled' && order.status !== 'failed' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Spedizione</Text>
            <TrackingProgress status={order.status} hasTracking={trackingItems.length > 0} colors={colors} styles={styles} />
            {trackingItems.length > 0 && trackingItems.map((item: any, idx: number) => (
              <TrackingCard key={idx} item={item} colors={colors} styles={styles} />
            ))}
            {trackingItems.length === 0 && (
              <View style={styles.trackingEmptyCard}>
                <Ionicons name="time-outline" size={18} color={colors.textTertiary} />
                <Text style={styles.trackingEmptyText}>In attesa di spedizione</Text>
              </View>
            )}
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Prodotti</Text>
          {deliveryInfo?.globalLabel && deliveryInfo.allSameDate && (
            <View style={styles.deliveryBanner}>
              <Ionicons name="calendar-outline" size={16} color="#34C759" />
              <Text style={styles.deliveryBannerText}>{deliveryInfo.globalLabel}</Text>
            </View>
          )}
          {(order.line_items || []).map((item: any) => {
            const itemDeliveryLabel = deliveryInfo && !deliveryInfo.allSameDate
              ? deliveryInfo.itemLabels.get(item.id)
              : null;
            return (
              <View key={item.id} style={styles.productRow}>
                <View style={styles.productImgWrap}>
                  {item.image?.src ? (
                    <Image source={{ uri: item.image.src }} style={styles.productImg} contentFit="contain" />
                  ) : (
                    <Ionicons name="cube-outline" size={20} color={colors.textTertiary} />
                  )}
                </View>
                <View style={styles.productInfo}>
                  <Text style={styles.productName} numberOfLines={2}>{item.name}</Text>
                  <Text style={styles.productQty}>Qtà: {item.quantity}</Text>
                  {itemDeliveryLabel && (
                    <View style={styles.deliveryInline}>
                      <Ionicons name="calendar-outline" size={12} color="#34C759" />
                      <Text style={styles.deliveryInlineText}>Consegna prevista: {itemDeliveryLabel}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.productPrice}>{parseFloat(item.total || '0').toFixed(2)} €</Text>
              </View>
            );
          })}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Riepilogo</Text>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Subtotale</Text>
            <Text style={styles.summaryValue}>
              {(order.line_items || []).reduce((sum: number, li: any) => sum + parseFloat(li.subtotal || '0'), 0).toFixed(2)} €
            </Text>
          </View>
          {(order.shipping_lines || []).map((sl: any) => (
            <View key={sl.id} style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>{sl.method_title}</Text>
              <Text style={[styles.summaryValue, parseFloat(sl.total) === 0 && { color: colors.success }]}>
                {parseFloat(sl.total) === 0 ? 'Gratuita' : `${parseFloat(sl.total).toFixed(2)} €`}
              </Text>
            </View>
          ))}
          <View style={styles.divider} />
          <View style={styles.summaryRow}>
            <Text style={styles.totalLabel}>Totale</Text>
            <Text style={styles.totalValue}>{parseFloat(order.total || '0').toFixed(2)} €</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Metodo di pagamento</Text>
          <View style={styles.infoCard}>
            <Ionicons name="card-outline" size={18} color={colors.textSecondary} />
            <Text style={styles.infoText}>{order.payment_method_title || 'N/A'}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Indirizzo di fatturazione</Text>
          <View style={styles.addressCard}>
            <Ionicons name="receipt-outline" size={18} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <Text style={styles.addressName}>{billing.first_name} {billing.last_name}</Text>
              {billing.company ? <Text style={styles.addressLine}>{billing.company}</Text> : null}
              <Text style={styles.addressLine}>{billing.address_1}</Text>
              {billing.address_2 ? <Text style={styles.addressLine}>{billing.address_2}</Text> : null}
              <Text style={styles.addressLine}>{billing.postcode} {billing.city} {billing.state}</Text>
              <Text style={styles.addressLine}>{billing.country}</Text>
              {billing.phone ? <Text style={styles.addressLine}>Tel: {billing.phone}</Text> : null}
              {billing.email ? <Text style={styles.addressLine}>{billing.email}</Text> : null}
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Indirizzo di spedizione</Text>
          <View style={styles.addressCard}>
            <Ionicons name="car-outline" size={18} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <Text style={styles.addressName}>{shippingAddr.first_name} {shippingAddr.last_name}</Text>
              {shippingAddr.company ? <Text style={styles.addressLine}>{shippingAddr.company}</Text> : null}
              <Text style={styles.addressLine}>{shippingAddr.address_1}</Text>
              {shippingAddr.address_2 ? <Text style={styles.addressLine}>{shippingAddr.address_2}</Text> : null}
              <Text style={styles.addressLine}>{shippingAddr.postcode} {shippingAddr.city} {shippingAddr.state}</Text>
              <Text style={styles.addressLine}>{shippingAddr.country}</Text>
            </View>
          </View>
        </View>
      </ScrollView>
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
    gap: 12,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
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
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  scroll: {
    flex: 1,
  },
  statusCard: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 24,
    marginHorizontal: 20,
    marginBottom: 8,
    backgroundColor: colors.card,
    borderRadius: 16,
  },
  statusIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusLabel: {
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
  },
  dateText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  section: {
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
    marginBottom: 4,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 12,
  },
  productImgWrap: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productImg: {
    width: 48,
    height: 48,
    borderRadius: 8,
  },
  productInfo: {
    flex: 1,
    gap: 2,
  },
  productName: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.text,
    lineHeight: 18,
  },
  productQty: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  deliveryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#34C75912',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  deliveryBannerText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    color: '#34C759',
    flex: 1,
  },
  deliveryInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  deliveryInlineText: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: '#34C759',
  },
  productPrice: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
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
    color: colors.textSecondary,
  },
  summaryValue: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.text,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 8,
  },
  totalLabel: {
    fontSize: 17,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  totalValue: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    padding: 14,
    borderRadius: 12,
  },
  infoText: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  addressCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: colors.card,
    padding: 16,
    borderRadius: 12,
  },
  addressName: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
    marginBottom: 4,
  },
  addressLine: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    lineHeight: 20,
  },
  progressContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 16,
    paddingBottom: 12,
    gap: 4,
  },
  progressStepWrap: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  progressStepCol: {
    alignItems: 'center',
    width: '100%',
    position: 'relative',
  },
  progressDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  progressLine: {
    position: 'absolute',
    top: 16,
    left: '50%',
    right: '-50%',
    height: 2,
    backgroundColor: colors.border,
    zIndex: 0,
  },
  progressLabel: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
    textAlign: 'center',
    lineHeight: 13,
  },
  trackingCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: `${colors.accent}30`,
  },
  trackingCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  trackingIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackingProvider: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    color: colors.accent,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  trackingCode: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
    letterSpacing: 1,
  },
  trackingDate: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    marginTop: 2,
  },
  trackingCopyBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackingLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.accent,
    borderRadius: 10,
    paddingVertical: 10,
  },
  trackingLinkText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  trackingEmptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 14,
  },
  trackingEmptyText: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
  },
});
