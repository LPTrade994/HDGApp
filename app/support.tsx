import { StyleSheet, Text, View, ScrollView, Pressable, Linking, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Colors from '@/constants/colors';

export default function SupportScreen() {
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;

  const contactItems = [
    {
      icon: 'mail-outline' as const,
      title: 'Email',
      subtitle: 'info@hdgaming.it',
      action: () => Linking.openURL('mailto:info@hdgaming.it'),
    },
    {
      icon: 'globe-outline' as const,
      title: 'Sito Web',
      subtitle: 'hdgaming.it',
      action: () => Linking.openURL('https://hdgaming.it'),
    },
    {
      icon: 'logo-whatsapp' as const,
      title: 'WhatsApp',
      subtitle: 'Chatta con noi',
      action: () => Linking.openURL('https://wa.me/+39'),
    },
  ];

  const faqItems = [
    {
      q: 'Come posso tracciare il mio ordine?',
      a: 'Puoi controllare lo stato del tuo ordine nella sezione "I miei ordini" del tuo profilo. Riceverai anche notifiche sugli aggiornamenti.',
    },
    {
      q: 'Quali sono i tempi di spedizione?',
      a: 'I prodotti disponibili vengono spediti in 1-3 giorni lavorativi. Per i pre-ordini, la spedizione avviene dopo la data di rilascio ufficiale.',
    },
    {
      q: 'Come posso effettuare un reso?',
      a: 'Hai 14 giorni dalla ricezione del prodotto per richiedere un reso. Contattaci via email per avviare la procedura.',
    },
    {
      q: 'La spedizione è gratuita?',
      a: 'Sì, la spedizione è gratuita per ordini superiori a 39,99€. Per ordini inferiori, il costo è di 5,99€.',
    },
  ];

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={Colors.dark.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Assistenza</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Contattaci</Text>
          <Text style={styles.sectionSubtitle}>Siamo qui per aiutarti</Text>
          {contactItems.map((item, i) => (
            <Pressable key={i} style={styles.contactCard} onPress={item.action}>
              <View style={styles.contactIcon}>
                <Ionicons name={item.icon} size={22} color={Colors.dark.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.contactTitle}>{item.title}</Text>
                <Text style={styles.contactSubtitle}>{item.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Colors.dark.textTertiary} />
            </Pressable>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Domande frequenti</Text>
          {faqItems.map((item, i) => (
            <View key={i} style={styles.faqCard}>
              <Text style={styles.faqQuestion}>{item.q}</Text>
              <Text style={styles.faqAnswer}>{item.a}</Text>
            </View>
          ))}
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
    paddingTop: 8,
    paddingBottom: 20,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
  },
  sectionSubtitle: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
    marginBottom: 4,
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Colors.dark.card,
    padding: 16,
    borderRadius: 14,
  },
  contactIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: Colors.dark.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactTitle: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  contactSubtitle: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
    marginTop: 2,
  },
  faqCard: {
    backgroundColor: Colors.dark.card,
    borderRadius: 14,
    padding: 16,
    gap: 8,
  },
  faqQuestion: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  faqAnswer: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
    lineHeight: 21,
  },
});
