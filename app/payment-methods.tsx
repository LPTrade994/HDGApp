import { StyleSheet, Text, View, ScrollView, Pressable, Platform, ActivityIndicator } from 'react-native';
import { useMemo } from 'react';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { getQueryFn } from '@/lib/query-client';
import { useTheme } from '@/contexts/ThemeContext';
import { ThemeColors } from '@/constants/colors';

interface PaymentGateway {
  id: string;
  title: string;
  description: string;
}

interface GatewayCategory {
  title: string;
  icon: string;
  iconSet: 'ionicons' | 'material';
  gateways: PaymentGateway[];
}

const CATEGORY_MAP: Record<string, string> = {
  'revolut_cc': 'cards',
  'revolut_payment_request': 'wallets',
  'ppcp-gateway': 'wallets',
  'scalapay': 'installments',
  'klarna_payments': 'installments',
  'bacs': 'other',
  'cod': 'other',
  'cheque': 'other',
};

const CATEGORIES: Record<string, { title: string; icon: string; iconSet: 'ionicons' | 'material'; order: number }> = {
  cards: { title: 'Carte di credito e debito', icon: 'card-outline', iconSet: 'ionicons', order: 1 },
  wallets: { title: 'Portafogli digitali', icon: 'wallet-outline', iconSet: 'ionicons', order: 2 },
  installments: { title: 'Paga in rate', icon: 'credit-card-clock-outline', iconSet: 'material', order: 3 },
  other: { title: 'Altro', icon: 'ellipsis-horizontal-circle-outline', iconSet: 'ionicons', order: 4 },
};

function getPaymentIcon(id: string): { set: 'ionicons' | 'material'; name: string } {
  switch (id) {
    case 'revolut_cc':
      return { set: 'ionicons', name: 'card-outline' };
    case 'revolut_payment_request':
      return { set: 'ionicons', name: 'card-outline' };
    case 'ppcp-gateway':
      return { set: 'ionicons', name: 'logo-paypal' };
    case 'scalapay':
      return { set: 'material', name: 'credit-card-clock-outline' };
    case 'klarna_payments':
      return { set: 'material', name: 'credit-card-clock-outline' };
    case 'bacs':
      return { set: 'ionicons', name: 'business-outline' };
    case 'cod':
      return { set: 'ionicons', name: 'cash-outline' };
    case 'cheque':
      return { set: 'ionicons', name: 'storefront-outline' };
    default:
      return { set: 'ionicons', name: 'wallet-outline' };
  }
}

function groupGateways(gateways: PaymentGateway[]): GatewayCategory[] {
  const groups: Record<string, PaymentGateway[]> = {};

  gateways.forEach(gw => {
    const catKey = CATEGORY_MAP[gw.id] || 'other';
    if (!groups[catKey]) groups[catKey] = [];
    groups[catKey].push(gw);
  });

  return Object.entries(groups)
    .map(([key, gws]) => {
      const catInfo = CATEGORIES[key] || CATEGORIES.other;
      return {
        title: catInfo.title,
        icon: catInfo.icon,
        iconSet: catInfo.iconSet,
        gateways: gws,
        order: catInfo.order,
      };
    })
    .sort((a, b) => (a as any).order - (b as any).order)
    .map(({ order, ...rest }) => rest) as GatewayCategory[];
}

