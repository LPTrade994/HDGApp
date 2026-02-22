import { StyleSheet, Text, View, Pressable, Platform } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Colors from '@/constants/colors';
import { useCart } from '@/contexts/CartContext';
import { useWishlist } from '@/contexts/WishlistContext';

interface ProductCardProps {
  product: any;
  size?: 'small' | 'medium' | 'large';
}

function decodeHtml(html: string): string {
  return html
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#8211;/g, '–')
    .replace(/&#8217;/g, "'")
    .replace(/<[^>]*>/g, '');
}

export default function ProductCard({ product, size = 'medium' }: ProductCardProps) {
  const { addItem } = useCart();
  const { isInWishlist, toggleItem } = useWishlist();
  const wishlisted = isInWishlist(product.id);
  const imageUrl = product.images?.[0]?.src || '';
  const onSale = product.on_sale;
  const regularPrice = parseFloat(product.regular_price || '0');
  const salePrice = parseFloat(product.sale_price || product.price || '0');
  const discount = regularPrice > 0 ? Math.round((1 - salePrice / regularPrice) * 100) : 0;

  const stockStatus = product.stock_status;
  const isAvailable = stockStatus === 'instock' || stockStatus === 'onbackorder';
  const releaseDateIso = (product.meta_data || []).find((m: any) => m.key === 'data_di_rilascio_iso8601')?.value || '';
  const isPreorder = stockStatus === 'onbackorder' && !!releaseDateIso && new Date(releaseDateIso).getTime() > Date.now();
  const isInArrivo = stockStatus === 'onbackorder' && !isPreorder;

  const isSmall = size === 'small';
  const cardWidth = isSmall ? 150 : size === 'large' ? '100%' as any : 170;
  const imageHeight = isSmall ? 150 : 180;

  return (
    <Pressable
      style={[styles.card, { width: cardWidth }]}
      onPress={() => router.push({ pathname: '/product/[id]', params: { id: String(product.id) } })}
    >
      <View style={[styles.imageContainer, { height: imageHeight }]}>
        {imageUrl ? (
          <Image
            source={{ uri: imageUrl }}
            style={styles.image}
            contentFit="contain"
            transition={200}
          />
        ) : (
          <View style={styles.imagePlaceholder}>
            <Ionicons name="image-outline" size={32} color={Colors.dark.textTertiary} />
          </View>
        )}
        {onSale && discount > 0 && (
          <View style={styles.saleBadge}>
            <Text style={styles.saleBadgeText}>-{discount}%</Text>
          </View>
        )}
        {isPreorder && (
          <View style={[styles.preorderBadge, onSale && discount > 0 ? { top: 36 } : null]}>
            <Text style={styles.preorderBadgeText}>Pre-ordine</Text>
          </View>
        )}
        {isInArrivo && (
          <View style={[styles.inArrivoBadge, onSale && discount > 0 ? { top: 36 } : null]}>
            <Text style={styles.inArrivoBadgeText}>In arrivo</Text>
          </View>
        )}
        <Pressable
          style={styles.wishlistBtn}
          onPress={(e) => {
            e.stopPropagation?.();
            toggleItem(product);
          }}
          hitSlop={8}
        >
          <Ionicons
            name={wishlisted ? 'heart' : 'heart-outline'}
            size={20}
            color={wishlisted ? Colors.dark.accent : '#fff'}
          />
        </Pressable>
      </View>
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={2}>{decodeHtml(product.name)}</Text>
        <View style={styles.priceRow}>
          {onSale ? (
            <>
              <Text style={styles.salePrice}>{salePrice.toFixed(2)} &euro;</Text>
              <Text style={styles.regularPriceCrossed}>{regularPrice.toFixed(2)} &euro;</Text>
            </>
          ) : (
            <Text style={styles.price}>{parseFloat(product.price || '0').toFixed(2)} &euro;</Text>
          )}
        </View>
        {!isAvailable && (
          <Text style={styles.outOfStockLabel}>Non disponibile</Text>
        )}
        <Pressable
          style={[styles.addBtn, !isAvailable && styles.addBtnDisabled]}
          onPress={(e) => {
            e.stopPropagation?.();
            if (isAvailable) addItem(product);
          }}
          disabled={!isAvailable}
        >
          <Ionicons name="cart-outline" size={16} color="#fff" />
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.dark.card,
    borderRadius: 14,
    overflow: 'hidden',
  },
  imageContainer: {
    width: '100%',
    backgroundColor: '#0A0A0A',
    position: 'relative',
    padding: 10,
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
    backgroundColor: Colors.dark.card,
  },
  saleBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: Colors.dark.accent,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  saleBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
  },
  wishlistBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    padding: 10,
    gap: 4,
  },
  name: {
    color: Colors.dark.text,
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    lineHeight: 17,
    minHeight: 34,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  price: {
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
  },
  salePrice: {
    color: Colors.dark.accent,
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
  },
  regularPriceCrossed: {
    color: Colors.dark.textTertiary,
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    textDecorationLine: 'line-through',
  },
  outOfStockLabel: {
    color: Colors.dark.error,
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
  },
  preorderBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: Colors.dark.warning,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  preorderBadgeText: {
    color: '#000',
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
  },
  addBtn: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.dark.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnDisabled: {
    backgroundColor: Colors.dark.textTertiary,
    opacity: 0.4,
  },
  inArrivoBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: '#4A9EFF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  inArrivoBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
  },
});
