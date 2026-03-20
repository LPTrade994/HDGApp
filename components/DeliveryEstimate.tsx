import { useMemo } from 'react';
import { StyleSheet, Text, View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { ThemeColors } from '@/constants/colors';
import { useDeliveryEstimate, useCartDeliveryEstimate, CartDeliveryItem } from '@/hooks/useDeliveryEstimate';

interface DeliveryEstimateFullProps {
  mode: 'full';
  stockStatus: string;
  releaseDateIso?: string;
}

interface DeliveryEstimateCompactProps {
  mode: 'compact';
  items: CartDeliveryItem[];
}

type DeliveryEstimateProps = DeliveryEstimateFullProps | DeliveryEstimateCompactProps;

function AddressPrompt({ colors, styles }: { colors: ThemeColors; styles: ReturnType<typeof makeFullStyles> }) {
  const { isLoggedIn } = useAuth();

  const handlePress = () => {
    if (isLoggedIn) {
      router.push('/addresses');
    } else {
      router.push('/(auth)/login');
    }
  };

  return (
    <Pressable style={styles.addressPrompt} onPress={handlePress}>
      <Ionicons name="location-outline" size={13} color={colors.textSecondary} />
      <Text style={styles.addressPromptText}>
        {isLoggedIn
          ? 'Aggiungi indirizzo per una stima precisa'
          : 'Accedi per stime di consegna personalizzate'}
      </Text>
      <Ionicons name="chevron-forward" size={13} color={colors.textSecondary} />
    </Pressable>
  );
}

function DeliveryEstimateFull({ stockStatus, releaseDateIso }: { stockStatus: string; releaseDateIso?: string }) {
  const { colors } = useTheme();
  const estimate = useDeliveryEstimate(stockStatus, releaseDateIso);
  const styles = useMemo(() => makeFullStyles(colors), [colors]);

  if (estimate.status === 'outofstock') {
    return (
      <View style={[styles.container, styles.containerDisabled, { borderLeftColor: estimate.color }]}>
        <View style={styles.mainRow}>
          <Ionicons name="close-circle" size={20} color={estimate.color} />
          <View style={styles.textBlock}>
            <Text style={[styles.mainText, { color: estimate.color }]}>
              Non disponibile
            </Text>
          </View>
        </View>
      </View>
    );
  }

  if (estimate.status === 'preorder') {
    return (
      <View style={[styles.container, { borderLeftColor: estimate.color }]}>
        <View style={styles.mainRow}>
          <Ionicons name="time-outline" size={20} color={estimate.color} />
          <View style={styles.textBlock}>
            <Text style={[styles.mainText, { color: estimate.color }]}>
              Pre-ordine {'\u00B7'} Uscita prevista: {estimate.releaseDate}
            </Text>
            {estimate.estimatedDeliveryWindow ? (
              <Text style={styles.deliveryText}>
                Consegna prevista {estimate.estimatedDeliveryWindow}
                {estimate.zoneName ? ` (${estimate.zoneName})` : ''}
              </Text>
            ) : (
              <Text style={styles.deliveryText}>
                Consegna prevista entro il {estimate.estimatedDeliveryDate}
              </Text>
            )}
          </View>
        </View>
        <View style={styles.badgeRow}>
          <View style={[styles.badge, { backgroundColor: 'rgba(255,149,0,0.1)' }]}>
            <Ionicons name="lock-closed-outline" size={12} color={estimate.color} />
            <Text style={[styles.badgeText, { color: estimate.color }]}>Prenota ora e garantisci la tua copia</Text>
          </View>
          {estimate.isEU && estimate.zoneName ? (
            <View style={[styles.badge, { backgroundColor: 'rgba(74,158,255,0.1)' }]}>
              <Ionicons name="earth-outline" size={12} color="#4A9EFF" />
              <Text style={[styles.badgeText, { color: '#4A9EFF' }]}>
                {estimate.zoneName} {'\u00B7'} {estimate.deliveryWindow}
              </Text>
            </View>
          ) : null}
        </View>
        {estimate.missingAddress && <AddressPrompt colors={colors} styles={styles} />}
        <Text style={styles.freeShippingHint}>
          Consegna gratuita per ordini oltre 39,99 €
        </Text>
      </View>
    );
  }

  if (estimate.status === 'inarrivo') {
    return (
      <View style={[styles.container, { borderLeftColor: estimate.color }]}>
        <View style={styles.mainRow}>
          <Ionicons name="cube-outline" size={20} color={estimate.color} />
          <View style={styles.textBlock}>
            <Text style={[styles.mainText, { color: estimate.color }]}>
              {estimate.estimatedDeliveryDate
                ? `In arrivo \u00B7 Consegna prevista entro il ${estimate.estimatedDeliveryDate}`
                : 'In arrivo \u00B7 Consegna prevista in 7-10 gg lavorativi'}
              {estimate.zoneName ? ` (${estimate.zoneName})` : ''}
            </Text>
          </View>
        </View>
        <View style={styles.badgeRow}>
          <View style={[styles.badge, { backgroundColor: 'rgba(74,158,255,0.1)' }]}>
            <Ionicons name="cart-outline" size={12} color={estimate.color} />
            <Text style={[styles.badgeText, { color: estimate.color }]}>Ordina ora per assicurarti la disponibilità</Text>
          </View>
          {estimate.isEU && estimate.zoneName ? (
            <View style={[styles.badge, { backgroundColor: 'rgba(74,158,255,0.08)' }]}>
              <Ionicons name="earth-outline" size={12} color="#4A9EFF" />
              <Text style={[styles.badgeText, { color: '#4A9EFF' }]}>
                {estimate.zoneName} {'\u00B7'} {estimate.deliveryWindow}
              </Text>
            </View>
          ) : null}
        </View>
        {estimate.missingAddress && <AddressPrompt colors={colors} styles={styles} />}
        <Text style={styles.freeShippingHint}>
          Consegna gratuita per ordini oltre 39,99 €
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { borderLeftColor: estimate.color }]}>
      <View style={styles.mainRow}>
        <Ionicons name={estimate.canShipToday ? 'flash' : 'checkmark-circle'} size={20} color={estimate.color} />
        <View style={styles.textBlock}>
          {estimate.estimatedDeliveryWindow ? (
            <>
              <Text style={[styles.mainText, { color: estimate.color }]}>
                Consegna prevista: {estimate.estimatedDeliveryWindow}
                {estimate.zoneName && !estimate.isEU ? ` (${estimate.zoneName})` : ''}
              </Text>
              <Text style={styles.deliveryText}>
                {estimate.urgencyMessage}
              </Text>
            </>
          ) : (
            <>
              <Text style={[styles.mainText, { color: estimate.canShipToday ? estimate.color : colors.text }]}>
                {estimate.urgencyMessage}
              </Text>
              {estimate.deliveryWindow ? (
                <Text style={styles.deliveryText}>
                  Consegna prevista: {estimate.deliveryWindow}
                  {estimate.zoneName && !estimate.isEU ? ` (${estimate.zoneName})` : ''}
                </Text>
              ) : null}
            </>
          )}
        </View>
      </View>
      <View style={styles.badgeRow}>
        {estimate.isEU && estimate.zoneName ? (
          <View style={[styles.badge, { backgroundColor: 'rgba(74,158,255,0.1)' }]}>
            <Ionicons name="earth-outline" size={12} color="#4A9EFF" />
            <Text style={[styles.badgeText, { color: '#4A9EFF' }]}>
              {estimate.zoneName} {'\u00B7'} {estimate.deliveryWindow}
            </Text>
          </View>
        ) : (
          <View style={[styles.badge, { backgroundColor: 'rgba(52,199,89,0.1)' }]}>
            <Ionicons name="rocket-outline" size={12} color={estimate.color} />
            <Text style={[styles.badgeText, { color: estimate.color }]}>Logistica propria {'\u00B7'} Consegna rapida</Text>
          </View>
        )}
      </View>
      {estimate.missingAddress && <AddressPrompt colors={colors} styles={styles} />}
      <Text style={styles.freeShippingHint}>
        Consegna gratuita per ordini oltre 39,99 €
      </Text>
    </View>
  );
}

