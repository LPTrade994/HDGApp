import { useState, useRef, useEffect, useMemo } from 'react';
import { StyleSheet, Text, View, ScrollView, Pressable, ActivityIndicator, Dimensions, Platform, Modal, Animated, FlatList } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { ThemeColors } from '@/constants/colors';
import { useTheme } from '@/contexts/ThemeContext';
import { useCart } from '@/contexts/CartContext';
import { useWishlist } from '@/contexts/WishlistContext';
import { useAuth } from '@/contexts/AuthContext';
import { getQueryFn } from '@/lib/query-client';
import { decodeHtml } from '@/lib/utils';
import { useRecentlyViewed } from '@/contexts/RecentlyViewedContext';
import ProductCard from '@/components/ProductCard';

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

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function ProductDetailScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors, isDark), [colors, isDark]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPadding = Platform.OS === 'web' ? 34 : insets.bottom;
  const { addItem, isInCart } = useCart();
  const { isInWishlist, toggleItem, addItem: addToWishlist, toggleNotifyBackInStock, items: wishlistItems } = useWishlist();
  const { isLoggedIn } = useAuth();
  const { addViewed } = useRecentlyViewed();
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [showNotifyPrompt, setShowNotifyPrompt] = useState(false);
  const qtyMinusScale = useScaleAnimation();
  const qtyPlusScale = useScaleAnimation();
  const addToCartScale = useScaleAnimation();

  const loyaltyCardQuery = useQuery<any>({
    queryKey: ['/api/loyalty/card'],
    queryFn: getQueryFn({ on401: 'returnNull' }),
    enabled: isLoggedIn,
  });
  const isLoyaltySubscribed = !!loyaltyCardQuery.data?.subscribed;

  const productQuery = useQuery<any>({
    queryKey: [`/api/products/${id}`],
    queryFn: getQueryFn({ on401: 'throw' }),
    enabled: !!id,
  });

  const followerCountQuery = useQuery<any>({
    queryKey: [`/api/wishlist/product/${id}/count`],
    queryFn: getQueryFn({ on401: 'returnNull' }),
    enabled: !!id,
  });

  const product = productQuery.data;

  useEffect(() => {
    if (product) {
      addViewed(product);
    }
  }, [product?.id, addViewed]);

  const relatedIds: number[] = product?.related_ids || [];
  const upsellIds: number[] = product?.upsell_ids || product?.cross_sell_ids || [];

  const relatedQuery = useQuery<any[]>({
    queryKey: [`/api/products/batch?ids=${relatedIds.join(',')}`],
    queryFn: getQueryFn({ on401: 'returnNull' }),
    enabled: relatedIds.length > 0,
  });

  const upsellQuery = useQuery<any[]>({
    queryKey: [`/api/products/batch?ids=${upsellIds.join(',')}`],
    queryFn: getQueryFn({ on401: 'returnNull' }),
    enabled: upsellIds.length > 0,
  });

  const relatedProducts = (relatedQuery.data || []).filter((p: any) => p && p.id !== product?.id);
  const upsellProducts = (upsellQuery.data || []).filter((p: any) => p && p.id !== product?.id);

  const followerCount = followerCountQuery.data?.count ?? 0;
  const wishlisted = product ? isInWishlist(product.id) : false;
  const wishlistItem = product ? wishlistItems.find(i => i.id === product.id) : null;
  const notifyEnabled = wishlistItem?.notifyBackInStock ?? false;

  if (productQuery.isLoading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (!product) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Ionicons name="alert-circle-outline" size={48} color={colors.textTertiary} />
        <Text style={styles.errorText}>Prodotto non trovato</Text>
        <Pressable style={styles.backBtnLarge} onPress={() => router.back()}>
          <Text style={styles.backBtnLargeText}>Torna indietro</Text>
        </Pressable>
      </View>
    );
  }

  const images = product.images || [];
  const onSale = product.on_sale;
  const regularPrice = parseFloat(product.regular_price || '0');
  const salePrice = parseFloat(product.sale_price || product.price || '0');
  const price = parseFloat(product.price || '0');
  const discount = regularPrice > 0 ? Math.round((1 - salePrice / regularPrice) * 100) : 0;
  const stockStatus = product.stock_status;
  const isAvailable = stockStatus === 'instock' || stockStatus === 'onbackorder';
  const description = decodeHtml(product.description || '');
  const shortDescription = decodeHtml(product.short_description || '');
  const categories = (product.categories || []).map((c: any) => c.name).join(', ');

  const metaData = product.meta_data || [];
  const getMeta = (key: string) => metaData.find((m: any) => m.key === key)?.value || '';
  const releaseDate = getMeta('data_di_rilascio');
  const releaseDateIso = getMeta('data_di_rilascio_iso8601');
  const brand = getMeta('brand');

  const isBackorder = stockStatus === 'onbackorder';
  const isPreorder = isBackorder && !!releaseDateIso && new Date(releaseDateIso).getTime() > Date.now();
  const isInArrivo = isBackorder && !isPreorder;

  const getShippingInfo = () => {
    if (stockStatus === 'outofstock') {
      return { icon: 'close-circle' as const, text: 'Prodotto non disponibile', color: colors.error };
    }
    if (isPreorder) {
      const deliveryDate = new Date(releaseDateIso);
      deliveryDate.setDate(deliveryDate.getDate() + 3);
      const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' };
      return {
        icon: 'time-outline' as const,
        text: `Pre-ordine \u2022 Uscita: ${releaseDate}\nConsegna prevista entro il ${deliveryDate.toLocaleDateString('it-IT', options)}`,
        color: colors.warning,
      };
    }
    if (isInArrivo) {
      return { icon: 'cube-outline' as const, text: 'In arrivo \u2022 Consegna prevista in 7-10 giorni lavorativi', color: '#4A9EFF' };
    }
    return { icon: 'checkmark-circle' as const, text: 'Disponibile \u2022 Spedizione in 1-3 giorni lavorativi', color: colors.success };
  };

  const shippingInfo = getShippingInfo();

  const parseShortDescription = (html: string): string[] => {
    const items: string[] = [];
    const liRegex = /<li[^>]*>(.*?)<\/li>/gi;
    let match;
    while ((match = liRegex.exec(html)) !== null) {
      const text = match[1]
        .replace(/<b>/gi, '').replace(/<\/b>/gi, '')
        .replace(/<strong>/gi, '').replace(/<\/strong>/gi, '')
        .replace(/<[^>]*>/g, '')
        .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"').replace(/&#039;/g, "'")
        .trim();
      if (text) items.push(text);
    }
    return items;
  };
  const keypoints = parseShortDescription(product.short_description || '');

  const handleWishlistToggle = () => {
    if (!wishlisted && product) {
      addToWishlist(product);
      if (stockStatus === 'outofstock' && isLoggedIn) {
        setShowNotifyPrompt(true);
      }
    } else if (product) {
      toggleItem(product);
    }
  };

  const handleNotifyYes = () => {
    if (product) {
      toggleNotifyBackInStock(product.id);
    }
    setShowNotifyPrompt(false);
  };

  const handleNotifyNo = () => {
    setShowNotifyPrompt(false);
  };

  const handleAddToCart = () => {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    addItem(product, quantity);
  };

  return (
    <View style={styles.container}>
      <View style={[styles.topBar, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.topBarBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View style={styles.topBarRight}>
          <Pressable style={styles.topBarBtn} onPress={handleWishlistToggle}>
            <Ionicons
              name={wishlisted ? 'heart' : 'heart-outline'}
              size={22}
              color={wishlisted ? colors.accent : colors.text}
            />
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 120 + bottomPadding, paddingTop: topPadding }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.imageGallery}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => {
              const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
              setCurrentImageIndex(idx);
            }}
          >
            {images.length > 0 ? images.map((img: any, i: number) => (
              <View key={i} style={styles.imageSlide}>
                <Image
                  source={{ uri: img.src }}
                  style={styles.productImage}
                  contentFit="contain"
                  transition={200}
                />
              </View>
            )) : (
              <View style={[styles.imageSlide, styles.imagePlaceholder]}>
                <Ionicons name="image-outline" size={64} color={colors.textTertiary} />
              </View>
            )}
          </ScrollView>
          {images.length > 1 && (
            <View style={styles.dotsRow}>
              {images.map((_: any, i: number) => (
                <View
                  key={i}
                  style={[styles.dot, currentImageIndex === i && styles.dotActive]}
                />
              ))}
            </View>
          )}
        </View>

        <View style={styles.details}>
          {categories ? (
            <Text style={styles.categoryText}>{categories}</Text>
          ) : null}
          <Text style={styles.productName}>{decodeHtml(product.name)}</Text>

          {brand ? (
            <Text style={styles.brandText}>{brand}</Text>
          ) : null}

          <View style={styles.priceSection}>
            {onSale ? (
              <View style={styles.priceRow}>
                <Text style={styles.currentPrice}>{salePrice.toFixed(2)} &euro;</Text>
                <Text style={styles.originalPrice}>{regularPrice.toFixed(2)} &euro;</Text>
                <View style={styles.discountBadge}>
                  <Text style={styles.discountText}>-{discount}%</Text>
                </View>
              </View>
            ) : (
              <Text style={styles.currentPrice}>{price.toFixed(2)} &euro;</Text>
            )}
            <View style={styles.stockRow}>
              <Ionicons
                name={stockStatus === 'outofstock' ? 'close-circle' : isPreorder ? 'time-outline' : isInArrivo ? 'cube-outline' : 'checkmark-circle'}
                size={16}
                color={stockStatus === 'outofstock' ? colors.error : isPreorder ? colors.warning : isInArrivo ? '#4A9EFF' : colors.success}
              />
              <Text style={[styles.stockText, { color: stockStatus === 'outofstock' ? colors.error : isPreorder ? colors.warning : isInArrivo ? '#4A9EFF' : colors.success }]}>
                {stockStatus === 'outofstock' ? 'Non disponibile' : isPreorder ? 'Pre-ordine' : isInArrivo ? 'In arrivo' : 'Disponibile'}
              </Text>
            </View>
          </View>

          {price > 0 && (
            <Pressable
              style={styles.loyaltyPointsBanner}
              onPress={() => router.push('/loyalty-card')}
            >
              <Ionicons name="medal-outline" size={18} color={colors.accent} />
              <Text style={styles.loyaltyPointsText}>
                {isLoggedIn && isLoyaltySubscribed
                  ? `Acquista e guadagna +${Math.floor(price * 10 * quantity)} pt`
                  : `Attiva la Carta e guadagna +${Math.floor(price * 10 * quantity)} pt`}
              </Text>
              <Text style={styles.loyaltyPointsValue}>
                vale €{(Math.floor(price * 10 * quantity) * 0.01).toFixed(2)}
              </Text>
              <Ionicons name="chevron-forward" size={14} color={colors.textTertiary} />
            </Pressable>
          )}

          {followerCount > 0 && (
            <View style={styles.followerRow}>
              <Ionicons name="people-outline" size={16} color={colors.textSecondary} />
              <Text style={styles.followerText}>
                {followerCount} {followerCount === 1 ? 'persona segue' : 'persone seguono'} questo prodotto
              </Text>
            </View>
          )}

          {wishlisted && stockStatus === 'outofstock' && isLoggedIn && (
            <Pressable
              style={[styles.notifyToggle, notifyEnabled && styles.notifyToggleActive]}
              onPress={() => toggleNotifyBackInStock(product.id)}
            >
              <Ionicons
                name={notifyEnabled ? 'notifications' : 'notifications-outline'}
                size={18}
                color={notifyEnabled ? '#fff' : colors.accent}
              />
              <Text style={[styles.notifyToggleText, notifyEnabled && styles.notifyToggleTextActive]}>
                {notifyEnabled ? 'Notifica attiva' : 'Avvisami quando disponibile'}
              </Text>
              {notifyEnabled && (
                <Ionicons name="checkmark-circle" size={16} color="#fff" style={{ marginLeft: 'auto' }} />
              )}
            </Pressable>
          )}

          <View style={[styles.shippingInfo, { borderLeftColor: shippingInfo.color, borderLeftWidth: 3 }]}>
            <Ionicons name={shippingInfo.icon} size={20} color={shippingInfo.color} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.shippingText, { color: shippingInfo.color }]}>
                {shippingInfo.text}
              </Text>
              <Text style={styles.shippingSubtext}>
                Spedizione gratuita per ordini oltre 39,99 &euro;
              </Text>
            </View>
          </View>

          {keypoints.length > 0 && (
            <View style={styles.keypointsSection}>
              <Text style={styles.sectionLabel}>Caratteristiche</Text>
              {keypoints.map((kp, i) => (
                <View key={i} style={styles.keypointRow}>
                  <Ionicons name="chevron-forward" size={14} color={colors.accent} />
                  <Text style={styles.keypointText}>{kp}</Text>
                </View>
              ))}
            </View>
          )}

          {description ? (
            <View style={styles.descriptionSection}>
              <Text style={styles.sectionLabel}>Descrizione</Text>
              <Text style={styles.descriptionText}>{description}</Text>
            </View>
          ) : null}

          {relatedProducts.length > 0 && (
            <View style={styles.relatedSection}>
              <Text style={styles.sectionLabel}>Potrebbe piacerti anche</Text>
              <FlatList
                data={relatedProducts}
                horizontal
                showsHorizontalScrollIndicator={false}
                keyExtractor={(item: any) => String(item.id)}
                contentContainerStyle={styles.relatedList}
                renderItem={({ item }: { item: any }) => (
                  <ProductCard product={item} size="small" />
                )}
              />
            </View>
          )}

          {upsellProducts.length > 0 && (
            <View style={styles.relatedSection}>
              <Text style={styles.sectionLabel}>Acquistati spesso insieme</Text>
              <FlatList
                data={upsellProducts}
                horizontal
                showsHorizontalScrollIndicator={false}
                keyExtractor={(item: any) => String(item.id)}
                contentContainerStyle={styles.relatedList}
                renderItem={({ item }: { item: any }) => (
                  <ProductCard product={item} size="small" />
                )}
              />
            </View>
          )}
        </View>
      </ScrollView>

      <View style={[styles.bottomBar, { paddingBottom: bottomPadding + 12 }]}>
        <View style={styles.quantityControls}>
          <Animated.View style={{ transform: [{ scale: qtyMinusScale.scale }] }}>
            <Pressable
              style={styles.qtyBtn}
              onPressIn={qtyMinusScale.onPressIn}
              onPressOut={qtyMinusScale.onPressOut}
              onPress={() => setQuantity(q => Math.max(1, q - 1))}
            >
              <Ionicons name="remove" size={18} color={colors.text} />
            </Pressable>
          </Animated.View>
          <Text style={styles.qtyValue}>{quantity}</Text>
          <Animated.View style={{ transform: [{ scale: qtyPlusScale.scale }] }}>
            <Pressable
              style={styles.qtyBtn}
              onPressIn={qtyPlusScale.onPressIn}
              onPressOut={qtyPlusScale.onPressOut}
              onPress={() => setQuantity(q => q + 1)}
            >
              <Ionicons name="add" size={18} color={colors.text} />
            </Pressable>
          </Animated.View>
        </View>
        <Animated.View style={[{ flex: 1, transform: [{ scale: addToCartScale.scale }] }]}>
          <Pressable
            style={[styles.addToCartBtn, !isAvailable && styles.addToCartBtnDisabled]}
            onPress={handleAddToCart}
            onPressIn={addToCartScale.onPressIn}
            onPressOut={addToCartScale.onPressOut}
            disabled={!isAvailable}
          >
            <Ionicons
              name="cart-outline"
              size={20}
              color="#fff"
            />
            <Text style={styles.addToCartText}>
              {isPreorder ? `Pre-ordina \u2022 ${(price * quantity).toFixed(2)} \u20AC` : isInArrivo ? `Ordina \u2022 ${(price * quantity).toFixed(2)} \u20AC` : `Aggiungi \u2022 ${(price * quantity).toFixed(2)} \u20AC`}
            </Text>
          </Pressable>
        </Animated.View>
      </View>

      <Modal
        visible={showNotifyPrompt}
        transparent
        animationType="fade"
        onRequestClose={handleNotifyNo}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalIconWrap}>
              <Ionicons name="notifications-outline" size={32} color={colors.accent} />
            </View>
            <Text style={styles.modalTitle}>Prodotto non disponibile</Text>
            <Text style={styles.modalMessage}>
              Vuoi essere avvisato quando torna disponibile?
            </Text>
            <View style={styles.modalActions}>
              <Pressable style={styles.modalBtnSecondary} onPress={handleNotifyNo}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
                <Text style={styles.modalBtnSecondaryText}>No</Text>
              </Pressable>
              <Pressable style={styles.modalBtnPrimary} onPress={handleNotifyYes}>
                <Ionicons name="notifications" size={18} color="#fff" />
                <Text style={styles.modalBtnPrimaryText}>Avvisami</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const makeStyles = (colors: ThemeColors, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  errorText: {
    fontSize: 16,
    fontFamily: 'Inter_500Medium',
    color: colors.textSecondary,
  },
  backBtnLarge: {
    backgroundColor: colors.card,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  backBtnLargeText: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.text,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  topBarBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: isDark ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.1)',
  },
  topBarRight: {
    flexDirection: 'row',
    gap: 8,
  },
  scroll: {
    flex: 1,
  },
  imageGallery: {
    width: SCREEN_WIDTH,
    height: SCREEN_WIDTH * 0.85,
    backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF',
    marginBottom: 4,
  },
  imageSlide: {
    width: SCREEN_WIDTH,
    height: SCREEN_WIDTH * 0.85,
    padding: 20,
    paddingTop: 24,
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    position: 'absolute',
    bottom: 12,
    left: 0,
    right: 0,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  dotActive: {
    backgroundColor: '#fff',
    width: 20,
  },
  details: {
    padding: 20,
    paddingTop: 22,
    gap: 12,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    marginTop: -16,
    backgroundColor: colors.background,
  },
  categoryText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: colors.accent,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 2,
  },
  productName: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
    lineHeight: 28,
  },
  priceSection: {
    gap: 8,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  currentPrice: {
    fontSize: 28,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  originalPrice: {
    fontSize: 18,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
    textDecorationLine: 'line-through',
  },
  discountBadge: {
    backgroundColor: colors.accent,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  discountText: {
    color: '#fff',
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
  },
  stockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stockText: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
  },
  loyaltyPointsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: isDark ? 'rgba(238,49,36,0.08)' : 'rgba(238,49,36,0.06)',
    borderWidth: 1,
    borderColor: isDark ? 'rgba(238,49,36,0.2)' : 'rgba(238,49,36,0.15)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 4,
  },
  loyaltyPointsText: {
    flex: 1,
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    color: colors.accent,
  },
  loyaltyPointsValue: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: colors.textSecondary,
  },
  brandText: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: -4,
  },
  shippingInfo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: colors.card,
    padding: 16,
    borderRadius: 14,
    marginTop: 4,
  },
  shippingText: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    lineHeight: 20,
  },
  shippingSubtext: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
    marginTop: 4,
  },
  keypointsSection: {
    gap: 10,
    marginTop: 4,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 16,
  },
  keypointRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  keypointText: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    flex: 1,
    lineHeight: 20,
  },
  descriptionSection: {
    gap: 8,
    marginTop: 4,
  },
  sectionLabel: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  descriptionText: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    lineHeight: 22,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingTop: 14,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  quantityControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  qtyBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: colors.cardElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyValue: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
    minWidth: 24,
    textAlign: 'center',
  },
  addToCartBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.accent,
    paddingVertical: 14,
    borderRadius: 14,
  },
  addToCartBtnDisabled: {
    backgroundColor: colors.textTertiary,
    opacity: 0.5,
  },
  addToCartText: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  followerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  followerText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  notifyToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  notifyToggleActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  notifyToggleText: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.accent,
    flex: 1,
  },
  notifyToggleTextActive: {
    color: '#fff',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  modalContent: {
    backgroundColor: colors.cardElevated,
    borderRadius: 20,
    padding: 28,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    gap: 12,
  },
  modalIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
    textAlign: 'center',
  },
  modalMessage: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
    width: '100%',
  },
  modalBtnSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalBtnSecondaryText: {
    fontSize: 15,
    fontFamily: 'Inter_500Medium',
    color: colors.textSecondary,
  },
  modalBtnPrimary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.accent,
  },
  modalBtnPrimaryText: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  relatedSection: {
    gap: 12,
    marginTop: 8,
  },
  relatedList: {
    gap: 12,
    paddingRight: 4,
  },
});