export default function PaymentMethodsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPadding = Platform.OS === 'web' ? 34 : insets.bottom;

  const gatewaysQuery = useQuery<PaymentGateway[]>({
    queryKey: ['/api/payment-gateways'],
    queryFn: getQueryFn({ on401: 'throw' }),
  });

  const gateways = gatewaysQuery.data || [];
  const categories = groupGateways(gateways);

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Metodi di pagamento</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 40 + bottomPadding }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.subtitleWrap}>
          <Text style={styles.subtitle}>
            Metodi di pagamento accettati per i tuoi acquisti su HDGaming
          </Text>
        </View>

        {gatewaysQuery.isLoading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        ) : gatewaysQuery.isError ? (
          <View style={styles.errorWrap}>
            <Ionicons name="alert-circle-outline" size={48} color={colors.textTertiary} />
            <Text style={styles.errorText}>Impossibile caricare i metodi di pagamento</Text>
            <Pressable style={styles.retryBtn} onPress={() => gatewaysQuery.refetch()}>
              <Text style={styles.retryText}>Riprova</Text>
            </Pressable>
          </View>
        ) : gateways.length === 0 ? (
          <View style={styles.errorWrap}>
            <Ionicons name="wallet-outline" size={48} color={colors.textTertiary} />
            <Text style={styles.errorText}>Nessun metodo di pagamento disponibile</Text>
          </View>
        ) : (
          <View style={styles.categoriesWrap}>
            {categories.map((cat, catIdx) => (
              <View key={catIdx} style={styles.categoryBlock}>
                <View style={styles.categoryHeader}>
                  <View style={styles.categoryIconWrap}>
                    {cat.iconSet === 'ionicons' ? (
                      <Ionicons name={cat.icon as any} size={16} color={colors.accent} />
                    ) : (
                      <MaterialCommunityIcons name={cat.icon as any} size={16} color={colors.accent} />
                    )}
                  </View>
                  <Text style={styles.categoryTitle}>{cat.title}</Text>
                </View>
                <View style={styles.gatewayList}>
                  {cat.gateways.map((gateway, index) => {
                    const iconInfo = getPaymentIcon(gateway.id);
                    return (
                      <View
                        key={gateway.id}
                        style={[styles.gatewayCard, index < cat.gateways.length - 1 && styles.gatewayBorder]}
                      >
                        <View style={styles.gatewayIcon}>
                          {iconInfo.set === 'ionicons' ? (
                            <Ionicons name={iconInfo.name as any} size={20} color={colors.accent} />
                          ) : (
                            <MaterialCommunityIcons name={iconInfo.name as any} size={20} color={colors.accent} />
                          )}
                        </View>
                        <View style={styles.gatewayInfo}>
                          <Text style={styles.gatewayTitle}>{gateway.title}</Text>
                          {gateway.description ? (
                            <Text style={styles.gatewayDesc} numberOfLines={2}>
                              {gateway.description.replace(/<[^>]*>/g, '')}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={styles.infoSection}>
          <View style={styles.infoCard}>
            <View style={styles.infoIconWrap}>
              <Ionicons name="shield-checkmark-outline" size={20} color={colors.success} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.infoTitle}>Pagamenti sicuri</Text>
              <Text style={styles.infoDesc}>
                Tutti i pagamenti vengono elaborati in modo sicuro sul nostro sito web hdgaming.it durante il checkout
              </Text>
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
  subtitleWrap: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    lineHeight: 20,
  },
  loadingWrap: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  errorWrap: {
    paddingVertical: 60,
    alignItems: 'center',
    gap: 12,
  },
  errorText: {
    fontSize: 15,
    fontFamily: 'Inter_500Medium',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  retryBtn: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: colors.accent,
    marginTop: 4,
  },
  retryText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  categoriesWrap: {
    paddingHorizontal: 20,
    gap: 20,
  },
  categoryBlock: {
    gap: 10,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  categoryIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: colors.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryTitle: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  gatewayList: {
    backgroundColor: colors.card,
    borderRadius: 14,
    overflow: 'hidden',
  },
  gatewayCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
  },
  gatewayBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  gatewayIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gatewayInfo: {
    flex: 1,
    gap: 2,
  },
  gatewayTitle: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  gatewayDesc: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    lineHeight: 18,
  },
  infoSection: {
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.card,
    padding: 16,
    borderRadius: 14,
  },
  infoIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: `${colors.success}20`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoTitle: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  infoDesc: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    lineHeight: 19,
    marginTop: 2,
  },
});
