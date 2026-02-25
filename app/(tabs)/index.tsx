import { useCallback, useState, useRef, useEffect } from 'react';
import { StyleSheet, Text, View, ScrollView, FlatList, Pressable, RefreshControl, Platform, Dimensions, Modal, Animated, TextInput } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Colors from '@/constants/colors';
import ProductCard from '@/components/ProductCard';
import { ProductCardSkeleton } from '@/components/SkeletonLoader';
import { getQueryFn } from '@/lib/query-client';
import { useCart } from '@/contexts/CartContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const BANNER_WIDTH = SCREEN_WIDTH - 40;

const CATEGORIES_ICONS: Record<string, string> = {
  'ps5': 'game-controller',
  'ps4': 'game-controller-outline',
  'xbox': 'logo-xbox',
  'nintendo': 'game-controller',
  'pc': 'desktop',
  'informatica': 'laptop',
  'elettronica': 'flash',
  'accessori': 'headset',
};

function getCategoryIcon(slug: string): string {
  for (const [key, icon] of Object.entries(CATEGORIES_ICONS)) {
    if (slug.toLowerCase().includes(key)) return icon;
  }
  return 'grid-outline';
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const [activeBanner, setActiveBanner] = useState(0);
  const [showCategoriesModal, setShowCategoriesModal] = useState(false);
  const [expandedCategory, setExpandedCategory] = useState<number | null>(null);
  const bannerScrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(new Animated.Value(0)).current;
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const { itemCount } = useCart();

  const HEADER_SCROLL_THRESHOLD = 80;
  const logoOpacity = scrollY.interpolate({
    inputRange: [0, HEADER_SCROLL_THRESHOLD],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const searchBarOpacity = scrollY.interpolate({
    inputRange: [0, HEADER_SCROLL_THRESHOLD],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const appConfigQuery = useQuery<any>({
    queryKey: ['/api/app-config'],
    queryFn: getQueryFn({ on401: 'throw' }),
  });

  const categoriesQuery = useQuery<any[]>({
    queryKey: ['/api/categories'],
    queryFn: getQueryFn({ on401: 'throw' }),
  });

  const newProductsQuery = useQuery<any>({
    queryKey: ['/api/products?per_page=10&orderby=date&order=desc'],
    queryFn: getQueryFn({ on401: 'throw' }),
  });

  const saleProductsQuery = useQuery<any>({
    queryKey: ['/api/products?per_page=10&on_sale=true'],
    queryFn: getQueryFn({ on401: 'throw' }),
  });

  const popularQuery = useQuery<any>({
    queryKey: ['/api/products?per_page=10&orderby=popularity&order=desc'],
    queryFn: getQueryFn({ on401: 'throw' }),
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      appConfigQuery.refetch(),
      categoriesQuery.refetch(),
      newProductsQuery.refetch(),
      saleProductsQuery.refetch(),
      popularQuery.refetch(),
    ]);
    setRefreshing(false);
  }, []);

  const banners = appConfigQuery.data?.banners || [];
  const featuredCategories = appConfigQuery.data?.featured_categories || [];
  const allCategoriesRaw = categoriesQuery.data || [];
  const allCategories = allCategoriesRaw.filter((c: any) => c.parent === 0);
  const categories = featuredCategories.length > 0
    ? featuredCategories.map((fc: any) => {
        const wc = allCategories.find((c: any) => c.id === fc.wc_category_id);
        return wc ? { ...wc, customIcon: fc.icon } : null;
      }).filter(Boolean)
    : allCategories.slice(0, 8);

  const newProducts = newProductsQuery.data?.products || [];
  const saleProducts = saleProductsQuery.data?.products || [];
  const popularProducts = popularQuery.data?.products || [];

  const shippingThreshold = appConfigQuery.data?.settings?.free_shipping_threshold?.value || 39.99;

  useEffect(() => {
    if (banners.length <= 1) return;
    const interval = setInterval(() => {
      setActiveBanner(prev => {
        const next = (prev + 1) % banners.length;
        bannerScrollRef.current?.scrollTo({ x: next * BANNER_WIDTH, animated: true });
        return next;
      });
    }, 5000);
    return () => clearInterval(interval);
  }, [banners.length]);

  const handleBannerPress = (banner: any) => {
    if (banner.link_type === 'category') {
      router.push({ pathname: '/(tabs)/search', params: { categoryId: banner.link_value } });
    } else if (banner.link_type === 'product') {
      router.push({ pathname: '/product/[id]', params: { id: banner.link_value } });
    } else {
      router.push({ pathname: '/(tabs)/search', params: banner.link_value ? { sort: banner.link_value } : {} });
    }
  };

  const defaultBanners = [
    { id: 'default', title: 'SPEDIZIONE GRATUITA', subtitle: `Per ordini\noltre ${shippingThreshold} €`, button_text: 'Acquista ora' }
  ];
  const displayBanners = banners.length > 0 ? banners : defaultBanners;

  return (
    <View style={styles.container}>
      <View style={[styles.stickyHeader, { paddingTop: topPadding + 8 }]}>
        <View style={styles.stickyHeaderInner}>
          <View style={styles.stickyHeaderLeft}>
            <Animated.View style={[styles.logoLayer, { opacity: logoOpacity }]}>
              <Image
                source={require('@/assets/images/logo.png')}
                style={styles.headerLogo}
                contentFit="contain"
                contentPosition="left"
              />
            </Animated.View>
            <Animated.View style={[styles.searchLayer, { opacity: searchBarOpacity, pointerEvents: 'box-none' as any }]}>
              <Pressable
                style={styles.searchBarBtn}
                onPress={() => router.push('/(tabs)/search')}
              >
                <Ionicons name="search" size={18} color={Colors.dark.textSecondary} />
                <Text style={styles.searchBarPlaceholder}>Cerca prodotti...</Text>
              </Pressable>
            </Animated.View>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => router.push('/notifications')}
              style={styles.headerIconBtn}
            >
              <Ionicons name="notifications-outline" size={20} color={Colors.dark.textSecondary} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/(tabs)/cart')}
              style={styles.headerIconBtn}
            >
              <Ionicons name="cart-outline" size={20} color={Colors.dark.textSecondary} />
              {itemCount > 0 && (
                <View style={styles.cartBadge}>
                  <Text style={styles.cartBadgeText}>{itemCount > 99 ? '99+' : itemCount}</Text>
                </View>
              )}
            </Pressable>
          </View>
        </View>
      </View>

      <Animated.ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 100, paddingTop: topPadding + 70 }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: false }
        )}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.dark.accent}
          />
        }
      >
        <View style={styles.heroBanner}>
          <ScrollView
            ref={bannerScrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => {
              const index = Math.round(e.nativeEvent.contentOffset.x / BANNER_WIDTH);
              setActiveBanner(index);
            }}
            scrollEventThrottle={16}
          >
            {displayBanners.map((banner: any, i: number) => (
              <Pressable
                key={banner.id || i}
                style={{ width: BANNER_WIDTH }}
                onPress={() => banner.id !== 'default' ? handleBannerPress(banner) : router.push('/(tabs)/search')}
              >
                {banner.image_url ? (
                  <View style={styles.heroImageWrap}>
                    <Image source={{ uri: banner.image_url }} style={styles.heroImage} contentFit="cover" />
                    <LinearGradient
                      colors={['transparent', 'rgba(0,0,0,0.8)']}
                      style={styles.heroImageOverlay}
                    >
                      <Text style={styles.heroTag}>{banner.title}</Text>
                      <Text style={styles.heroTitle}>{banner.subtitle}</Text>
                      <View style={styles.heroBtn}>
                        <Text style={styles.heroBtnText}>{banner.button_text || 'Scopri'}</Text>
                        <Ionicons name="arrow-forward" size={16} color="#000" />
                      </View>
                    </LinearGradient>
                  </View>
                ) : (
                  <LinearGradient
                    colors={[Colors.dark.accent, Colors.dark.accentDark, '#000']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.heroGradient}
                  >
                    <View style={styles.heroContent}>
                      <Text style={styles.heroTag}>{banner.title}</Text>
                      <Text style={styles.heroTitle}>{banner.subtitle}</Text>
                      <View style={styles.heroBtn}>
                        <Text style={styles.heroBtnText}>{banner.button_text || 'Scopri'}</Text>
                        <Ionicons name="arrow-forward" size={16} color="#000" />
                      </View>
                    </View>
                  </LinearGradient>
                )}
              </Pressable>
            ))}
          </ScrollView>
          {displayBanners.length > 1 && (
            <View style={styles.dotsContainer}>
              {displayBanners.map((_: any, i: number) => (
                <View key={i} style={[styles.dot, activeBanner === i && styles.dotActive]} />
              ))}
            </View>
          )}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Categorie</Text>
            <Pressable onPress={() => { setExpandedCategory(null); setShowCategoriesModal(true); }}>
              <Text style={styles.seeAll}>Vedi tutto</Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoriesScroll}>
            {categoriesQuery.isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <View key={i} style={styles.categoryChip}>
                  <View style={[styles.categoryIconWrap, { backgroundColor: Colors.dark.skeleton }]} />
                  <View style={{ width: 50, height: 10, borderRadius: 4, backgroundColor: Colors.dark.skeleton }} />
                </View>
              ))
            ) : (
              categories.map((cat: any) => (
                <Pressable
                  key={cat.id}
                  style={styles.categoryChip}
                  onPress={() => router.push({ pathname: '/(tabs)/search', params: { categoryId: String(cat.id), categoryName: cat.name } })}
                >
                  <View style={styles.categoryIconWrap}>
                    <Ionicons name={(cat.customIcon || getCategoryIcon(cat.slug)) as any} size={22} color={Colors.dark.accent} />
                  </View>
                  <Text style={styles.categoryLabel} numberOfLines={1}>{cat.name}</Text>
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Novità</Text>
            <Pressable onPress={() => router.push({ pathname: '/(tabs)/search', params: { sort: 'date' } })}>
              <Text style={styles.seeAll}>Vedi tutto</Text>
            </Pressable>
          </View>
          <FlatList
            horizontal
            data={newProductsQuery.isLoading ? [] : newProducts}
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => <ProductCard product={item} />}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.productScroll}
            ItemSeparatorComponent={() => <View style={{ width: 16 }} />}
            ListEmptyComponent={
              newProductsQuery.isLoading ? (
                <View style={styles.skeletonRow}>
                  {Array.from({ length: 3 }).map((_, i) => <ProductCardSkeleton key={i} />)}
                </View>
              ) : null
            }
            scrollEnabled={!!newProducts.length}
          />
        </View>

        {saleProducts.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.saleTitleRow}>
                <Ionicons name="flash" size={18} color={Colors.dark.accent} />
                <Text style={styles.sectionTitle}>Offerte</Text>
              </View>
              <Pressable onPress={() => router.push({ pathname: '/(tabs)/search', params: { onSale: 'true' } })}>
                <Text style={styles.seeAll}>Vedi tutto</Text>
              </Pressable>
            </View>
            <FlatList
              horizontal
              data={saleProducts}
              keyExtractor={(item) => String(item.id)}
              renderItem={({ item }) => <ProductCard product={item} />}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.productScroll}
              ItemSeparatorComponent={() => <View style={{ width: 16 }} />}
              scrollEnabled={!!saleProducts.length}
            />
          </View>
        )}

        {popularProducts.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Più venduti</Text>
              <Pressable onPress={() => router.push({ pathname: '/(tabs)/search', params: { sort: 'popularity' } })}>
                <Text style={styles.seeAll}>Vedi tutto</Text>
              </Pressable>
            </View>
            <FlatList
              horizontal
              data={popularProducts}
              keyExtractor={(item) => String(item.id)}
              renderItem={({ item }) => <ProductCard product={item} />}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.productScroll}
              ItemSeparatorComponent={() => <View style={{ width: 16 }} />}
              scrollEnabled={!!popularProducts.length}
            />
          </View>
        )}
      </Animated.ScrollView>

      <Modal
        visible={showCategoriesModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowCategoriesModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Categorie</Text>
            <Pressable
              onPress={() => setShowCategoriesModal(false)}
              style={styles.modalCloseBtn}
            >
              <Ionicons name="close" size={18} color={Colors.dark.text} />
            </Pressable>
          </View>
          <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
            {allCategories.map((cat: any) => {
              const subcategories = allCategoriesRaw.filter((c: any) => c.parent === cat.id);
              const isExpanded = expandedCategory === cat.id;
              return (
                <View key={cat.id}>
                  <Pressable
                    style={styles.modalCategoryRow}
                    onPress={() => {
                      if (subcategories.length > 0) {
                        setExpandedCategory(isExpanded ? null : cat.id);
                      } else {
                        setShowCategoriesModal(false);
                        router.push({ pathname: '/(tabs)/search', params: { categoryId: String(cat.id), categoryName: cat.name } });
                      }
                    }}
                  >
                    <View style={styles.modalCategoryIcon}>
                      <Ionicons name={getCategoryIcon(cat.slug) as any} size={20} color={Colors.dark.accent} />
                    </View>
                    <Text style={styles.modalCategoryName}>{cat.name}</Text>
                    {subcategories.length > 0 ? (
                      <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={Colors.dark.textSecondary} />
                    ) : (
                      <Ionicons name="chevron-forward" size={18} color={Colors.dark.textSecondary} />
                    )}
                  </Pressable>
                  {isExpanded && subcategories.length > 0 && (
                    <View style={styles.subcategoriesWrap}>
                      <Pressable
                        style={styles.subcategoryRow}
                        onPress={() => {
                          setShowCategoriesModal(false);
                          router.push({ pathname: '/(tabs)/search', params: { categoryId: String(cat.id), categoryName: cat.name } });
                        }}
                      >
                        <Text style={styles.subcategoryName}>Tutti in {cat.name}</Text>
                        <Ionicons name="chevron-forward" size={16} color={Colors.dark.textSecondary} />
                      </Pressable>
                      {subcategories.map((sub: any) => (
                        <Pressable
                          key={sub.id}
                          style={styles.subcategoryRow}
                          onPress={() => {
                            setShowCategoriesModal(false);
                            router.push({ pathname: '/(tabs)/search', params: { categoryId: String(sub.id), categoryName: sub.name } });
                          }}
                        >
                          <Text style={styles.subcategoryName}>{sub.name}</Text>
                          <Ionicons name="chevron-forward" size={16} color={Colors.dark.textSecondary} />
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  scroll: {
    flex: 1,
  },
  stickyHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: Colors.dark.background,
    paddingHorizontal: 20,
    paddingBottom: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  stickyHeaderInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 48,
  },
  stickyHeaderLeft: {
    flex: 1,
    marginRight: 12,
    height: 48,
    justifyContent: 'center',
  },
  logoLayer: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    right: 0,
    justifyContent: 'center',
  },
  searchLayer: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    right: 0,
    justifyContent: 'center',
  },
  searchBarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#141414',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 42,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  searchBarPlaceholder: {
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
  },
  headerLogo: {
    height: 36,
    width: 200,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#141414',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  cartBadge: {
    position: 'absolute',
    top: -2,
    right: -4,
    backgroundColor: Colors.dark.accent,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  cartBadgeText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    color: '#fff',
  },
  heroBanner: {
    marginHorizontal: 20,
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 24,
  },
  heroGradient: {
    paddingVertical: 28,
    paddingHorizontal: 24,
  },
  heroContent: {
    gap: 8,
  },
  heroImageWrap: {
    height: 180,
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroImageOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 20,
    gap: 6,
  },
  heroTag: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    color: 'rgba(255,255,255,0.7)',
    letterSpacing: 2,
  },
  heroTitle: {
    fontSize: 26,
    fontFamily: 'Inter_700Bold',
    color: '#fff',
    lineHeight: 32,
  },
  heroBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fff',
    alignSelf: 'flex-start',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 24,
    marginTop: 8,
  },
  heroBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: '#000',
  },
  dotsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    position: 'absolute',
    bottom: 0,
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
    width: 18,
  },
  section: {
    marginBottom: 32,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
    letterSpacing: -0.3,
  },
  saleTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  seeAll: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.accent,
  },
  categoriesScroll: {
    paddingHorizontal: 20,
    gap: 14,
  },
  categoryChip: {
    alignItems: 'center',
    gap: 6,
    width: 72,
  },
  categoryIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.dark.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryLabel: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.textSecondary,
    textAlign: 'center',
  },
  productScroll: {
    paddingHorizontal: 20,
  },
  skeletonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  modalTitle: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: {
    flex: 1,
  },
  modalCategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  modalCategoryIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.dark.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  modalCategoryName: {
    flex: 1,
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  subcategoriesWrap: {
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  subcategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingLeft: 74,
    paddingRight: 20,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  subcategoryName: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.textSecondary,
  },
});
