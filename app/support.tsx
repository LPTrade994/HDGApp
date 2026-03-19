import { useState, useMemo } from 'react';
import { StyleSheet, Text, View, ScrollView, Pressable, Linking, Platform, LayoutAnimation } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { getQueryFn } from '@/lib/query-client';
import { useTheme } from '@/contexts/ThemeContext';
import { ThemeColors } from '@/constants/colors';

function FaqItem({ question, answer, colors, styles }: { question: string; answer: string; colors: ThemeColors; styles: any }) {
  const [expanded, setExpanded] = useState(false);

  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded(!expanded);
  };

  return (
    <Pressable style={styles.faqCard} onPress={toggle}>
      <View style={styles.faqHeader}>
        <Text style={styles.faqQuestion}>{question}</Text>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={colors.textTertiary}
        />
      </View>
      {expanded && <Text style={styles.faqAnswer}>{answer}</Text>}
    </Pressable>
  );
}

export default function SupportScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;

  const appConfigQuery = useQuery<any>({
    queryKey: ['/api/app-config'],
    queryFn: getQueryFn({ on401: 'throw' }),
  });

  const contact = appConfigQuery.data?.settings?.contact_info || {};
  const faqItems = appConfigQuery.data?.faq || [];

  const contactItems = [
    ...(contact.email ? [{
      icon: 'mail-outline' as const,
      title: 'Email',
      subtitle: contact.email,
      action: () => Linking.openURL(`mailto:${contact.email}`),
    }] : [{
      icon: 'mail-outline' as const,
      title: 'Email',
      subtitle: 'info@hdgaming.it',
      action: () => Linking.openURL('mailto:info@hdgaming.it'),
    }]),
    ...(contact.website ? [{
      icon: 'globe-outline' as const,
      title: 'Sito Web',
      subtitle: contact.website.replace('https://', ''),
      action: () => Linking.openURL(contact.website),
    }] : [{
      icon: 'globe-outline' as const,
      title: 'Sito Web',
      subtitle: 'hdgaming.it',
      action: () => Linking.openURL('https://hdgaming.it'),
    }]),
    ...(contact.whatsapp ? [{
      icon: 'logo-whatsapp' as const,
      title: 'WhatsApp',
      subtitle: 'Chatta con noi',
      action: () => Linking.openURL(`https://wa.me/${contact.whatsapp.replace(/[^0-9+]/g, '')}`),
    }] : []),
    ...(contact.phone ? [{
      icon: 'call-outline' as const,
      title: 'Telefono',
      subtitle: contact.phone,
      action: () => Linking.openURL(`tel:${contact.phone}`),
    }] : []),
  ];

  const defaultFaq = [
    { question: 'Come posso tracciare il mio ordine?', answer: 'Puoi controllare lo stato del tuo ordine nella sezione "I miei ordini" del tuo profilo.' },
    { question: 'Quali sono i tempi di spedizione?', answer: 'I prodotti disponibili vengono spediti in 1-3 giorni lavorativi.' },
    { question: 'Come posso effettuare un reso?', answer: 'Hai 14 giorni dalla ricezione del prodotto per richiedere un reso. Contattaci via email.' },
    { question: 'La spedizione è gratuita?', answer: 'La spedizione è gratuita per ordini superiori a 39,99.' },
  ];

  const displayFaq = faqItems.length > 0 ? faqItems : defaultFaq;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Assistenza</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <LinearGradient
          colors={['#6C5CE7', '#8B7CF6']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.aiBanner}
        >
          <View style={styles.aiBannerIconWrap}>
            <Ionicons name="sparkles" size={28} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.aiBannerTitle}>Assistente AI — Risposta immediata</Text>
            <Text style={styles.aiBannerSubtitle}>
              Il nostro assistente AI risponde in pochi secondi, disponibile 24/7.{'\n'}
              Risolve la maggior parte dei problemi all'istante — il team umano è sempre pronto per i casi complessi.
            </Text>
          </View>
        </LinearGradient>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Assistenza diretta</Text>
          <Text style={styles.sectionSubtitle}>Apri un ticket e ti risponderemo al più presto</Text>
          <Pressable style={({ pressed }) => [styles.contactCard, pressed && { opacity: 0.75 }]} onPress={() => router.push('/new-ticket' as any)}>
            <View style={[styles.contactIcon, { backgroundColor: colors.accentLight }]}>
              <Ionicons name="headset-outline" size={22} color={colors.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.contactTitle}>Apri un ticket</Text>
              <Text style={styles.contactSubtitle}>Contattaci direttamente per assistenza</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </Pressable>
          <Pressable style={({ pressed }) => [styles.contactCard, pressed && { opacity: 0.75 }]} onPress={() => router.push('/my-tickets' as any)}>
            <View style={[styles.contactIcon, { backgroundColor: colors.accentLight }]}>
              <Ionicons name="ticket-outline" size={22} color={colors.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.contactTitle}>I miei ticket</Text>
              <Text style={styles.contactSubtitle}>Traccia le tue richieste di assistenza</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Contattaci</Text>
          <Text style={styles.sectionSubtitle}>Siamo qui per aiutarti</Text>
          {contactItems.map((item, i) => (
            <Pressable key={i} style={styles.contactCard} onPress={item.action}>
              <View style={styles.contactIcon}>
                <Ionicons name={item.icon} size={22} color={colors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.contactTitle}>{item.title}</Text>
                <Text style={styles.contactSubtitle}>{item.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
            </Pressable>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Orari</Text>
          <View style={styles.hoursCard}>
            <View style={styles.hoursRow}>
              <View style={styles.hoursIcon}>
                <Ionicons name="time-outline" size={20} color={colors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.hoursLabel}>Lun - Ven</Text>
                <Text style={styles.hoursValue}>09:00 - 18:00</Text>
              </View>
            </View>
            <View style={styles.hoursDivider} />
            <View style={styles.hoursRow}>
              <View style={styles.hoursIcon}>
                <Ionicons name="time-outline" size={20} color={colors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.hoursLabel}>Sab - Dom</Text>
                <Text style={styles.hoursValue}>Chiuso</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Domande frequenti</Text>
          {displayFaq.map((item: any, i: number) => (
            <FaqItem
              key={i}
              question={item.question || item.q}
              answer={item.answer || item.a}
              colors={colors}
              styles={styles}
            />
          ))}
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
  section: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 20,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  sectionSubtitle: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    marginBottom: 4,
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.card,
    padding: 16,
    borderRadius: 14,
  },
  contactIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactTitle: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  contactSubtitle: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    marginTop: 2,
  },
  hoursCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 16,
  },
  hoursRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  hoursIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hoursLabel: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  hoursValue: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    marginTop: 2,
  },
  hoursDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 12,
    marginLeft: 54,
  },
  faqCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 16,
    gap: 8,
  },
  faqHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  faqQuestion: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
    flex: 1,
  },
  faqAnswer: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    lineHeight: 21,
  },
  aiBanner: {
    marginHorizontal: 20,
    marginTop: 12,
    marginBottom: 4,
    borderRadius: 16,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  aiBannerIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  aiBannerTitle: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
    color: '#fff',
    marginBottom: 6,
  },
  aiBannerSubtitle: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: 'rgba(255,255,255,0.85)',
    lineHeight: 19,
  },
});
