import { StyleSheet, Text, View, FlatList, Pressable, Platform, RefreshControl, Animated, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useState, useCallback, useRef, useMemo } from 'react';
import { ThemeColors } from '@/constants/colors';
import { useWishlist, WishlistItem } from '@/contexts/WishlistContext';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest } from '@/lib/query-client';
import { decodeHtml } from '@/lib/utils';
import { useTheme } from '@/contexts/ThemeContext';
import { WishlistItemSkeleton } from '@/components/SkeletonLoader';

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

function StockBadge({ status }: { status?: string }) {
  const { colors } = useTheme();
  let label = 'Disponibile';
  let bgColor = 'rgba(52, 199, 89, 0.15)';
  let textColor = colors.success;

  if (status === 'outofstock') {
    label = 'Esaurito';
    bgColor = 'rgba(255, 59, 48, 0.15)';
    textColor = colors.error;
  } else if (status === 'onbackorder') {
    label = 'Pre-ordine';
    bgColor = 'rgba(0, 122, 255, 0.15)';
    textColor = '#007AFF';
  }

  return (
    <View style={[styles.stockBadge, { backgroundColor: bgColor }]}>
      <View style={[styles.stockDot, { backgroundColor: textColor }]} />
      <Text style={[styles.stockBadgeText, { color: textColor }]}>{label}</Text>
    </View>
  );
}

function PriceChangeIndicator({ currentPrice, priceAtAdd }: { currentPrice: number; priceAtAdd?: number }) {
  const { colors } = useTheme();
  if (!priceAtAdd || priceAtAdd === 0 || currentPrice === priceAtAdd) return null;

  const diff = currentPrice - priceAtAdd;
  const pct = Math.abs((diff / priceAtAdd) * 100).toFixed(0);

  if (diff < 0) {
    return (
      <View style={styles.priceChangeRow}>
        <Ionicons name="arrow-down" size={12} color={colors.success} />
        <Text style={[styles.priceChangeText, { color: colors.success }]}>
          -{pct}%
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.priceChangeRow}>
      <Ionicons name="arrow-up" size={12} color={colors.error} />
      <Text style={[styles.priceChangeText, { color: colors.error }]}>
        +{pct}%
      </Text>
    </View>
  );
}

function WishlistItemCard({ item }: { item: WishlistItem }) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors, isDark), [colors, isDark]);
  const { removeItem, toggleNotifyBackInStock } = useWishlist();
  const { addItem } = useCart();
  const price = parseFloat(item.price || '0');
  const isOutOfStock = item.stock_status === 'outofstock';
  const removeScale = useScaleAnimation();
  const addCartScale = useScaleAnimation();

  return (
    <Pressable
      style={styles.card}
      onPress={() => router.push({ pathname: '/product/[id]', params: { id: String(item.id) } })}
    >
      <View style={styles.cardImageWrap}>
        {item.image ? (
          <Image source={{ uri: item.image }} style={styles.cardImage} contentFit="contain" transition={300} placeholder={{ blurhash: 'LKO2?U%2Tw=w]~RBVZRi};RPxuwH' }} />
        ) : (
          <View style={styles.cardImagePlaceholder}>
            <Ionicons name="image-outline" size={28} color={colors.textTertiary} />
          </View>
        )}
        {item.on_sale && (
          <View style={styles.saleBadge}>
            <Text style={styles.saleBadgeText}>OFFERTA</Text>
          </View>
        )}
      </View>
      <View style={styles.cardInfo}>
        <View style={styles.cardTopRow}>
          <Text style={styles.cardName} numberOfLines={2}>{decodeHtml(item.name)}</Text>
          <Animated.View style={{ transform: [{ scale: removeScale.scale }] }}>
            <Pressable
              hitSlop={8}
              onPressIn={removeScale.onPressIn}
              onPressOut={removeScale.onPressOut}
              onPress={(e) => {
                e.stopPropagation?.();
                removeItem(item.id);
              }}
            >
              <Ionicons name="close" size={18} color={colors.textTertiary} />
            </Pressable>
          </Animated.View>
        </View>

        <View style={styles.metaRow}>
          <StockBadge status={item.stock_status} />
          <PriceChangeIndicator currentPrice={price} priceAtAdd={item.price_at_add} />
        </View>

        <View style={styles.priceRow}>
          {item.on_sale ? (
            <>
              <Text style={styles.salePrice}>{price.toFixed(2)} &euro;</Text>
              <Text style={styles.oldPrice}>{parseFloat(item.regular_price || '0').toFixed(2)} &euro;</Text>
            </>
          ) : (
            <Text style={styles.cardPrice}>{price.toFixed(2)} &euro;</Text>
          )}
          {item.price_at_add != null && item.price_at_add > 0 && price !== item.price_at_add && (
            <Text style={styles.priceAtAddLabel}>
              Aggiunto a {item.price_at_add.toFixed(2)} &euro;
            </Text>
          )}
        </View>

        {isOutOfStock ? (
          <Pressable
            style={[styles.notifyRow, item.notifyBackInStock && styles.notifyRowActive]}
            onPress={(e) => {
              e.stopPropagation?.();
              toggleNotifyBackInStock(item.id);
            }}
          >
            <Ionicons
              name={item.notifyBackInStock ? 'notifications' : 'notifications-outline'}
              size={14}
              color={item.notifyBackInStock ? '#007AFF' : colors.textSecondary}
            />
            <Text style={[styles.notifyText, item.notifyBackInStock && styles.notifyTextActive]}>
              {item.notifyBackInStock ? 'Avviso attivo' : 'Avvisami quando disponibile'}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.cardActions}>
            <Animated.View style={{ transform: [{ scale: addCartScale.scale }] }}>
              <Pressable
                style={styles.addCartBtn}
                onPressIn={addCartScale.onPressIn}
                onPressOut={addCartScale.onPressOut}
                onPress={(e) => {
                  e.stopPropagation?.();
                  addItem({ ...item, images: [{ src: item.image }], stock_status: item.stock_status || 'instock' });
                }}
              >
                <Ionicons name="cart-outline" size={14} color="#fff" />
                <Text style={styles.addCartText}>Aggiungi al carrello</Text>
              </Pressable>
            </Animated.View>
          </View>
        )}
      </View>
    </Pressable>
  );
}

