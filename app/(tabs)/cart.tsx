import { StyleSheet, Text, View, FlatList, Pressable, Platform, Animated, PanResponder, ActivityIndicator, Alert } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useRef, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import * as WebBrowser from 'expo-web-browser';
import { ThemeColors } from '@/constants/colors';
import { useCart, CartItem } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { decodeHtml } from '@/lib/utils';
import { apiRequest, getQueryFn } from '@/lib/query-client';
import ProductCard from '@/components/ProductCard';
import { useTheme } from '@/contexts/ThemeContext';
import DeliveryEstimate from '@/components/DeliveryEstimate';
import { useDeliveryEstimate, DeliveryIconName } from '@/hooks/useDeliveryEstimate';

const EXPRESS_GATEWAYS = ['revolut_payment_request', 'ppcp-gateway'];

function useScaleAnimation() {
  const scale = useRef(new Animated.Value(1)).current;
  const onPressIn = () => {
    Animated.timing(scale, { toValue: 0.95, duration: 100, useNativeDriver: true }).start();
  };
  const onPressOut = () => {
    Animated.timing(scale, { toValue: 1, duration: 150, useNativeDriver: true }).start();
  };
  return { scale, onPressIn, onPressOut };
}

const SWIPE_THRESHOLD = -80;
const DELETE_THRESHOLD = -160;

