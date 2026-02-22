import { StyleSheet, Text, View, FlatList, Pressable, Platform } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Colors from '@/constants/colors';
import { useWishlist, WishlistItem } from '@/contexts/WishlistContext';
import { useCart } from '@/contexts/CartContext';

function decodeHtml(html: string): string {
  return html
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#039;/g, "'")
    .replace(/<[^>]*>/g, '');
}

function WishlistItemCard({ item }: { item: WishlistItem }) {
  const { removeItem } = useWishlist();
  const { addItem } = useCart();
  const price = parseFloat(item.price || '0');
  const regularPrice = parseFloat(item.regular_price || '0');

  return (
    <Pressable
      style={styles.card}
      onPress={() => router.push({ pathname: '/product/[id]', params: { id: String(item.id) } })}
    >
      <View style={styles.cardImageWrap}>
        {item.image ? (
          <Image source={{ uri: item.image }} style={styles.cardImage} contentFit="cover" />
        ) : (
          <View style={styles.cardImagePlaceholder}>
            <Ionicons name="image-outline" size={28} color={Colors.dark.textTertiary} />
          </View>
        )}
        {item.on_sale && (
          <View style={styles.saleBadge}>
            <Text style={styles.saleBadgeText}>OFFERTA</Text>
          </View>
        )}
      </View>
      <View style={styles.cardInfo}>
        <Text style={styles.cardName} numberOfLines={2}>{decodeHtml(item.name)}</Text>
        <View style={styles.priceRow}>
          {item.on_sale ? (
            <>
              <Text style={styles.salePrice}>{price.toFixed(2)} &euro;</Text>
              <Text style={styles.oldPrice}>{regularPrice.toFixed(2)} &euro;</Text>
            </>
          ) : (
            <Text style={styles.cardPrice}>{price.toFixed(2)} &euro;</Text>
          )}
        </View>
        <View style={styles.cardActions}>
          <Pressable
            style={styles.addCartBtn}
            onPress={(e) => {
              e.stopPropagation?.();
              addItem({ ...item, images: [{ src: item.image }], stock_status: 'instock' });
            }}
          >
            <Ionicons name="cart-outline" size={16} color="#fff" />
            <Text style={styles.addCartText}>Aggiungi</Text>
          </Pressable>
          <Pressable
            style={styles.removeWishBtn}
            onPress={(e) => {
              e.stopPropagation?.();
              removeItem(item.id);
            }}
          >
            <Ionicons name="heart-dislike-outline" size={18} color={Colors.dark.accent} />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

export default function WishlistScreen() {
  const insets = useSafeAreaInsets();
  const { items } = useWishlist();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 12 }]}>
        <Text style={styles.headerTitle}>Preferiti</Text>
        {items.length > 0 && (
          <Text style={styles.countBadge}>{items.length}</Text>
        )}
      </View>

      {items.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="heart-outline" size={64} color={Colors.dark.textTertiary} />
          <Text style={styles.emptyTitle}>Nessun preferito</Text>
          <Text style={styles.emptySubtitle}>Salva i prodotti che ti piacciono</Text>
          <Pressable style={styles.shopBtn} onPress={() => router.push('/(tabs)/search')}>
            <Text style={styles.shopBtnText}>Esplora prodotti</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => <WishlistItemCard item={item} />}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          scrollEnabled={!!items.length}
        />
      )}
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
    paddingHorizontal: 20,
    paddingBottom: 16,
    gap: 10,
  },
  headerTitle: {
    fontSize: 28,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
  },
  countBadge: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.accent,
    backgroundColor: Colors.dark.accentLight,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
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
    color: Colors.dark.text,
    marginTop: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
  },
  shopBtn: {
    backgroundColor: Colors.dark.accent,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
    marginTop: 8,
  },
  shopBtnText: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  listContent: {
    padding: 20,
    paddingBottom: 100,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: Colors.dark.card,
    borderRadius: 14,
    overflow: 'hidden',
  },
  cardImageWrap: {
    width: 110,
    height: 130,
    backgroundColor: '#0A0A0A',
    position: 'relative',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  cardImagePlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saleBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: Colors.dark.accent,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  saleBadgeText: {
    color: '#fff',
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
  },
  cardInfo: {
    flex: 1,
    padding: 12,
    justifyContent: 'space-between',
  },
  cardName: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.text,
    lineHeight: 18,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardPrice: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
  },
  salePrice: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.accent,
  },
  oldPrice: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
    textDecorationLine: 'line-through',
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addCartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.dark.accent,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  addCartText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  removeWishBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: Colors.dark.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
