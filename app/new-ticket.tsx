import { useState, useMemo, useRef } from 'react';
import {
  StyleSheet, Text, View, ScrollView, Pressable, Platform,
  TextInput, Alert, ActivityIndicator, KeyboardAvoidingView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { ThemeColors } from '@/constants/colors';
import { apiRequest } from '@/lib/query-client';

const CATEGORIES = [
  { value: 'order_issue', label: 'Problema con un ordine', icon: 'receipt-outline' },
  { value: 'product_question', label: 'Domanda su un prodotto', icon: 'help-circle-outline' },
  { value: 'shipping', label: 'Spedizione', icon: 'cube-outline' },
  { value: 'returns', label: 'Reso o rimborso', icon: 'return-up-back-outline' },
  { value: 'other', label: 'Altro', icon: 'chatbubble-ellipses-outline' },
];

export default function NewTicketScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const { customer, isLoggedIn } = useAuth();

  const [category, setCategory] = useState('other');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState(isLoggedIn && customer ? customer.email : '');
  const [name, setName] = useState(
    isLoggedIn && customer ? `${customer.first_name} ${customer.last_name}`.trim() : ''
  );
  const [loading, setLoading] = useState(false);
  const [showCategories, setShowCategories] = useState(false);

  const selectedCategory = CATEGORIES.find(c => c.value === category) || CATEGORIES[4];

  async function handleSubmit() {
    if (!email.trim()) { Alert.alert('Errore', 'Inserisci la tua email'); return; }
    if (!subject.trim()) { Alert.alert('Errore', 'Inserisci un soggetto'); return; }
    if (!message.trim()) { Alert.alert('Errore', 'Scrivi il tuo messaggio'); return; }

    setLoading(true);
    try {
      const body: any = {
        customer_email: email.trim(),
        customer_name: name.trim() || 'Utente',
        subject: subject.trim(),
        category,
        message: message.trim(),
      };
      if (isLoggedIn && customer) {
        body.customer_id = customer.id;
      }

      const res = await apiRequest('POST', '/api/tickets', body);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Errore invio ticket');

      Alert.alert(
        'Ticket inviato!',
        'La tua richiesta è stata ricevuta. Ti risponderemo il prima possibile.',
        [{ text: 'OK', onPress: () => {
          if (isLoggedIn) {
            router.replace('/my-tickets' as any);
          } else {
            router.back();
          }
        }}]
      );
    } catch (e: any) {
      Alert.alert('Errore', e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Nuovo ticket</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.intro}>
          Compila il modulo qui sotto e il nostro team ti risponderà il prima possibile.
        </Text>

        {!isLoggedIn && (
          <>
            <Text style={styles.fieldLabel}>Nome</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Il tuo nome"
              placeholderTextColor={colors.textTertiary}
              autoCapitalize="words"
            />

            <Text style={styles.fieldLabel}>Email *</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="la-tua@email.it"
              placeholderTextColor={colors.textTertiary}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </>
        )}

        <Text style={styles.fieldLabel}>Categoria *</Text>
        <Pressable
          style={styles.pickerBtn}
          onPress={() => setShowCategories(!showCategories)}
        >
          <Ionicons name={selectedCategory.icon as any} size={18} color={colors.accent} />
          <Text style={styles.pickerBtnText}>{selectedCategory.label}</Text>
          <Ionicons name={showCategories ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textTertiary} />
        </Pressable>
        {showCategories && (
          <View style={styles.categoriesList}>
            {CATEGORIES.map(c => (
              <Pressable
                key={c.value}
                style={[styles.categoryOption, category === c.value && styles.categoryOptionSelected]}
                onPress={() => { setCategory(c.value); setShowCategories(false); }}
              >
                <Ionicons name={c.icon as any} size={18} color={category === c.value ? colors.accent : colors.textSecondary} />
                <Text style={[styles.categoryOptionText, category === c.value && { color: colors.accent }]}>
                  {c.label}
                </Text>
                {category === c.value && <Ionicons name="checkmark" size={16} color={colors.accent} />}
              </Pressable>
            ))}
          </View>
        )}

        <Text style={styles.fieldLabel}>Soggetto *</Text>
        <TextInput
          style={styles.input}
          value={subject}
          onChangeText={setSubject}
          placeholder="Descrivi brevemente il problema"
          placeholderTextColor={colors.textTertiary}
          maxLength={120}
        />
        <Text style={[styles.charCounter, subject.length > 100 && styles.charCounterWarn]}>
          {subject.length}/120
        </Text>

        <Text style={styles.fieldLabel}>Messaggio *</Text>
        <TextInput
          style={[styles.input, styles.textarea]}
          value={message}
          onChangeText={setMessage}
          placeholder="Descrivi dettagliatamente la tua richiesta..."
          placeholderTextColor={colors.textTertiary}
          multiline
          numberOfLines={6}
          textAlignVertical="top"
          maxLength={2000}
        />
        <Text style={[styles.charCounter, message.length > 1800 && styles.charCounterWarn]}>
          {message.length}/2000
        </Text>

        <Pressable
          style={[styles.submitBtn, loading && { opacity: 0.6 }]}
          onPress={handleSubmit}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Ionicons name="send-outline" size={18} color="#fff" />
              <Text style={styles.submitBtnText}>Invia richiesta</Text>
            </>
          )}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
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
  scroll: { flex: 1 },
  intro: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    lineHeight: 21,
    marginBottom: 24,
    marginTop: 8,
  },
  fieldLabel: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    color: colors.textSecondary,
    marginBottom: 8,
    marginTop: 16,
  },
  input: {
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
  },
  textarea: {
    minHeight: 120,
    paddingTop: 14,
  },
  charCounter: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
    textAlign: 'right',
    marginTop: 4,
  },
  charCounterWarn: {
    color: '#FF9500',
    fontFamily: 'Inter_600SemiBold',
  },
  pickerBtn: {
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pickerBtnText: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    color: colors.text,
  },
  categoriesList: {
    backgroundColor: colors.card,
    borderRadius: 12,
    marginTop: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  categoryOptionSelected: {
    backgroundColor: colors.accentLight,
  },
  categoryOptionText: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.text,
  },
  submitBtn: {
    backgroundColor: colors.accent,
    borderRadius: 14,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 28,
  },
  submitBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
});
