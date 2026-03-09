import { StyleSheet, Text, View, ScrollView, Pressable, TextInput, ActivityIndicator, Platform, Alert, Share } from 'react-native';
import { useState, useMemo } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getQueryFn, apiRequest } from '@/lib/query-client';
import { ThemeColors } from '@/constants/colors';

export default function RedeemPointsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { customer, isLoggedIn } = useAuth();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;

  const [pointsInput, setPointsInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<{ code: string; discount_euro: number; points_used: number; expires_at: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const balanceQuery = useQuery<any>({
    queryKey: [`/api/loyalty/balance?customer_id=${customer?.id}`],
    queryFn: getQueryFn({ on401: 'returnNull' }),
    enabled: isLoggedIn && !!customer?.id,
  });

  const balance = balanceQuery.data;
  const currentPoints = balance?.points || 0;
  const settings = balance?.settings || {};
  const minRedeem = settings.min_points_redeem || 500;
  const euroPerPoint = settings.euro_per_point || 0.01;
  const maxCashback = settings.max_cashback_per_order || 50;

  const pointsNum = parseInt(pointsInput) || 0;
  const estimatedDiscount = Math.min(pointsNum * euroPerPoint, maxCashback);
  const actualPointsNeeded = estimatedDiscount < pointsNum * euroPerPoint
    ? Math.ceil(estimatedDiscount / euroPerPoint)
    : pointsNum;

  const isValid = pointsNum >= minRedeem && pointsNum <= currentPoints;

  const handleRedeem = async () => {
    if (!customer?.id) return;
    if (pointsNum < minRedeem) {
      Alert.alert('Punti insufficienti', `Il minimo per il riscatto è ${minRedeem} punti.`);
      return;
    }
    if (pointsNum > currentPoints) {
      Alert.alert('Punti insufficienti', `Hai solo ${currentPoints} punti disponibili.`);
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest('POST', '/api/loyalty/redeem', {
        customer_id: customer.id,
        points_to_redeem: pointsNum,
      });
      const data = await res.json();
      if (data.error) {
        Alert.alert('Errore', data.error);
        return;
      }
      setGeneratedCode({
        code: data.code,
        discount_euro: data.discount_euro,
        points_used: data.points_used,
        expires_at: data.expires_at,
      });
      balanceQuery.refetch();
    } catch (error: any) {
      Alert.alert('Errore', error.message || 'Si è verificato un errore. Riprova.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!generatedCode) return;
    try {
      await Share.share({ message: generatedCode.code, title: 'Codice sconto HDGaming' });
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  if (!isLoggedIn) {
    return (
      <View style={[styles.container, { paddingTop: topPadding }]}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>Riscatta Punti</Text>
        </View>
        <View style={styles.centerContent}>
          <Text style={styles.emptyTitle}>Accedi per riscattare i punti</Text>
        </View>
      </View>
    );
  }

  if (generatedCode) {
    const expiresDate = new Date(generatedCode.expires_at).toLocaleString('it-IT', {
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
    });
    return (
      <View style={[styles.container, { paddingTop: topPadding }]}>
        <View style={styles.header}>
          <Pressable onPress={() => { setGeneratedCode(null); setPointsInput(''); router.back(); }} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>Codice Generato</Text>
        </View>
        <ScrollView style={styles.scroll} contentContainerStyle={{ padding: 20, gap: 16 }}>
          <View style={styles.successCard}>
            <View style={styles.successIcon}>
              <Ionicons name="checkmark-circle" size={48} color={colors.success} />
            </View>
            <Text style={styles.successTitle}>Codice sconto creato!</Text>
            <Text style={styles.successSubtitle}>
              Usa questo codice al checkout per ottenere {generatedCode.points_used} punti riscattati.
            </Text>
          </View>

          <View style={styles.codeCard}>
            <Text style={styles.codeLabel}>IL TUO CODICE SCONTO</Text>
            <Text style={styles.codeText}>{generatedCode.code}</Text>
            <View style={styles.codeDetails}>
              <View style={styles.codeDetailRow}>
                <Ionicons name="pricetag-outline" size={16} color={colors.textSecondary} />
                <Text style={styles.codeDetailText}>Sconto: <Text style={styles.codeDetailValue}>€{generatedCode.discount_euro.toFixed(2)}</Text></Text>
              </View>
              <View style={styles.codeDetailRow}>
                <Ionicons name="star-outline" size={16} color={colors.textSecondary} />
                <Text style={styles.codeDetailText}>Punti usati: <Text style={styles.codeDetailValue}>{generatedCode.points_used}</Text></Text>
              </View>
              <View style={styles.codeDetailRow}>
                <Ionicons name="time-outline" size={16} color={colors.warning} />
                <Text style={styles.codeDetailText}>Scade il: <Text style={[styles.codeDetailValue, { color: colors.warning }]}>{expiresDate}</Text></Text>
              </View>
            </View>
            <Pressable style={[styles.copyBtn, copied && styles.copyBtnSuccess]} onPress={handleCopy}>
              <Ionicons name={copied ? 'checkmark-outline' : 'share-outline'} size={18} color="#fff" />
              <Text style={styles.copyBtnText}>{copied ? 'Condiviso!' : 'Condividi / Copia'}</Text>
            </Pressable>
          </View>

          <View style={styles.instructionsCard}>
            <Text style={styles.instructionsTitle}>Come usare il codice</Text>
            <View style={styles.instructionStep}>
              <Text style={styles.stepNum}>1</Text>
              <Text style={styles.stepText}>Aggiungi i prodotti al carrello e vai al checkout</Text>
            </View>
            <View style={styles.instructionStep}>
              <Text style={styles.stepNum}>2</Text>
              <Text style={styles.stepText}>Nella sezione "Usa punti fedeltà" inserisci questo codice</Text>
            </View>
            <View style={styles.instructionStep}>
              <Text style={styles.stepNum}>3</Text>
              <Text style={styles.stepText}>Lo sconto verrà applicato automaticamente al totale</Text>
            </View>
          </View>

          <Pressable style={styles.backToCardBtn} onPress={() => { setGeneratedCode(null); setPointsInput(''); router.back(); }}>
            <Text style={styles.backToCardBtnText}>Torna alla carta fedeltà</Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: topPadding }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Riscatta Punti</Text>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={{ padding: 20, gap: 16 }}>
        {balanceQuery.isLoading ? (
          <ActivityIndicator size="large" color={colors.accent} style={{ marginTop: 40 }} />
        ) : (
          <>
            <View style={styles.balanceCard}>
              <Text style={styles.balanceLabel}>Saldo disponibile</Text>
              <Text style={styles.balanceValue}>{currentPoints.toLocaleString('it-IT')}</Text>
              <Text style={styles.balanceSuffix}>punti</Text>
              {(balance?.cashback_available || 0) > 0 && (
                <Text style={styles.cashbackNote}>+ €{balance.cashback_available.toFixed(2)} cashback disponibile</Text>
              )}
            </View>

            <View style={styles.inputCard}>
              <Text style={styles.inputLabel}>Quanti punti vuoi riscattare?</Text>
              <TextInput
                style={styles.input}
                value={pointsInput}
                onChangeText={setPointsInput}
                keyboardType="numeric"
                placeholder={`Min. ${minRedeem} punti`}
                placeholderTextColor={colors.textTertiary}
              />
              <View style={styles.quickButtons}>
                {[minRedeem, Math.round(currentPoints * 0.5), currentPoints]
                  .filter(v => v >= minRedeem && v <= currentPoints)
                  .filter((v, i, arr) => arr.indexOf(v) === i)
                  .map(v => (
                    <Pressable key={v} style={styles.quickBtn} onPress={() => setPointsInput(String(v))}>
                      <Text style={styles.quickBtnText}>{v >= 1000 ? `${(v/1000).toFixed(v % 1000 === 0 ? 0 : 1)}k` : v} pt</Text>
                    </Pressable>
                  ))
                }
              </View>
            </View>

            {pointsNum > 0 && (
              <View style={styles.previewCard}>
                <Text style={styles.previewTitle}>Anteprima riscatto</Text>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Punti da usare</Text>
                  <Text style={styles.previewValue}>{actualPointsNeeded} pt</Text>
                </View>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Sconto ottenuto</Text>
                  <Text style={[styles.previewValue, { color: colors.success }]}>€{estimatedDiscount.toFixed(2)}</Text>
                </View>
                {estimatedDiscount < pointsNum * euroPerPoint && (
                  <Text style={styles.previewNote}>
                    Lo sconto massimo per ordine è €{maxCashback.toFixed(2)}. Saranno usati solo {actualPointsNeeded} punti.
                  </Text>
                )}
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Saldo rimanente</Text>
                  <Text style={styles.previewValue}>{Math.max(0, currentPoints - actualPointsNeeded)} pt</Text>
                </View>
              </View>
            )}

            <Pressable
              style={[styles.redeemBtn, (!isValid || loading) && styles.redeemBtnDisabled]}
              onPress={handleRedeem}
              disabled={!isValid || loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Ionicons name="gift-outline" size={20} color="#fff" />
                  <Text style={styles.redeemBtnText}>Genera codice sconto</Text>
                </>
              )}
            </Pressable>

            <View style={styles.infoBox}>
              <Ionicons name="information-circle-outline" size={18} color={colors.textSecondary} />
              <Text style={styles.infoText}>
                Il codice generato è monouso e valido per 24 ore. I punti vengono scalati immediatamente alla generazione del codice.
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 16, gap: 12 },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 20, fontFamily: 'Inter_700Bold', color: colors.text },
  scroll: { flex: 1 },
  centerContent: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  emptyTitle: { fontSize: 18, fontFamily: 'Inter_600SemiBold', color: colors.text, textAlign: 'center' },
  balanceCard: { backgroundColor: colors.card, borderRadius: 20, padding: 24, alignItems: 'center' },
  balanceLabel: { fontSize: 13, fontFamily: 'Inter_500Medium', color: colors.textSecondary, marginBottom: 8 },
  balanceValue: { fontSize: 56, fontFamily: 'Inter_700Bold', color: colors.text, lineHeight: 60 },
  balanceSuffix: { fontSize: 14, fontFamily: 'Inter_400Regular', color: colors.textTertiary, marginTop: 2 },
  cashbackNote: { fontSize: 13, fontFamily: 'Inter_400Regular', color: colors.success, marginTop: 8 },
  inputCard: { backgroundColor: colors.card, borderRadius: 16, padding: 20 },
  inputLabel: { fontSize: 14, fontFamily: 'Inter_600SemiBold', color: colors.text, marginBottom: 12 },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
    marginBottom: 12,
  },
  quickButtons: { flexDirection: 'row', gap: 8 },
  quickBtn: { backgroundColor: colors.accentLight, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  quickBtnText: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: colors.accent },
  previewCard: { backgroundColor: colors.card, borderRadius: 16, padding: 20 },
  previewTitle: { fontSize: 14, fontFamily: 'Inter_600SemiBold', color: colors.text, marginBottom: 12 },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  previewLabel: { fontSize: 13, fontFamily: 'Inter_400Regular', color: colors.textSecondary },
  previewValue: { fontSize: 14, fontFamily: 'Inter_700Bold', color: colors.text },
  previewNote: { fontSize: 12, fontFamily: 'Inter_400Regular', color: colors.warning, marginTop: 4, lineHeight: 17 },
  redeemBtn: { backgroundColor: colors.accent, borderRadius: 16, padding: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  redeemBtnDisabled: { opacity: 0.5 },
  redeemBtnText: { fontSize: 16, fontFamily: 'Inter_700Bold', color: '#fff' },
  infoBox: { backgroundColor: colors.card, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  infoText: { flex: 1, fontSize: 12, fontFamily: 'Inter_400Regular', color: colors.textSecondary, lineHeight: 18 },
  successCard: { backgroundColor: colors.card, borderRadius: 20, padding: 24, alignItems: 'center', gap: 8 },
  successIcon: { marginBottom: 8 },
  successTitle: { fontSize: 20, fontFamily: 'Inter_700Bold', color: colors.text },
  successSubtitle: { fontSize: 14, fontFamily: 'Inter_400Regular', color: colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  codeCard: { backgroundColor: colors.card, borderRadius: 20, padding: 24 },
  codeLabel: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: colors.textTertiary, letterSpacing: 1.5, marginBottom: 8 },
  codeText: { fontSize: 28, fontFamily: 'Inter_700Bold', color: colors.accent, letterSpacing: 2, marginBottom: 20 },
  codeDetails: { gap: 10, marginBottom: 20 },
  codeDetailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  codeDetailText: { fontSize: 14, fontFamily: 'Inter_400Regular', color: colors.textSecondary },
  codeDetailValue: { fontFamily: 'Inter_700Bold', color: colors.text },
  copyBtn: { backgroundColor: colors.accent, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  copyBtnSuccess: { backgroundColor: colors.success },
  copyBtnText: { fontSize: 15, fontFamily: 'Inter_600SemiBold', color: '#fff' },
  instructionsCard: { backgroundColor: colors.card, borderRadius: 16, padding: 20 },
  instructionsTitle: { fontSize: 15, fontFamily: 'Inter_700Bold', color: colors.text, marginBottom: 16 },
  instructionStep: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  stepNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent, color: '#fff', fontSize: 13, fontFamily: 'Inter_700Bold', textAlign: 'center', lineHeight: 24 },
  stepText: { flex: 1, fontSize: 13, fontFamily: 'Inter_400Regular', color: colors.textSecondary, lineHeight: 19 },
  backToCardBtn: { backgroundColor: colors.card, borderRadius: 16, padding: 18, alignItems: 'center' },
  backToCardBtnText: { fontSize: 15, fontFamily: 'Inter_600SemiBold', color: colors.text },
});
