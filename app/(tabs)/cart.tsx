import { StyleSheet, Text, View, FlatList, Pressable, Platform } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import Colors from '@/constants/colors';
import { useCart, CartItem } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';

function decodeHtml(html: string): string {
  return html
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#039;/g, "'")
    .replace(/<[^>]*>/g, '');
}

function CartItemRow({ item }: { item: CartItem }) {
  const { updateQuantity, removeItem } = useCart();
  const price = parseFloat(item.price || '0');

  return (
    <View style={styles.itemRow}>
      <View style={styles.itemImageWrap}>
        {item.image ? (
          <Image source={{ uri: item.image }} style={styles.itemImage} contentFit="contain" />
        ) : (
          <View style={styles.itemImagePlaceholder}>
            <Ionicons name="image-outline" size={24} color={Colors.dark.textTertiary} />
          </View>
        )}
      </View>
      <View style={styles.itemInfo}>
        <Text style={styles.itemName} numberOfLines={2}>{decodeHtml(item.name)}</Text>
        <Text style={styles.itemPrice}>{price.toFixed(2)} &euro;</Text>
        <View style={styles.quantityRow}>
          <Pressable
            style={styles.qtyBtn}
            onPress={() => updateQuantity(item.id, item.quantity - 1)}
          >
            <Ionicons name="remove" size={16} color={Colors.dark.text} />
          </Pressable>
          <Text style={styles.qtyText}>{item.quantity}</Text>
          <Pressable
            style={styles.qtyBtn}
            onPress={() => updateQuantity(item.id, item.quantity + 1)}
          >
            <Ionicons name="add" size={16} color={Colors.dark.text} />
          </Pressable>
        </View>
      </View>
      <Pressable onPress={() => removeItem(item.id)} style={styles.removeBtn} hitSlop={8}>
        <Ionicons name="trash-outline" size={18} color={Colors.dark.textTertiary} />
      </Pressable>
    </View>
  );
}

export default function CartScreen() {
  const insets = useSafeAreaInsets();
  const { items, total, itemCount, clearCart } = useCart();
  const { isLoggedIn } = useAuth();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPadding = Platform.OS === 'web' ? 34 : 0;
  const shippingQuery = useQuery<any[]>({
    queryKey: [`/api/shipping-methods?country=IT&postcode=&subtotal=${total}`],
    enabled: items.length > 0,
  });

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
          <Pressable onPress={clearCart}>
            <Text style={styles.clearBtn}>Svuota</Text>
          </Pressable>
        )}
      </View>

      {items.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="cart-outline" size={64} color={Colors.dark.textTertiary} />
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
          />
          <View style={[styles.footer, { paddingBottom: bottomPadding + 90 }]}>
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
            {isLoggedIn ? (
              <Pressable style={styles.checkoutBtn} onPress={() => router.push('/checkout')}>
                <Text style={styles.checkoutBtnText}>Procedi al checkout</Text>
                <Ionicons name="arrow-forward" size={18} color="#fff" />
              </Pressable>
            ) : (
              <View style={styles.checkoutOptions}>
                <Pressable style={styles.checkoutBtn} onPress={() => router.push({ pathname: '/checkout', params: { guest: 'true' } })}>
                  <Ionicons name="person-outline" size={18} color="#fff" />
                  <Text style={styles.checkoutBtnText}>Continua come ospite</Text>
                </Pressable>
                <Pressable style={styles.loginCheckoutBtn} onPress={() => router.push('/(auth)/login')}>
                  <Ionicons name="log-in-outline" size={18} color={Colors.dark.accent} />
                  <Text style={styles.loginCheckoutBtnText}>Accedi per il checkout</Text>
                </Pressable>
              </View>
            )}
          </View>
        </>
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
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  headerTitle: {
    fontSize: 28,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
  },
  clearBtn: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.accent,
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
    paddingHorizontal: 20,
    paddingBottom: 16,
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
    backgroundColor: Colors.dark.card,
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
    color: Colors.dark.text,
    lineHeight: 18,
  },
  itemPrice: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.accent,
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
    backgroundColor: Colors.dark.cardElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
    minWidth: 20,
    textAlign: 'center',
  },
  removeBtn: {
    alignSelf: 'flex-start',
    padding: 4,
  },
  separator: {
    height: 1,
    backgroundColor: Colors.dark.border,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: Colors.dark.border,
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
    color: Colors.dark.textSecondary,
  },
  summaryValue: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.text,
  },
  freeShipping: {
    color: Colors.dark.success,
  },
  shippingHint: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.accent,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.dark.border,
    marginVertical: 4,
  },
  totalLabel: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
  },
  totalValue: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
  },
  checkoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.dark.accent,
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
    borderColor: Colors.dark.accent,
  },
  loginCheckoutBtnText: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.accent,
  },
});