export default function WishlistScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors, isDark), [colors, isDark]);
  const insets = useSafeAreaInsets();
  const { items, isSyncing, updateItemsFromLiveData } = useWishlist();
  const { isLoggedIn } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;

  const onRefresh = useCallback(async () => {
    if (items.length === 0) return;
    setRefreshing(true);
    try {
      const ids = items.map(i => i.id).join(',');
      const res = await apiRequest('GET', `/api/products/batch?ids=${ids}`);
      const liveProducts: any[] = await res.json();
      if (Array.isArray(liveProducts) && liveProducts.length > 0) {
        updateItemsFromLiveData(liveProducts);
      }
    } catch (e) {
      console.error('Failed to refresh wishlist products:', e);
    } finally {
      setRefreshing(false);
    }
  }, [items, updateItemsFromLiveData]);

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 12 }]}>
        <Text style={styles.headerTitle}>Preferiti</Text>
        {items.length > 0 && (
          <View style={styles.countBadgeWrap}>
            <Text style={styles.countBadge}>{items.length}</Text>
          </View>
        )}
        {isSyncing && (
          <ActivityIndicator size="small" color={colors.accent} style={{ marginLeft: 8 }} />
        )}
      </View>

      {!isLoggedIn && items.length > 0 && (
        <Pressable style={styles.loginBanner} onPress={() => router.push('/(auth)/login')}>
          <Ionicons name="sync-outline" size={16} color="#007AFF" />
          <Text style={styles.loginBannerText}>Accedi per sincronizzare i tuoi preferiti e ricevere avvisi</Text>
          <Ionicons name="chevron-forward" size={14} color="#007AFF" />
        </Pressable>
      )}

      {isSyncing && items.length === 0 ? (
        <View style={[styles.listContent, { gap: 12 }]}>
          <WishlistItemSkeleton />
          <WishlistItemSkeleton />
          <WishlistItemSkeleton />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="heart-outline" size={64} color={colors.textTertiary} />
          <Text style={styles.emptyTitle}>Nessun preferito</Text>
          <Text style={styles.emptySubtitle}>Salva i prodotti che ti piacciono per monitorare prezzi e disponibilità</Text>
          {!isLoggedIn && (
            <Pressable style={styles.loginBtn} onPress={() => router.push('/(auth)/login')}>
              <Ionicons name="log-in-outline" size={18} color="#fff" />
              <Text style={styles.loginBtnText}>Accedi</Text>
            </Pressable>
          )}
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
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  stockDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  stockBadgeText: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
  },
  priceChangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  priceChangeText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
  },
});

const makeStyles = (colors: ThemeColors, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 10,
  },
  headerTitle: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  countBadgeWrap: {
    backgroundColor: colors.accentLight,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  countBadge: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    color: colors.accent,
  },
  loginBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 20,
    marginBottom: 12,
    backgroundColor: 'rgba(0, 122, 255, 0.08)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 8,
  },
  loginBannerText: {
    flex: 1,
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: '#007AFF',
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingBottom: 100,
    paddingHorizontal: 40,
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
    textAlign: 'center',
  },
  loginBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#007AFF',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
    marginTop: 4,
  },
  loginBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  shopBtn: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  shopBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: colors.textSecondary,
  },
  listContent: {
    padding: 20,
    paddingBottom: 100,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: 14,
    overflow: 'hidden',
  },
  cardImageWrap: {
    width: 110,
    height: 150,
    backgroundColor: isDark ? '#0A0A0A' : '#f0f0f0',
    position: 'relative' as const,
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
    position: 'absolute' as const,
    top: 6,
    left: 6,
    backgroundColor: colors.accent,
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
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  cardName: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.text,
    lineHeight: 18,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  cardPrice: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  salePrice: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: colors.accent,
  },
  oldPrice: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
    textDecorationLine: 'line-through' as const,
  },
  priceAtAddLabel: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
  },
  notifyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    backgroundColor: 'rgba(0, 122, 255, 0.08)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  notifyRowActive: {
    backgroundColor: 'rgba(0, 122, 255, 0.15)',
  },
  notifyText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: colors.textSecondary,
  },
  notifyTextActive: {
    color: '#007AFF',
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  addCartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.accent,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  addCartText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
});
