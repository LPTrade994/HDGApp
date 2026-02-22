import { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, View, ScrollView, Pressable, Switch, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Colors from '@/constants/colors';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const PREFS_KEY = 'hdg_notification_prefs';

interface NotifPrefs {
  ordersEnabled: boolean;
  promotionsEnabled: boolean;
  newsEnabled: boolean;
}

const defaultPrefs: NotifPrefs = {
  ordersEnabled: true,
  promotionsEnabled: true,
  newsEnabled: true,
};

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
  const [prefs, setPrefs] = useState<NotifPrefs>(defaultPrefs);

  useEffect(() => {
    checkPermission();
    loadPrefs();
  }, []);

  async function checkPermission() {
    if (Platform.OS === 'web') {
      setPermissionGranted(true);
      return;
    }
    const { status } = await Notifications.getPermissionsAsync();
    setPermissionGranted(status === 'granted');
  }

  async function requestPermission() {
    const { status } = await Notifications.requestPermissionsAsync();
    setPermissionGranted(status === 'granted');
  }

  async function loadPrefs() {
    try {
      const stored = await AsyncStorage.getItem(PREFS_KEY);
      if (stored) setPrefs(JSON.parse(stored));
    } catch {}
  }

  async function updatePref(key: keyof NotifPrefs, value: boolean) {
    const updated = { ...prefs, [key]: value };
    setPrefs(updated);
    await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(updated));
  }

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
            <Ionicons name="notifications-off-outline" size={32} color={Colors.dark.warning} />
            <Text style={styles.permissionTitle}>Notifiche disabilitate</Text>
            <Text style={styles.permissionText}>
              Attiva le notifiche per ricevere aggiornamenti sui tuoi ordini e sulle promozioni.
            </Text>
            <Pressable style={styles.permissionBtn} onPress={requestPermission}>
              <Text style={styles.permissionBtnText}>Attiva notifiche</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Preferenze notifiche</Text>

          <View style={styles.prefCard}>
            <View style={styles.prefItem}>
              <View style={styles.prefLeft}>
                <View style={[styles.prefIcon, { backgroundColor: '#3B82F620' }]}>
                  <Ionicons name="receipt-outline" size={18} color="#3B82F6" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.prefTitle}>Ordini</Text>
                  <Text style={styles.prefDesc}>Aggiornamenti sullo stato degli ordini</Text>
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
                  <Text style={styles.prefDesc}>Nuovi prodotti e uscite imminenti</Text>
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
            Puoi modificare le impostazioni delle notifiche in qualsiasi momento. Le notifiche sugli ordini ti terranno aggiornato sui tuoi acquisti.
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
  section: {
    paddingHorizontal: 20,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
  },
  prefCard: {
    backgroundColor: Colors.dark.card,
    borderRadius: 16,
    overflow: 'hidden',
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
