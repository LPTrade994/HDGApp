import { useRef, useMemo } from 'react';
import { StyleSheet, Text, View, Pressable, Platform, Animated } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ThemeColors } from '@/constants/colors';
import { useCart } from '@/contexts/CartContext';
import { useWishlist } from '@/contexts/WishlistContext';
import { decodeHtml } from '@/lib/utils';
import { useTheme } from '@/contexts/ThemeContext';
import { queryClient, getQueryFn } from '@/lib/query-client';

interface ProductCardProps {
  product: any;
  size?: 'small' | 'medium' | 'large';
}

export default function ProductCard({ product, size = 'medium' }: ProductCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { addItem, items } = useCart();
  const { isInWishlist, toggleItem } = useWishlist();
  const wishlisted = isInWishlist(product.id);
  const imageUrl = product.images?.[0]?.src || '';
  const onSale = product.on_sale;
  const regularPrice = parseFloat(product.regular_price || '0');
  const salePrice = parseFloat(product.sale_price || product.price || '0');
  const discount = regularPrice > 0 ? Math.round((1 - salePrice / regularPrice) * 100) : 0;

  const stockStatus = product.stock_status;
  const isInStock = stockStatus === 'instock';
  const isAvailable = stockStatus === 'instock' || stockStatus === 'onbackorder';
  const releaseDateIso = (product.meta_data || []).find((m: any) => m.key === 'data_di_rilascio_iso8601')?.value || '';
  const isPreorder = stockStatus === 'onbackorder' && !!releaseDateIso && new Date(releaseDateIso).getTime() > Date.now();
  const isInArrivo = stockStatus === 'onbackorder' && !isPreorder;

  const cartItem = items.find(i => i.id === product.id);
  const cartQty = cartItem ? cartItem.quantity : 0;
  const inCart = cartQty > 0;

  const isSmall = size === 'small';
  const cardWidth: number | '100%' = isSmall ? 155 : size === 'large' ? '100%' : 175;
  const imageHeight = isSmall ? 140 : 170;

  const cardScale = useRef(new Animated.Value(1)).current;
  const cartBtnScale = useRef(new Animated.Value(1)).current;
  const wishlistScale = useRef(new Animated.Value(1)).current;

  const onCardPressIn = () => {
    Animated.timing(cardScale, { toValue: 0.97, duration: 150, useNativeDriver: true }).start();
    queryClient.prefetchQuery({
      queryKey: [`/api/products/${product.id}`],
      queryFn: getQueryFn({ on401: 'throw' }),
      staleTime: 10 * 60 * 1000,
    });
  };
  const onCardPressOut = () => {
    Animated.timing(cardScale, { toValue: 1, duration: 200, useNativeDriver: true }).start();
  };

  const animatePress = (scaleRef: Animated.Value, callback: () => void) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    Animated.sequence([
      Animated.timing(scaleRef, { toValue: 0.8, duration: 80, useNativeDriver: true }),
      Animated.timing(scaleRef, { toValue: 1, duration: 120, useNativeDriver: true }),
    ]).start();
    callback();
  };

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/product/[id]', params: { id: String(product.id) } })}
      onPressIn={onCardPressIn}
      onPressOut={onCardPressOut}
    >
      <Animated.View style={[styles.card, { width: cardWidth, transform: [{ scale: cardScale }] }]}>
      <View style={[styles.imageContainer, { height: imageHeight }]}>
        {imageUrl ? (
          <Image
            source={{ uri: imageUrl }}
            style={styles.image}
            contentFit="contain"
            transition={300}
            recyclingKey={String(product.id)}
            placeholder={{ blurhash: 'LKO2?U%2Tw=w]~RBVZRi};RPxuwH' }}
          />
        ) : (
          <View style={styles.imagePlaceholder}>
            <Ionicons name="image-outline" size={32} color={colors.textTertiary} />
          </View>
        )}
        {onSale && discount > 0 && (
          <View style={styles.saleBadge}>
            <Text style={styles.saleBadgeText}>-{discount}%</Text>
          </View>
        )}
        {isPreorder && (
          <View style={[styles.preorderBadge, onSale && discount > 0 ? { top: 38 } : null]}>
            <Text style={styles.preorderBadgeText}>Pre-ordine</Text>
          </View>
        )}
        {isInArrivo && (
          <View style={[styles.inArrivoBadge, onSale && discount > 0 ? { top: 38 } : null]}>
            <Text style={styles.inArrivoBadgeText}>In arrivo</Text>
          </View>
        )}
        <Pressable
          style={styles.wishlistBtn}
          onPress={(e) => {
            e.stopPropagation?.();
            animatePress(wishlistScale, () => toggleItem(product));
          }}
          hitSlop={8}
        >
          <Animated.View style={{ transform: [{ scale: wishlistScale }] }}>
            <Ionicons
              name={wishlisted ? 'heart' : 'heart-outline'}
              size={18}
              color={wishlisted ? colors.accent : 'rgba(255,255,255,0.85)'}
            />
          </Animated.View>
        </Pressable>
      </View>
      <View style={[styles.info, size === 'large' && styles.infoLarge]}>
        <Text style={styles.name} numberOfLines={2}>{decodeHtml(product.name)}</Text>
        <View style={styles.bottomRow}>
          <View style={styles.priceBlock}>
            {onSale ? (
              <>
                <Text style={styles.salePrice}>{salePrice.toFixed(2)} €</Text>
                <Text style={styles.regularPriceCrossed}>{regularPrice.toFixed(2)} €</Text>
              </>
            ) : (
              <Text style={styles.price}>{parseFloat(product.price || '0').toFixed(2)} €</Text>
            )}
          </View>
          <Pressable
            style={[styles.addBtn, inCart && styles.addBtnInCart, !isAvailable && styles.addBtnDisabled]}
            onPress={(e) => {
              e.stopPropagation?.();
              if (isAvailable) animatePress(cartBtnScale, () => addItem(product));
            }}
            disabled={!isAvailable}
          >
            <Animated.View style={[styles.addBtnInner, { transform: [{ scale: cartBtnScale }] }]}>
              <Ionicons name={inCart ? 'cart' : 'cart-outline'} size={15} color="#fff" />
              {inCart && (
                <Text style={styles.cartQtyText}>{cartQty}</Text>
              )}
            </Animated.View>
          </Pressable>
        </View>
        {isInStock && (
          <View style={styles.stockRow}>
            <View style={styles.stockDot} />
            <Text style={styles.inStockLabel}>Disponibile</Text>
          </View>
        )}
        {isPreorder && (
          <View style={styles.stockRow}>
            <View style={[styles.stockDot, styles.stockDotPreorder]} />
            <Text style={styles.preorderLabel}>Pre-ordine</Text>
          </View>
        )}
        {isInArrivo && (
          <View style={styles.stockRow}>
            <View style={[styles.stockDot, styles.stockDotInArrivo]} />
            <Text style={styles.inArrivoLabel}>In arrivo</Text>
          </View>
        )}
        {!isAvailable && (
          <View style={styles.stockRow}>
            <View style={[styles.stockDot, styles.stockDotRed]} />
            <Text style={styles.outOfStockLabel}>Non disponibile</Text>
          </View>
        )}
      </View>
      </Animated.View>
    </Pressable>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  imageContainer: {
    width: '100%',
    backgroundColor: colors.inputBg,
    position: 'relative',
    padding: 12,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.inputBg,
  },
  saleBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: colors.accent,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  saleBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
  },
  wishlistBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 6,
  },
  infoLarge: {
    minHeight: 130,
  },
  name: {
    color: colors.text,
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    lineHeight: 18,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  priceBlock: {
    flex: 1,
    gap: 2,
  },
  price: {
    color: colors.text,
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
  },
  salePrice: {
    color: colors.accent,
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
  },
  regularPriceCrossed: {
    color: colors.textTertiary,
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    textDecorationLine: 'line-through',
  },
  stockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  stockDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.success,
  },
  stockDotRed: {
    backgroundColor: colors.error,
  },
  stockDotPreorder: {
    backgroundColor: colors.warning,
  },
  stockDotInArrivo: {
    backgroundColor: '#4A9EFF',
  },
  inStockLabel: {
    color: colors.success,
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
  },
  outOfStockLabel: {
    color: colors.error,
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
  },
  preorderLabel: {
    color: colors.warning,
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
  },
  inArrivoLabel: {
    color: '#4A9EFF',
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
  },
  preorderBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: colors.warning,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  preorderBadgeText: {
    color: '#000',
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
  },
  addBtn: {
    height: 34,
    minWidth: 34,
    borderRadius: 17,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
    paddingHorizontal: 8,
  },
  addBtnInCart: {
    paddingHorizontal: 10,
    gap: 4,
  },
  addBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  cartQtyText: {
    color: '#fff',
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
  },
  addBtnDisabled: {
    backgroundColor: colors.textTertiary,
    opacity: 0.4,
  },
  inArrivoBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: '#4A9EFF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  inArrivoBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
  },
});
