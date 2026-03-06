import { StyleSheet, Text, View, ScrollView, Pressable, Linking, Platform } from 'react-native';
import { useMemo } from 'react';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { getQueryFn } from '@/lib/query-client';
import { useTheme } from '@/contexts/ThemeContext';
import { ThemeColors } from '@/constants/colors';

export default function AboutScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;

  const appConfigQuery = useQuery<any>({
    queryKey: ['/api/app-config'],
    queryFn: getQueryFn({ on401: 'throw' }),
  });

  const about = appConfigQuery.data?.settings?.about_text || {};
  const social = appConfigQuery.data?.settings?.social_links || {};
  const contact = appConfigQuery.data?.settings?.contact_info || {};

  const title = about.title || 'HDGaming.it';
  const subtitle = about.subtitle || 'Il tuo negozio di gaming di fiducia';
  const description = about.description || 'HDGaming.it è il punto di riferimento per tutti gli appassionati di gaming in Italia. Offriamo una vasta selezione di videogiochi, console, accessori, carte collezionabili e molto altro, con prezzi competitivi e un servizio clienti dedicato.';
  const description2 = about.description2 || 'La nostra missione è rendere il gaming accessibile a tutti, offrendo prodotti originali e garantiti, spedizioni rapide e un\'esperienza d\'acquisto semplice e sicura.';
  const websiteUrl = contact.website || 'https://hdgaming.it';

  const socialLinks = [
    ...(social.instagram ? [{ icon: 'logo-instagram', url: social.instagram }] : []),
    ...(social.facebook ? [{ icon: 'logo-facebook', url: social.facebook }] : []),
    ...(social.tiktok ? [{ icon: 'logo-tiktok', url: social.tiktok }] : []),
  ];

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Chi siamo</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <View style={styles.logoSection}>
          <Image
            source={require('@/assets/images/logo.png')}
            style={styles.logo}
            contentFit="contain"
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
          <Text style={styles.paragraph}>{description}</Text>
          {description2 ? <Text style={styles.paragraph}>{description2}</Text> : null}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Perché sceglierci</Text>
          {[
            { icon: 'shield-checkmark-outline', text: 'Prodotti 100% originali e garantiti' },
            { icon: 'rocket-outline', text: 'Spedizioni rapide in 1-3 giorni lavorativi' },
            { icon: 'car-outline', text: 'Spedizione gratuita sopra i 39,99€' },
            { icon: 'headset-outline', text: 'Assistenza clienti dedicata' },
            { icon: 'lock-closed-outline', text: 'Pagamenti sicuri e protetti' },
            { icon: 'refresh-outline', text: 'Reso facile entro 14 giorni' },
          ].map((item, i) => (
            <View key={i} style={styles.featureRow}>
              <View style={styles.featureIcon}>
                <Ionicons name={item.icon as any} size={20} color={colors.accent} />
              </View>
              <Text style={styles.featureText}>{item.text}</Text>
            </View>
          ))}
        </View>

        {socialLinks.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Seguici</Text>
            <View style={styles.socialRow}>
              {socialLinks.map((item, i) => (
                <Pressable key={i} style={styles.socialBtn} onPress={() => Linking.openURL(item.url)}>
                  <Ionicons name={item.icon as any} size={24} color={colors.text} />
                </Pressable>
              ))}
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Pressable style={styles.websiteBtn} onPress={() => Linking.openURL(websiteUrl)}>
            <Ionicons name="globe-outline" size={20} color="#fff" />
            <Text style={styles.websiteBtnText}>Visita {websiteUrl.replace('https://', '')}</Text>
          </Pressable>
        </View>

        <View style={styles.legalSection}>
          <Text style={styles.legalTitle}>Informazioni legali</Text>
          <Text style={styles.legalText}>HDGaming.it</Text>
          <Text style={styles.legalText}>P.IVA: IT04599370616</Text>
        </View>

        <View style={styles.versionSection}>
          <Text style={styles.versionText}>Versione app: 1.0.0</Text>
        </View>

        <Text style={styles.copyright}>© 2026 HDGaming.it - Tutti i diritti riservati</Text>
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
  logoSection: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  logo: {
    width: 200,
    height: 50,
  },
  section: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 10,
  },
  title: {
    fontSize: 28,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  subtitle: {
    fontSize: 16,
    fontFamily: 'Inter_500Medium',
    color: colors.accent,
    marginBottom: 4,
  },
  paragraph: {
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    lineHeight: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
    marginBottom: 4,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 6,
  },
  featureIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: {
    fontSize: 15,
    fontFamily: 'Inter_500Medium',
    color: colors.text,
    flex: 1,
  },
  socialRow: {
    flexDirection: 'row',
    gap: 12,
  },
  socialBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  websiteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.accent,
    paddingVertical: 14,
    borderRadius: 14,
  },
  websiteBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  legalSection: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    marginHorizontal: 20,
    backgroundColor: colors.card,
    borderRadius: 16,
    gap: 6,
    marginBottom: 16,
  },
  legalTitle: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
    marginBottom: 4,
  },
  legalText: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    lineHeight: 20,
  },
  versionSection: {
    alignItems: 'center' as const,
    paddingVertical: 8,
  },
  versionText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
  },
  copyright: {
    textAlign: 'center' as const,
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
    paddingVertical: 20,
  },
});
