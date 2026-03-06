import { StyleSheet, Text, View, ScrollView, Pressable, ActivityIndicator, Platform, RefreshControl } from 'react-native';
import { useState, useCallback, useMemo } from 'react';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { getQueryFn } from '@/lib/query-client';
import { useTheme } from '@/contexts/ThemeContext';
import { ThemeColors } from '@/constants/colors';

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

export default function OrderDetailScreen() {
  const { colors } = useTheme();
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

  const order = orderQuery.data;

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await orderQuery.refetch();
    setRefreshing(false);
  }, [orderQuery]);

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

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Prodotti</Text>
          {(order.line_items || []).map((item: any) => (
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
              </View>
              <Text style={styles.productPrice}>{parseFloat(item.total || '0').toFixed(2)} €</Text>
            </View>
          ))}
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
});
