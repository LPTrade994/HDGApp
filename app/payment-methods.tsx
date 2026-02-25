import { StyleSheet, Text, View, ScrollView, Pressable, Platform, ActivityIndicator } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import Colors from '@/constants/colors';
import { getQueryFn } from '@/lib/query-client';

interface PaymentGateway {
  id: string;
  title: string;
  description: string;
}

function getPaymentIcon(id: string): { set: 'ionicons' | 'material'; name: string } {
  switch (id) {
    case 'revolut_cc':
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
    case 'apple_pay':
      return { set: 'ionicons', name: 'logo-apple' };
    case 'google_pay':
      return { set: 'ionicons', name: 'logo-google' };
    case 'ritiro_sede':
      return { set: 'ionicons', name: 'storefront-outline' };
    default:
      return { set: 'ionicons', name: 'wallet-outline' };
  }
}

export default function PaymentMethodsScreen() {
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;

  const gatewaysQuery = useQuery<PaymentGateway[]>({
    queryKey: ['/api/payment-gateways'],
    queryFn: getQueryFn({ on401: 'throw' }),
  });

  const gateways = gatewaysQuery.data || [];

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Colors.dark.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Metodi di pagamento</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <View style={styles.section}>
          <Text style={styles.sectionSubtitle}>
            Metodi di pagamento accettati per i tuoi acquisti
          </Text>
        </View>

        {gatewaysQuery.isLoading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={Colors.dark.accent} />
          </View>
        ) : gatewaysQuery.isError ? (
          <View style={styles.errorWrap}>
            <Ionicons name="alert-circle-outline" size={48} color={Colors.dark.textTertiary} />
            <Text style={styles.errorText}>Impossibile caricare i metodi di pagamento</Text>
            <Pressable style={styles.retryBtn} onPress={() => gatewaysQuery.refetch()}>
              <Text style={styles.retryText}>Riprova</Text>
            </Pressable>
          </View>
        ) : gateways.length === 0 ? (
          <View style={styles.errorWrap}>
            <Ionicons name="wallet-outline" size={48} color={Colors.dark.textTertiary} />
            <Text style={styles.errorText}>Nessun metodo di pagamento disponibile</Text>
          </View>
        ) : (
          <View style={styles.listSection}>
            {gateways.map((gateway, index) => {
              const iconInfo = getPaymentIcon(gateway.id);
              return (
                <View
                  key={gateway.id}
                  style={[styles.gatewayCard, index < gateways.length - 1 && styles.gatewayBorder]}
                >
                  <View style={styles.gatewayIcon}>
                    {iconInfo.set === 'ionicons' ? (
                      <Ionicons name={iconInfo.name as any} size={22} color={Colors.dark.accent} />
                    ) : (
                      <MaterialCommunityIcons name={iconInfo.name as any} size={22} color={Colors.dark.accent} />
                    )}
                  </View>
                  <View style={styles.gatewayInfo}>
                    <Text style={styles.gatewayTitle}>{gateway.title}</Text>
                    {gateway.description ? (
                      <Text style={styles.gatewayDesc} numberOfLines={3}>
                        {gateway.description.replace(/<[^>]*>/g, '')}
                      </Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        )}

        <View style={styles.infoSection}>
          <View style={styles.infoCard}>
            <View style={styles.infoIconWrap}>
              <Ionicons name="shield-checkmark-outline" size={20} color={Colors.dark.success} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.infoTitle}>Pagamenti sicuri</Text>
              <Text style={styles.infoDesc}>
                Tutti i pagamenti sono elaborati in modo sicuro attraverso il nostro sito web
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.dark.background,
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
    paddingBottom: 16,
  },
  sectionSubtitle: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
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
    color: Colors.dark.textSecondary,
    textAlign: 'center',
  },
  retryBtn: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: Colors.dark.accent,
    marginTop: 4,
  },
  retryText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  listSection: {
    marginHorizontal: 20,
    backgroundColor: Colors.dark.card,
    borderRadius: 16,
    overflow: 'hidden',
  },
  gatewayCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
  },
  gatewayBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  gatewayIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: Colors.dark.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gatewayInfo: {
    flex: 1,
    gap: 3,
  },
  gatewayTitle: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  gatewayDesc: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
    lineHeight: 19,
  },
  infoSection: {
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Colors.dark.card,
    padding: 16,
    borderRadius: 14,
  },
  infoIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: 'rgba(52, 199, 89, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoTitle: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  infoDesc: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
    lineHeight: 19,
    marginTop: 2,
  },
});
