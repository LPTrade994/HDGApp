import { StyleSheet, Text, View, Pressable, ScrollView, Platform, Alert, Switch } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { ThemeColors } from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { getQueryFn } from '@/lib/query-client';
import { useTheme } from '@/contexts/ThemeContext';

export default function ProfileScreen() {
  const { colors, isDark, toggleTheme } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { customer, isLoggedIn, logout } = useAuth();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPadding = Platform.OS === 'web' ? 34 : insets.bottom;

  const ordersQuery = useQuery<any>({
    queryKey: [`/api/orders?customer=${customer?.id}`],
    queryFn: getQueryFn({ on401: 'throw' }),
    enabled: isLoggedIn && !!customer?.id,
  });

  const ordersCount = ordersQuery.data?.orders?.length || 0;

  const handleLogout = () => {
    Alert.alert(
      'Esci',
      'Sei sicuro di voler uscire dal tuo account?',
      [
        { text: 'Annulla', style: 'cancel' },
        { text: 'Esci', style: 'destructive', onPress: logout },
      ]
    );
  };

  if (!isLoggedIn) {
    return (
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: topPadding + 12 }]}>
          <Text style={styles.headerTitle}>Profilo</Text>
        </View>
        <View style={styles.loginPrompt}>
          <View style={styles.avatarPlaceholder}>
            <Ionicons name="person-outline" size={48} color={colors.textTertiary} />
          </View>
          <Text style={styles.loginTitle}>Accedi al tuo account</Text>
          <Text style={styles.loginSubtitle}>
            Visualizza i tuoi ordini e gestisci il tuo profilo
          </Text>
          <Pressable style={styles.loginBtn} onPress={() => router.push('/(auth)/login')}>
            <Text style={styles.loginBtnText}>Accedi</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/(auth)/register')}>
            <Text style={styles.registerLink}>Non hai un account? Registrati</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const initials = `${(customer?.first_name || '')[0] || ''}${(customer?.last_name || '')[0] || ''}`.toUpperCase() || '?';

  const menuSections = [
    {
      title: 'Acquisti',
      items: [
        { icon: 'receipt-outline' as const, label: 'I miei ordini', route: '/orders', badge: ordersCount || undefined },
        { icon: 'location-outline' as const, label: 'Indirizzi', route: '/addresses' },
        { icon: 'card-outline' as const, label: 'Metodi di pagamento', route: '/payment-methods' },
      ],
    },
    {
      title: 'Impostazioni',
      items: [
        { icon: 'notifications-outline' as const, label: 'Notifiche', route: '/notifications' },
        { 
          icon: isDark ? 'moon-outline' : 'sunny-outline' as const, 
          label: 'Tema chiaro', 
          isToggle: true, 
          value: !isDark, 
          onToggle: toggleTheme 
        },
      ],
    },
    {
      title: 'Informazioni',
      items: [
        { icon: 'help-circle-outline' as const, label: 'Assistenza', route: '/support' },
        { icon: 'information-circle-outline' as const, label: 'Chi siamo', route: '/about' },
      ],
    },
  ];

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.header, { paddingTop: topPadding + 12 }]}>
          <Text style={styles.headerTitle}>Profilo</Text>
        </View>

        <Pressable style={styles.profileCard} onPress={() => router.push('/edit-profile' as any)}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>
              {customer?.first_name} {customer?.last_name}
            </Text>
            <Text style={styles.profileEmail}>{customer?.email}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textTertiary} />
        </Pressable>

        {menuSections.map((section, sIdx) => (
          <View key={sIdx} style={styles.menuBlock}>
            <Text style={styles.menuSectionTitle}>{section.title}</Text>
            <View style={styles.menuSection}>
              {section.items.map((item, index) => (
                <Pressable
                  key={index}
                  style={[styles.menuItem, index < section.items.length - 1 && styles.menuItemBorder]}
                  onPress={() => {
                    if ((item as any).isToggle) {
                      (item as any).onToggle();
                    } else if (item.route) {
                      router.push(item.route as any);
                    }
                  }}
                >
                  <View style={styles.menuItemLeft}>
                    <View style={styles.menuIconWrap}>
                      <Ionicons name={item.icon} size={20} color={colors.accent} />
                    </View>
                    <Text style={styles.menuItemLabel}>{item.label}</Text>
                  </View>
                  <View style={styles.menuItemRight}>
                    {(item as any).isToggle ? (
                      <Switch
                        value={(item as any).value}
                        onValueChange={(item as any).onToggle}
                        trackColor={{ false: colors.border, true: colors.accent }}
                        thumbColor={Platform.OS === 'ios' ? undefined : '#fff'}
                      />
                    ) : (
                      <>
                        {(item as any).badge > 0 && (
                          <View style={styles.menuBadge}>
                            <Text style={styles.menuBadgeText}>{(item as any).badge}</Text>
                          </View>
                        )}
                        <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
                      </>
                    )}
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        ))}

        <Pressable style={styles.logoutBtn} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color={colors.error} />
          <Text style={styles.logoutText}>Esci</Text>
        </Pressable>

        <Text style={[styles.versionText, { paddingBottom: bottomPadding + 12 }]}>HDGaming v1.0.0</Text>
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  headerTitle: {
    fontSize: 28,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  loginPrompt: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingBottom: 100,
  },
  avatarPlaceholder: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  loginTitle: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  loginSubtitle: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 40,
  },
  loginBtn: {
    backgroundColor: colors.accent,
    paddingHorizontal: 40,
    paddingVertical: 14,
    borderRadius: 28,
    marginTop: 8,
  },
  loginBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  registerLink: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.accent,
    marginTop: 4,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: '#fff',
  },
  profileInfo: {
    flex: 1,
    gap: 2,
  },
  profileName: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  profileEmail: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  menuBlock: {
    marginBottom: 8,
  },
  menuSectionTitle: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: colors.textTertiary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    paddingHorizontal: 20,
    marginBottom: 8,
  },
  menuSection: {
    marginHorizontal: 20,
    backgroundColor: colors.card,
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 8,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  menuItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  menuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  menuIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuItemLabel: {
    fontSize: 15,
    fontFamily: 'Inter_500Medium',
    color: colors.text,
  },
  menuItemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  menuBadge: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    minWidth: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  menuBadgeText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginHorizontal: 20,
    marginTop: 16,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: `${colors.error}15`,
  },
  logoutText: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: colors.error,
  },
  versionText: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
    textAlign: 'center',
    marginTop: 24,
  },
});