function CartItemRow({ item }: { item: CartItem }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { updateQuantity, removeItem } = useCart();
  const delivery = useDeliveryEstimate(item.stock_status, item.release_date_iso);
  const price = parseFloat(item.price || '0');
  const minusScale = useScaleAnimation();
  const plusScale = useScaleAnimation();
  const removeScale = useScaleAnimation();
  const translateX = useRef(new Animated.Value(0)).current;
  const isSwipedOpen = useRef(false);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dx) > 10 && Math.abs(gestureState.dy) < 10;
      },
      onPanResponderMove: (_, gestureState) => {
        if (gestureState.dx > 0 && !isSwipedOpen.current) return;
        const newX = isSwipedOpen.current
          ? Math.min(0, SWIPE_THRESHOLD + gestureState.dx)
          : Math.min(0, gestureState.dx);
        translateX.setValue(newX);
      },
      onPanResponderRelease: (_, gestureState) => {
        const currentX = isSwipedOpen.current
          ? SWIPE_THRESHOLD + gestureState.dx
          : gestureState.dx;

        if (currentX < DELETE_THRESHOLD) {
          if (Platform.OS !== 'web') {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          }
          Animated.timing(translateX, {
            toValue: -400,
            duration: 200,
            useNativeDriver: true,
          }).start(() => removeItem(item.id));
          return;
        }

        if (currentX < SWIPE_THRESHOLD / 2) {
          Animated.spring(translateX, {
            toValue: SWIPE_THRESHOLD,
            useNativeDriver: true,
            bounciness: 4,
          }).start();
          isSwipedOpen.current = true;
        } else {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 4,
          }).start();
          isSwipedOpen.current = false;
        }
      },
    })
  ).current;

  const handleDeletePress = () => {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }
    Animated.timing(translateX, {
      toValue: -400,
      duration: 200,
      useNativeDriver: true,
    }).start(() => removeItem(item.id));
  };

  const handleQuantityChange = (newQty: number) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    updateQuantity(item.id, newQty);
  };

  const deleteOpacity = translateX.interpolate({
    inputRange: [-120, -40, 0],
    outputRange: [1, 0.8, 0],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.swipeContainer}>
      <Animated.View style={[styles.deleteAction, { opacity: deleteOpacity }]}>
        <Pressable onPress={handleDeletePress} style={styles.deleteActionBtn}>
          <Ionicons name="trash" size={22} color="#fff" />
          <Text style={styles.deleteActionText}>Elimina</Text>
        </Pressable>
      </Animated.View>
      <Animated.View
        style={[styles.itemRowAnimated, { transform: [{ translateX }] }]}
        {...panResponder.panHandlers}
      >
        <View style={styles.itemImageWrap}>
          {item.image ? (
            <Image source={{ uri: item.image }} style={styles.itemImage} contentFit="contain" transition={300} placeholder={{ blurhash: 'LKO2?U%2Tw=w]~RBVZRi};RPxuwH' }} />
          ) : (
            <View style={styles.itemImagePlaceholder}>
              <Ionicons name="image-outline" size={24} color={colors.textTertiary} />
            </View>
          )}
        </View>
        <View style={styles.itemInfo}>
          <Text style={styles.itemName} numberOfLines={2}>{decodeHtml(item.name)}</Text>
          {delivery.status !== 'outofstock' && (
            <View style={styles.deliveryBadge}>
              <Ionicons name={delivery.icon as DeliveryIconName} size={12} color={delivery.color} />
              <Text style={[styles.deliveryBadgeText, { color: delivery.color }]} numberOfLines={1}>
                {delivery.status === 'instock'
                  ? (delivery.estimatedDeliveryDate
                      ? `Ricevi ${delivery.estimatedDeliveryDate}`
                      : (delivery.canShipToday ? 'Consegna in giornata' : 'Consegna in 1-3 gg lavorativi'))
                  : delivery.status === 'preorder'
                    ? `Pre-ordine \u00B7 Consegna entro il ${delivery.estimatedDeliveryDate}`
                    : delivery.estimatedDeliveryDate
                      ? `In arrivo \u00B7 Entro il ${delivery.estimatedDeliveryDate}`
                      : `In arrivo \u00B7 7-10 gg lavorativi`}
              </Text>
            </View>
          )}
          <Text style={styles.itemPrice}>{price.toFixed(2)} &euro;</Text>
          <View style={styles.quantityRow}>
            <Animated.View style={{ transform: [{ scale: minusScale.scale }] }}>
              <Pressable
                style={styles.qtyBtn}
                onPressIn={minusScale.onPressIn}
                onPressOut={minusScale.onPressOut}
                onPress={() => handleQuantityChange(item.quantity - 1)}
              >
                <Ionicons name="remove" size={16} color={colors.text} />
              </Pressable>
            </Animated.View>
            <Text style={styles.qtyText}>{item.quantity}</Text>
            <Animated.View style={{ transform: [{ scale: plusScale.scale }] }}>
              <Pressable
                style={styles.qtyBtn}
                onPressIn={plusScale.onPressIn}
                onPressOut={plusScale.onPressOut}
                onPress={() => handleQuantityChange(item.quantity + 1)}
              >
                <Ionicons name="add" size={16} color={colors.text} />
              </Pressable>
            </Animated.View>
          </View>
        </View>
        <Animated.View style={{ transform: [{ scale: removeScale.scale }] }}>
          <Pressable
            onPressIn={removeScale.onPressIn}
            onPressOut={removeScale.onPressOut}
            onPress={() => removeItem(item.id)}
            style={styles.removeBtn}
            hitSlop={8}
          >
            <Ionicons name="trash-outline" size={18} color={colors.textTertiary} />
          </Pressable>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

function CrossSellSection({ cartItemIds }: { cartItemIds: number[] }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { items: cartItems } = useCart();
  const cartIdSet = useMemo(() => new Set(cartItems.map(i => i.id)), [cartItems]);

  const batchIds = cartItemIds.join(',');
  const cartProductsQuery = useQuery<any[]>({
    queryKey: [`/api/products/batch?ids=${batchIds}`],
    enabled: batchIds.length > 0,
  });

  const crossSellIds = useMemo(() => {
    if (!cartProductsQuery.data) return [];
    const ids = new Set<number>();
    cartProductsQuery.data.forEach((p: any) => {
      (p.cross_sell_ids || []).forEach((id: number) => {
        if (!cartIdSet.has(id)) ids.add(id);
      });
    });
    return Array.from(ids);
  }, [cartProductsQuery.data, cartIdSet]);

  const crossSellBatchIds = crossSellIds.join(',');
  const crossSellQuery = useQuery<any[]>({
    queryKey: [`/api/products/batch?ids=${crossSellBatchIds}`],
    enabled: crossSellIds.length > 0,
  });

  const crossSellProducts = crossSellQuery.data || [];

  if (crossSellProducts.length === 0) return null;

  return (
    <View style={styles.crossSellSection}>
      <Text style={styles.crossSellTitle}>Potrebbe interessarti</Text>
      <FlatList
        data={crossSellProducts}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => <ProductCard product={item} size="small" />}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.crossSellList}
        ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
      />
    </View>
  );
}

