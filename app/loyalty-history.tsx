import { StyleSheet, Text, View, FlatList, Pressable, ActivityIndicator, Platform } from 'react-native';
import { useMemo, useState, useCallback } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getQueryFn } from '@/lib/query-client';
import { ThemeColors } from '@/constants/colors';

type TabType = 'points' | 'cashback' | 'redemptions';

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function getTypeLabel(type: string): string {
  switch (type) {
    case 'earn': return 'Acquisto';
    case 'redeem': return 'Riscatto';
    case 'expire': return 'Scaduto';
    case 'manual': return 'Rettifica';
    default: return type;
  }
}

function getStatusLabel(status: string): string {
  switch (status) {
    case 'pending': return 'In attesa';
    case 'confirmed': return 'Confermato';
    case 'cancelled': return 'Annullato';
    default: return status;
  }
}

function getStatusColor(status: string, colors: ThemeColors): string {
  switch (status) {
    case 'confirmed': return colors.success;
    case 'pending': return colors.warning;
    case 'cancelled': return colors.error;
    default: return colors.textSecondary;
  }
}

export default function LoyaltyHistoryScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { customer, isLoggedIn } = useAuth();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const [activeTab, setActiveTab] = useState<TabType>('points');
  const [refreshing, setRefreshing] = useState(false);

  const historyQuery = useQuery<any>({
    queryKey: [`/api/loyalty/history?customer_id=${customer?.id}`],
    queryFn: getQueryFn({ on401: 'returnNull' }),
    enabled: isLoggedIn && !!customer?.id,
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await historyQuery.refetch();
    setRefreshing(false);
  }, [historyQuery]);

  const history = historyQuery.data || {};
  const pointsData = history.points || [];
  const cashbackData = history.cashback || [];
  const redemptionsData = history.redemptions || [];

  const renderPointsItem = ({ item }: { item: any }) => (
    <View style={styles.txRow}>
      <View style={[styles.txIcon, { backgroundColor: item.points > 0 ? `${colors.success}20` : `${colors.error}20` }]}>
        <Ionicons
          name={item.points > 0 ? 'add-circle-outline' : 'remove-circle-outline'}
          size={20}
          color={item.points > 0 ? colors.success : colors.error}
        />
      </View>
      <View style={styles.txInfo}>
        <Text style={styles.txDesc}>{item.description || getTypeLabel(item.type)}</Text>
        <View style={styles.txMetaRow}>
          <Text style={styles.txDate}>{formatDate(item.created_at)}</Text>
          <Text style={[styles.txStatus, { color: getStatusColor(item.status, colors) }]}>{getStatusLabel(item.status)}</Text>
        </View>
        {item.order_id && (
          <Text style={styles.txOrder}>Ordine #{item.order_id}</Text>
        )}
      </View>
      <Text style={[styles.txAmount, { color: item.points > 0 ? colors.success : colors.error }]}>
        {item.points > 0 ? '+' : ''}{item.points} pt
      </Text>
    </View>
  );

  const renderCashbackItem = ({ item }: { item: any }) => (
    <View style={styles.txRow}>
      <View style={[styles.txIcon, { backgroundColor: `${colors.success}20` }]}>
        <Ionicons name="cash-outline" size={20} color={colors.success} />
      </View>
      <View style={styles.txInfo}>
        <Text style={styles.txDesc}>Cashback ordine {item.order_id ? `#${item.order_id}` : ''}</Text>
        <View style={styles.txMetaRow}>
          <Text style={styles.txDate}>{formatDate(item.created_at)}</Text>
          <Text style={[styles.txStatus, { color: getStatusColor(item.status, colors) }]}>{getStatusLabel(item.status)}</Text>
        </View>
      </View>
      <Text style={[styles.txAmount, { color: colors.success }]}>+€{parseFloat(item.amount_euro).toFixed(2)}</Text>
    </View>
  );

  const renderRedemptionItem = ({ item }: { item: any }) => {
    const isExpired = !item.used && new Date(item.expires_at) < new Date();
    return (
      <View style={styles.txRow}>
        <View style={[styles.txIcon, { backgroundColor: item.used ? `${colors.textTertiary}20` : isExpired ? `${colors.error}20` : `${colors.accent}20` }]}>
          <Ionicons
            name="gift-outline"
            size={20}
            color={item.used ? colors.textTertiary : isExpired ? colors.error : colors.accent}
          />
        </View>
        <View style={styles.txInfo}>
          <Text style={styles.txDesc}>Codice: <Text style={styles.txCode}>{item.code}</Text></Text>
          <View style={styles.txMetaRow}>
            <Text style={styles.txDate}>{formatDate(item.created_at)}</Text>
            <Text style={[styles.txStatus, {
              color: item.used ? colors.textTertiary : isExpired ? colors.error : colors.success
            }]}>
              {item.used ? 'Usato' : isExpired ? 'Scaduto' : 'Attivo'}
            </Text>
          </View>
          <Text style={styles.txOrder}>{item.points_used} pt → €{parseFloat(item.discount_euro).toFixed(2)} sconto</Text>
        </View>
      </View>
    );
  };

  const tabs: { key: TabType; label: string; count: number }[] = [
    { key: 'points', label: 'Punti', count: pointsData.length },
    { key: 'cashback', label: 'Cashback', count: cashbackData.length },
    { key: 'redemptions', label: 'Riscatti', count: redemptionsData.length },
  ];

  const activeData = activeTab === 'points' ? pointsData : activeTab === 'cashback' ? cashbackData : redemptionsData;
  const activeRenderer = activeTab === 'points' ? renderPointsItem : activeTab === 'cashback' ? renderCashbackItem : renderRedemptionItem;

  return (
    <View style={[styles.container, { paddingTop: topPadding }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Storico Fedeltà</Text>
      </View>

      <View style={styles.tabBar}>
        {tabs.map(tab => (
          <Pressable
            key={tab.key}
            style={[styles.tab, activeTab === tab.key && styles.tabActive]}
            onPress={() => setActiveTab(tab.key)}
          >
            <Text style={[styles.tabText, activeTab === tab.key && styles.tabTextActive]}>{tab.label}</Text>
            {tab.count > 0 && (
              <View style={[styles.tabBadge, activeTab === tab.key && styles.tabBadgeActive]}>
                <Text style={[styles.tabBadgeText, activeTab === tab.key && styles.tabBadgeTextActive]}>{tab.count}</Text>
              </View>
            )}
          </Pressable>
        ))}
      </View>

      {historyQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : activeData.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="document-outline" size={48} color={colors.textTertiary} />
          <Text style={styles.emptyText}>Nessuna transazione</Text>
        </View>
      ) : (
        <FlatList
          data={activeData}
          keyExtractor={(item: any) => String(item.id)}
          renderItem={activeRenderer as any}
          contentContainerStyle={styles.list}
          onRefresh={onRefresh}
          refreshing={refreshing}
        />
      )}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 16, gap: 12 },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 20, fontFamily: 'Inter_700Bold', color: colors.text },
  tabBar: {
    flexDirection: 'row',
    marginHorizontal: 20,
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 4,
    marginBottom: 12,
  },
  tab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 10, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  tabActive: { backgroundColor: colors.accent },
  tabText: { fontSize: 13, fontFamily: 'Inter_500Medium', color: colors.textSecondary },
  tabTextActive: { color: '#fff', fontFamily: 'Inter_600SemiBold' },
  tabBadge: { backgroundColor: colors.border, borderRadius: 10, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  tabBadgeActive: { backgroundColor: 'rgba(255,255,255,0.25)' },
  tabBadgeText: { fontSize: 11, fontFamily: 'Inter_700Bold', color: colors.textSecondary },
  tabBadgeTextActive: { color: '#fff' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  emptyText: { fontSize: 15, fontFamily: 'Inter_400Regular', color: colors.textSecondary },
  list: { paddingHorizontal: 20, paddingBottom: 40 },
  txRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  txIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  txInfo: { flex: 1 },
  txDesc: { fontSize: 14, fontFamily: 'Inter_500Medium', color: colors.text, marginBottom: 3 },
  txCode: { fontFamily: 'Inter_700Bold', color: colors.accent },
  txMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  txDate: { fontSize: 11, fontFamily: 'Inter_400Regular', color: colors.textTertiary },
  txStatus: { fontSize: 11, fontFamily: 'Inter_600SemiBold' },
  txOrder: { fontSize: 11, fontFamily: 'Inter_400Regular', color: colors.textTertiary },
  txAmount: { fontSize: 15, fontFamily: 'Inter_700Bold', marginTop: 2 },
});
