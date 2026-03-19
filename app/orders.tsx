import { StyleSheet, Text, View, FlatList, Pressable, Platform, RefreshControl } from 'react-native';
import { useState, useCallback, useMemo } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { getQueryFn } from '@/lib/query-client';
import { useTheme } from '@/contexts/ThemeContext';
import { ThemeColors } from '@/constants/colors';
import { OrderCardSkeleton } from '@/components/SkeletonLoader';

const getStatusMap = (colors: ThemeColors): Record<string, { label: string; color: string }> => ({
  pending: { label: 'In attesa', color: colors.warning },
  processing: { label: 'In elaborazione', color: '#3B82F6' },
  'on-hold': { label: 'In sospeso', color: colors.warning },
  completed: { label: 'Completato', color: colors.success },
  cancelled: { label: 'Annullato', color: colors.error },
  refunded: { label: 'Rimborsato', color: colors.textSecondary },
  failed: { label: 'Fallito', color: colors.error },
});

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function OrdersScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const STATUS_MAP = useMemo(() => getStatusMap(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { customer, isLoggedIn } = useAuth();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;

  const ordersQuery = useQuery<any>({
    queryKey: [`/api/orders?customer=${customer?.id}`],
    queryFn: getQueryFn({ on401: 'throw' }),
    enabled: isLoggedIn && !!customer?.id,
  });

  const orders = ordersQuery.data?.orders || [];

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await ordersQuery.refetch();
    setRefreshing(false);
  }, [ordersQuery]);

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>I miei ordini</Text>
        <View style={{ width: 40 }} />
      </View>

      {!isLoggedIn ? (
        <View style={styles.empty}>
          <Ionicons name="lock-closed-outline" size={48} color={colors.textTertiary} />
          <Text style={styles.emptyText}>Accedi per vedere i tuoi ordini</Text>
        </View>
      ) : ordersQuery.isLoading ? (
        <View style={styles.listContent}>
          {Array.from({ length: 4 }).map((_, i) => (
            <View key={i} style={{ marginBottom: 12 }}>
              <OrderCardSkeleton />
            </View>
          ))}
        </View>
      ) : orders.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="receipt-outline" size={48} color={colors.textTertiary} />
          <Text style={styles.emptyTitle}>Nessun ordine</Text>
          <Text style={styles.emptyText}>I tuoi ordini appariranno qui</Text>
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => {
            const status = STATUS_MAP[item.status] || { label: item.status, color: colors.textSecondary };
            const itemCount = (item.line_items || []).reduce((sum: number, li: any) => sum + (li.quantity || 1), 0);
            return (
              <Pressable
                style={styles.orderCard}
                onPress={() => router.push({ pathname: '/order-detail', params: { id: String(item.id) } })}
              >
                <View style={styles.orderHeader}>
                  <View>
                    <Text style={styles.orderId}>Ordine #{item.id}</Text>
                    <Text style={styles.orderDate}>{formatDate(item.date_created)}</Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: `${status.color}20` }]}>
                    <View style={[styles.statusDot, { backgroundColor: status.color }]} />
                    <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
                  </View>
                </View>
                <View style={styles.orderFooter}>
                  <Text style={styles.orderItemCount}>{itemCount} articoli</Text>
                  <View style={styles.orderFooterRight}>
                    <Text style={styles.orderTotal}>{parseFloat(item.total || '0').toFixed(2)} &euro;</Text>
                    <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
                  </View>
                </View>
              </Pressable>
            );
          }}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          scrollEnabled={!!orders.length}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
        />
      )}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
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
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingBottom: 100,
  },
  emptyTitle: {
    fontSize: 20,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
    marginTop: 8,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  listContent: {
    padding: 20,
    paddingBottom: 100,
  },
  orderCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 16,
    gap: 14,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  orderId: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  orderDate: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    marginTop: 2,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
  },
  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  orderItemCount: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  orderTotal: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  orderFooterRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});