type CompactIconName = 'flash' | 'checkmark-circle' | 'time-outline' | 'alert-circle' | 'cube-outline' | 'information-circle-outline';

function DeliveryEstimateCompact({ items }: { items: CartDeliveryItem[] }) {
  const { colors } = useTheme();
  const estimate = useCartDeliveryEstimate(items);
  const styles = useMemo(() => makeCompactStyles(colors), [colors]);

  if (!estimate.message) return null;

  return (
    <View style={styles.container}>
      <Ionicons name={estimate.icon as CompactIconName} size={16} color={estimate.color} />
      <Text style={[styles.text, { color: estimate.color }]} numberOfLines={1}>
        {estimate.message}
      </Text>
    </View>
  );
}

export default function DeliveryEstimate(props: DeliveryEstimateProps) {
  if (props.mode === 'compact') {
    return <DeliveryEstimateCompact items={props.items} />;
  }
  return <DeliveryEstimateFull stockStatus={props.stockStatus} releaseDateIso={props.releaseDateIso} />;
}

const makeFullStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    borderLeftWidth: 3,
    borderRadius: 12,
    backgroundColor: colors.inputBg,
    padding: 14,
    gap: 10,
  },
  containerDisabled: {
    opacity: 0.6,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  textBlock: {
    flex: 1,
    gap: 3,
  },
  mainText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    lineHeight: 20,
  },
  deliveryText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    lineHeight: 18,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
  },
  addressPrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 2,
  },
  addressPromptText: {
    flex: 1,
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  freeShippingHint: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
  },
});

const makeCompactStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.inputBg,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  text: {
    flex: 1,
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
});