export default function CartScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { items, total, itemCount, clearCart } = useCart();
  const { isLoggedIn, customer } = useAuth();
  const clearScale = useScaleAnimation();
  const checkoutScale = useScaleAnimation();
  const guestCheckoutScale = useScaleAnimation();
  const loginCheckoutScale = useScaleAnimation();
  const [expressLoading, setExpressLoading] = useState<string | null>(null);
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPadding = Platform.OS === 'web' ? 34 : 0;
  const shippingQuery = useQuery<any[]>({
    queryKey: [`/api/shipping-methods?country=IT&postcode=&subtotal=${total}`],
    enabled: items.length > 0,
  });

  const cartItemIds = useMemo(() => items.map(i => i.id), [items]);

  const gatewaysQuery = useQuery<any[]>({
    queryKey: ['/api/payment-gateways'],
    queryFn: getQueryFn({ on401: 'returnNull' }),
    enabled: isLoggedIn && items.length > 0,
  });

  const expressGateways = (gatewaysQuery.data || []).filter((g: any) => EXPRESS_GATEWAYS.includes(g.id));

  const handleExpressCheckout = async (gateway: any) => {
    if (expressLoading) return;
    setExpressLoading(gateway.id);
    try {
      if (Platform.OS !== 'web') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }
      const res = await apiRequest('POST', '/api/express-checkout', {
        customer_id: customer?.id || 0,
        payment_method: gateway.id,
        payment_method_title: gateway.title,
        items: items.map(i => ({ id: i.id, quantity: i.quantity })),
        total,
      });
      const order = await res.json();
      if (order.error) {
        Alert.alert('Errore', order.error);
        return;
      }
      clearCart();
      if (order.payment_url && Platform.OS !== 'web') {
        await WebBrowser.openBrowserAsync(order.payment_url, {
          dismissButtonStyle: 'close',
          presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
        });
        router.push('/orders');
      } else if (order.payment_url) {
        window.open(order.payment_url, '_blank');
      }
    } catch {
      Alert.alert('Errore', 'Impossibile completare il checkout rapido. Riprova.');
    } finally {
      setExpressLoading(null);
    }
  };

  const loyaltyPublicQuery = useQuery<any>({
    queryKey: ['/api/loyalty/public-settings'],
    queryFn: getQueryFn({ on401: 'returnNull' }),
    enabled: items.length > 0,
  });

  const loyaltyCardQuery = useQuery<any>({
    queryKey: [`/api/loyalty/card?customer_id=${customer?.id}`],
    queryFn: getQueryFn({ on401: 'returnNull' }),
    enabled: isLoggedIn && !!customer?.id && items.length > 0,
  });

  const loyaltyProgramActive: boolean = loyaltyPublicQuery.data?.program_active ?? false;
  const loyaltyPointsPerEuro: number = loyaltyPublicQuery.data?.points_per_euro ?? 0;
  const loyaltyEuroPerPoint: number = loyaltyPublicQuery.data?.euro_per_point ?? 0;
  const isLoyaltySubscribed: boolean = !!loyaltyCardQuery.data?.subscribed;
  const loyaltyLevel: string = loyaltyCardQuery.data?.level || 'Bronzo';

  const TIER_MULTIPLIERS: Record<string, number> = { Bronzo: 1, Argento: 1.2, Oro: 1.5, Platino: 2 };
  const tierMultiplier = isLoyaltySubscribed ? (TIER_MULTIPLIERS[loyaltyLevel] || 1) : 1;
  const estimatedPoints = loyaltyProgramActive && loyaltyPointsPerEuro > 0
    ? Math.floor(total * loyaltyPointsPerEuro * (isLoyaltySubscribed ? tierMultiplier : 1))
    : 0;

  const shippingLoading = shippingQuery.isLoading && items.length > 0;
  const shippingMethods = shippingQuery.data || [];
  const freeMethod = shippingMethods.find((m: any) => m.method_id === 'free_shipping');
  const flatMethod = shippingMethods.find((m: any) => m.method_id === 'flat_rate');
  const freeThreshold = freeMethod?.min_amount || 0;
  const shipping = freeMethod?.eligible ? 0 : (flatMethod?.cost ?? 0);
  const missingForFree = freeThreshold > 0 ? Math.max(0, freeThreshold - total) : 0;
  const grandTotal = total + shipping;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 12 }]}>
        <Text style={styles.headerTitle}>Carrello</Text>
        {items.length > 0 && (
          <Animated.View style={{ transform: [{ scale: clearScale.scale }] }}>
            <Pressable onPress={clearCart} onPressIn={clearScale.onPressIn} onPressOut={clearScale.onPressOut}>
              <Text style={styles.clearBtn}>Svuota</Text>
            </Pressable>
          </Animated.View>
        )}
      </View>

      {items.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="cart-outline" size={64} color={colors.textTertiary} />
          <Text style={styles.emptyTitle}>Il carrello &egrave; vuoto</Text>
          <Text style={styles.emptySubtitle}>Aggiungi prodotti per iniziare</Text>
          <Pressable style={styles.shopBtn} onPress={() => router.push('/(tabs)/search')}>
            <Text style={styles.shopBtnText}>Inizia lo shopping</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <FlatList
            data={items}
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => <CartItemRow item={item} />}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            scrollEnabled={!!items.length}
            ListFooterComponent={<CrossSellSection cartItemIds={cartItemIds} />}
          />
          <View style={[styles.footer, { paddingBottom: bottomPadding + 90 }]}>
            <DeliveryEstimate mode="compact" items={items} />
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Subtotale ({itemCount} articoli)</Text>
              <Text style={styles.summaryValue}>{total.toFixed(2)} &euro;</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Spedizione</Text>
              <Text style={[styles.summaryValue, shipping === 0 && !shippingLoading && styles.freeShipping]}>
                {shippingLoading ? '...' : shipping === 0 ? 'Gratuita' : `${shipping.toFixed(2)} \u20AC`}
              </Text>
            </View>
            {shipping > 0 && missingForFree > 0 && (
              <Text style={styles.shippingHint}>
                Mancano {missingForFree.toFixed(2)} &euro; per la spedizione gratuita
              </Text>
            )}
            <View style={styles.divider} />
            <View style={styles.summaryRow}>
              <Text style={styles.totalLabel}>Totale</Text>
              <Text style={styles.totalValue}>{grandTotal.toFixed(2)} &euro;</Text>
            </View>
            {loyaltyProgramActive && estimatedPoints > 0 && (
              <Pressable
                style={[
                  styles.loyaltyBanner,
                  isLoyaltySubscribed
                    ? { borderColor: 'rgba(255, 215, 0, 0.35)', backgroundColor: 'rgba(255, 215, 0, 0.07)' }
                    : { borderColor: 'rgba(238, 49, 36, 0.25)', backgroundColor: 'rgba(238, 49, 36, 0.05)' },
                ]}
                onPress={() => router.push('/loyalty-card' as any)}
              >
                <Ionicons
                  name={isLoyaltySubscribed ? 'star' : 'star-outline'}
                  size={16}
                  color={isLoyaltySubscribed ? '#FFD700' : colors.accent}
                />
                <View style={{ flex: 1 }}>
                  {isLoyaltySubscribed ? (
                    <>
                      <Text style={[styles.loyaltyBannerTitle, { color: '#C8A800' }]}>
                        +{estimatedPoints.toLocaleString('it-IT')} pt con questo ordine
                      </Text>
                      <Text style={styles.loyaltyBannerSub}>
                        ≈ €{(estimatedPoints * loyaltyEuroPerPoint).toFixed(2)} di valore · livello {loyaltyLevel}
                      </Text>
                    </>
                  ) : (
                    <>
                      <Text style={[styles.loyaltyBannerTitle, { color: colors.accent }]}>
                        {isLoggedIn ? 'Attiva HDGaming Plus' : 'Accedi e guadagna punti'}
                      </Text>
                      <Text style={styles.loyaltyBannerSub}>
                        Guadagna +{estimatedPoints.toLocaleString('it-IT')} pt su questo ordine
                      </Text>
                    </>
                  )}
                </View>
                <Ionicons name="chevron-forward" size={14} color={colors.textTertiary} />
              </Pressable>
            )}
            {isLoggedIn && expressGateways.length > 0 && (
              <View style={styles.expressSection}>
                <View style={styles.expressDivider}>
                  <View style={styles.expressDividerLine} />
                  <Text style={styles.expressDividerText}>Acquisto rapido</Text>
                  <View style={styles.expressDividerLine} />
                </View>
                <Text style={styles.expressSubtitle}>Senza compilare moduli</Text>
                {expressGateways.map((gateway: any) => {
                  const isLoading = expressLoading === gateway.id;
                  const icon = gateway.id === 'revolut_payment_request' ? 'wallet-outline' : 'logo-paypal';
                  const label = gateway.id === 'revolut_payment_request' ? 'Apple Pay / Google Pay' : gateway.title;
                  return (
                    <Pressable
                      key={gateway.id}
                      style={[styles.expressBtn, isLoading && styles.expressBtnLoading]}
                      onPress={() => handleExpressCheckout(gateway)}
                      disabled={!!expressLoading}
                    >
                      {isLoading ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <>
                          <Ionicons name={icon as any} size={18} color="#fff" />
                          <Text style={styles.expressBtnText}>{label}</Text>
                          <View style={styles.expressBadge}>
                            <Text style={styles.expressBadgeText}>⚡</Text>
                          </View>
                        </>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            )}
            {isLoggedIn ? (
              <Animated.View style={{ transform: [{ scale: checkoutScale.scale }] }}>
                <Pressable style={styles.checkoutBtn} onPress={() => router.push('/checkout')} onPressIn={checkoutScale.onPressIn} onPressOut={checkoutScale.onPressOut}>
                  <Text style={styles.checkoutBtnText}>Procedi al checkout</Text>
                  <Ionicons name="arrow-forward" size={18} color="#fff" />
                </Pressable>
              </Animated.View>
            ) : (
              <View style={styles.checkoutOptions}>
                <Animated.View style={{ transform: [{ scale: guestCheckoutScale.scale }] }}>
                  <Pressable style={styles.checkoutBtn} onPress={() => router.push({ pathname: '/checkout', params: { guest: 'true' } })} onPressIn={guestCheckoutScale.onPressIn} onPressOut={guestCheckoutScale.onPressOut}>
                    <Ionicons name="person-outline" size={18} color="#fff" />
                    <Text style={styles.checkoutBtnText}>Continua come ospite</Text>
                  </Pressable>
                </Animated.View>
                <Animated.View style={{ transform: [{ scale: loginCheckoutScale.scale }] }}>
                  <Pressable style={styles.loginCheckoutBtn} onPress={() => router.push('/(auth)/login')} onPressIn={loginCheckoutScale.onPressIn} onPressOut={loginCheckoutScale.onPressOut}>
                    <Ionicons name="log-in-outline" size={18} color={colors.accent} />
                    <Text style={styles.loginCheckoutBtnText}>Accedi per il checkout</Text>
                  </Pressable>
                </Animated.View>
              </View>
            )}
          </View>
        </>
      )}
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
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  headerTitle: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  clearBtn: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.accent,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingBottom: 100,
  },
  emptyTitle: {
    fontSize: 20,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
    marginTop: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  shopBtn: {
    backgroundColor: colors.accent,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
    marginTop: 8,
  },
  shopBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  swipeContainer: {
    overflow: 'hidden',
    position: 'relative',
  },
  deleteAction: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 90,
    backgroundColor: colors.error,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteActionBtn: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    gap: 4,
  },
  deleteActionText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  itemRowAnimated: {
    flexDirection: 'row',
    paddingVertical: 14,
    gap: 14,
    backgroundColor: colors.background,
  },
  itemRow: {
    flexDirection: 'row',
    paddingVertical: 14,
    gap: 14,
  },
  itemImageWrap: {
    width: 80,
    height: 80,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.card,
  },
  itemImage: {
    width: '100%',
    height: '100%',
  },
  itemImagePlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemInfo: {
    flex: 1,
    gap: 4,
  },
  itemName: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.text,
    lineHeight: 18,
  },
  deliveryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  deliveryBadgeText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    lineHeight: 14,
  },
  itemPrice: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: colors.accent,
  },
  quantityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.cardElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
    minWidth: 20,
    textAlign: 'center',
  },
  removeBtn: {
    alignSelf: 'flex-start',
    padding: 4,
  },
  separator: {
    height: 1,
    backgroundColor: colors.border,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  summaryValue: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.text,
  },
  freeShipping: {
    color: colors.success,
  },
  shippingHint: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.accent,
  },
  loyaltyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    marginTop: 4,
  },
  loyaltyBannerTitle: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    marginBottom: 1,
  },
  loyaltyBannerSub: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 4,
  },
  totalLabel: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  totalValue: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  checkoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.accent,
    paddingVertical: 16,
    borderRadius: 14,
    marginTop: 8,
  },
  checkoutBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  checkoutOptions: {
    gap: 8,
    marginTop: 8,
  },
  loginCheckoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'transparent',
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  loginCheckoutBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: colors.accent,
  },
  expressSection: {
    gap: 8,
    marginTop: 4,
  },
  expressDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  expressDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  expressDividerText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    color: colors.textTertiary,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  expressSubtitle: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 4,
  },
  expressBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 10,
    position: 'relative',
  },
  expressBtnLoading: {
    opacity: 0.7,
  },
  expressBtnText: {
    color: '#fff',
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
  },
  expressBadge: {
    position: 'absolute',
    top: -6,
    right: 12,
    backgroundColor: colors.warning,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.background,
  },
  expressBadgeText: {
    fontSize: 10,
  },
  crossSellSection: {
    marginTop: 24,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  crossSellTitle: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
    marginBottom: 16,
  },
  crossSellList: {
    paddingBottom: 8,
  },
});
