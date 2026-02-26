import { StyleSheet, Text, View, ScrollView, Pressable, Switch, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Colors from '@/constants/colors';
import { useNotifications } from '@/contexts/NotificationContext';

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const { permissionGranted, prefs, updatePref, requestPermission } = useNotifications();

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Colors.dark.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Notifiche</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {permissionGranted === false && Platform.OS !== 'web' && (
          <View style={styles.permissionCard}>
            <View style={styles.permissionIconWrap}>
              <Ionicons name="notifications-off-outline" size={32} color={Colors.dark.warning} />
            </View>
            <Text style={styles.permissionTitle}>Notifiche disabilitate</Text>
            <Text style={styles.permissionText}>
              Attiva le notifiche per ricevere aggiornamenti sui tuoi ordini e sulle promozioni.
            </Text>
            <Pressable style={styles.permissionBtn} onPress={requestPermission}>
              <Ionicons name="notifications-outline" size={18} color="#fff" />
              <Text style={styles.permissionBtnText}>Attiva notifiche</Text>
            </Pressable>
          </View>
        )}

        {permissionGranted === true && Platform.OS !== 'web' && (
          <View style={styles.statusCard}>
            <View style={[styles.statusDot, { backgroundColor: Colors.dark.success }]} />
            <Text style={styles.statusText}>Notifiche attive</Text>
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Preferenze notifiche</Text>
          <Text style={styles.sectionSubtitle}>Scegli quali notifiche vuoi ricevere</Text>

          <View style={styles.prefCard}>
            <View style={styles.prefItem}>
              <View style={styles.prefLeft}>
                <View style={[styles.prefIcon, { backgroundColor: '#3B82F620' }]}>
                  <Ionicons name="receipt-outline" size={18} color="#3B82F6" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.prefTitle}>Ordini</Text>
                  <Text style={styles.prefDesc}>Conferme, aggiornamenti spedizione, consegna</Text>
                </View>
              </View>
              <Switch
                value={prefs.ordersEnabled}
                onValueChange={v => updatePref('ordersEnabled', v)}
                trackColor={{ false: Colors.dark.card, true: Colors.dark.accent }}
                thumbColor="#fff"
              />
            </View>

            <View style={styles.prefDivider} />

            <View style={styles.prefItem}>
              <View style={styles.prefLeft}>
                <View style={[styles.prefIcon, { backgroundColor: `${Colors.dark.accent}20` }]}>
                  <Ionicons name="pricetag-outline" size={18} color={Colors.dark.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.prefTitle}>Promozioni</Text>
                  <Text style={styles.prefDesc}>Sconti, offerte speciali e codici sconto</Text>
                </View>
              </View>
              <Switch
                value={prefs.promotionsEnabled}
                onValueChange={v => updatePref('promotionsEnabled', v)}
                trackColor={{ false: Colors.dark.card, true: Colors.dark.accent }}
                thumbColor="#fff"
              />
            </View>

            <View style={styles.prefDivider} />

            <View style={styles.prefItem}>
              <View style={styles.prefLeft}>
                <View style={[styles.prefIcon, { backgroundColor: `${Colors.dark.success}20` }]}>
                  <Ionicons name="megaphone-outline" size={18} color={Colors.dark.success} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.prefTitle}>Novità</Text>
                  <Text style={styles.prefDesc}>Nuovi prodotti, uscite e restocks</Text>
                </View>
              </View>
              <Switch
                value={prefs.newsEnabled}
                onValueChange={v => updatePref('newsEnabled', v)}
                trackColor={{ false: Colors.dark.card, true: Colors.dark.accent }}
                thumbColor="#fff"
              />
            </View>
          </View>
        </View>

        <View style={styles.infoSection}>
          <Ionicons name="information-circle-outline" size={18} color={Colors.dark.textTertiary} />
          <Text style={styles.infoText}>
            Le tue preferenze vengono sincronizzate automaticamente. Le notifiche sugli ordini ti terranno aggiornato sui tuoi acquisti.
          </Text>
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
  permissionCard: {
    marginHorizontal: 20,
    backgroundColor: Colors.dark.card,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  permissionIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: `${Colors.dark.warning}15`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  permissionTitle: {
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  permissionText: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  permissionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.dark.accent,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 4,
  },
  permissionBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  statusCard: {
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
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.success,
  },
  section: {
    paddingHorizontal: 20,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
  },
  sectionSubtitle: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
    marginBottom: 4,
  },
  prefCard: {
    backgroundColor: Colors.dark.card,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  prefItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  prefLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    marginRight: 12,
  },
  prefIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prefTitle: {
    fontSize: 15,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.text,
  },
  prefDesc: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
    marginTop: 2,
  },
  prefDivider: {
    height: 1,
    backgroundColor: Colors.dark.border,
    marginLeft: 64,
  },
  infoSection: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  infoText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
    flex: 1,
    lineHeight: 19,
  },
});
