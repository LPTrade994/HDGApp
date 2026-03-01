import { useCallback, useState, useRef, useEffect, useMemo } from 'react';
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
import { useRecentlyViewed } from '@/contexts/RecentlyViewedContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const BANNER_WIDTH = SCREEN_WIDTH - 32;

const CATEGORIES_ICONS: Record<string, string> = {
  'ps5': 'logo-playstation',
  'ps4': 'logo-playstation',
  'xbox': 'logo-xbox',
  'switch': 'game-controller',
  'nintendo': 'game-controller',
  'pc': 'desktop',
  'informatica': 'laptop',
  'elettronica': 'flash',
  'accessori': 'headset',
  'controllers': 'game-controller-outline',
  'merchandising': 'gift',
  'trading': 'layers',
  'consoles': 'tv-outline',
  'telefonia': 'phone-portrait',
  'foto': 'camera',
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
  const { recentProducts } = useRecentlyViewed();
  const [headerSearch, setHeaderSearch] = useState('');
  const searchInputRef = useRef<TextInput>(null);
  const [searchBarVisible, setSearchBarVisible] = useState(false);

  const handleSearchSubmit = () => {
    const q = headerSearch.trim();
    if (q) {
      router.push({ pathname: '/(tabs)/search', params: { q } });
      setHeaderSearch('');
      searchInputRef.current?.blur();
    }
  };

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

  const backorderQuery = useQuery<any>({
    queryKey: ['/api/products?per_page=20&stock_status=onbackorder&orderby=date&order=desc'],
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
      backorderQuery.refetch(),
    ]);
    setRefreshing(false);
  }, []);

  const banners = appConfigQuery.data?.banners || [];
  const featuredCategories = appConfigQuery.data?.featured_categories || [];
  const allCategoriesRaw = categoriesQuery.data || [];
  const allCategories = allCategoriesRaw.filter((c: any) => c.parent === 0);
  const categories = featuredCategories.length > 0
    ? featuredCategories.map((fc: any) => {
        const wc = allCategoriesRaw.find((c: any) => c.id === fc.wc_category_id);
        return wc ? { ...wc, customIcon: fc.icon, customImage: fc.image_url, customName: fc.category_name } : null;
      }).filter(Boolean)
    : allCategories.slice(0, 8);

  const newProducts = newProductsQuery.data?.products || [];
  const saleProducts = saleProductsQuery.data?.products || [];
  const popularProducts = popularQuery.data?.products || [];

  const allBackorderProducts = backorderQuery.data?.products || [];
  const { preorderProducts, inArrivoProducts } = useMemo(() => {
    const now = Date.now();
    const preorder: any[] = [];
    const inArrivo: any[] = [];
    allBackorderProducts.forEach((p: any) => {
      const releaseDateMeta = (p.meta_data || []).find((m: any) => m.key === 'data_di_rilascio_iso8601');
      const releaseDate = releaseDateMeta?.value;
      if (releaseDate && new Date(releaseDate).getTime() > now) {
        preorder.push(p);
      } else {
        inArrivo.push(p);
      }
    });
    return { preorderProducts: preorder, inArrivoProducts: inArrivo };
  }, [allBackorderProducts]);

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
    } else if (banner.link_type === 'product_list') {
      router.push({ pathname: '/(tabs)/search', params: { productIds: banner.link_value, categoryName: banner.title || 'Prodotti' } });
    } else {
      router.push({ pathname: '/(tabs)/search', params: banner.link_value ? { sort: banner.link_value } : {} });
    }
  };

  const defaultBanners = [
    { id: 'default', title: 'SPEDIZIONE GRATUITA', subtitle: `Per ordini\noltre ${shippingThreshold} €`, button_text: 'Acquista ora' }
  ];
  const displayBanners = banners.length > 0 ? banners : defaultBanners;

  const renderCategoryItem = (cat: any) => {
    const hasImage = !!cat.customImage;
    const iconName = cat.customIcon || getCategoryIcon(cat.slug);
    const displayName = cat.customName || cat.name;

    return (
      <Pressable
        key={cat.id}
        style={styles.categoryChip}
        onPress={() => router.push({ pathname: '/(tabs)/search', params: { categoryId: String(cat.id), categoryName: cat.name } })}
      >
        <View style={[styles.categoryIconWrap, hasImage && styles.categoryIconWrapImage]}>
          {hasImage ? (
            <Image source={{ uri: cat.customImage }} style={styles.categoryImage} contentFit="contain" transition={200} />
          ) : (
            <Ionicons name={iconName as any} size={24} color={Colors.dark.accent} />
          )}
        </View>
        <Text style={styles.categoryLabel} numberOfLines={1}>{displayName}</Text>
      </Pressable>
    );
  };

  const renderProductSection = (
    title: string,
    products: any[],
    isLoading: boolean,
    onSeeAll: () => void,
    options?: {
      icon?: string;
      iconColor?: string;
      badge?: string;
      badgeColor?: string;
      subtitle?: string;
      gradientColors?: [string, string];
      borderAccent?: string;
    }
  ) => {
    if (!isLoading && products.length === 0) return null;
    const gradientColors = options?.gradientColors || ['rgba(255,255,255,0.03)', 'transparent'];
    const borderColor = options?.borderAccent || 'rgba(255,255,255,0.06)';
    return (
      <View style={styles.section}>
        <LinearGradient
          colors={gradientColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.sectionGradientBox, { borderColor }]}
        >
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleBlock}>
              <View style={styles.sectionTitleRow}>
                {options?.icon && (
                  <Ionicons name={options.icon as any} size={22} color={options.iconColor || Colors.dark.accent} />
                )}
                <Text style={styles.sectionTitle}>{title}</Text>
                {options?.badge && (
                  <View style={[styles.sectionBadge, options.badgeColor ? { backgroundColor: options.badgeColor } : null]}>
                    <Text style={styles.sectionBadgeText}>{options.badge}</Text>
                  </View>
                )}
              </View>
              {options?.subtitle && (
                <Text style={styles.sectionSubtitle}>{options.subtitle}</Text>
              )}
            </View>
            <Pressable onPress={onSeeAll} style={styles.seeAllBtn}>
              <Text style={styles.seeAll}>Mostra tutto</Text>
              <Ionicons name="chevron-forward" size={14} color={Colors.dark.textSecondary} />
            </Pressable>
          </View>
          <FlatList
            horizontal
            data={isLoading ? [] : products}
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => <ProductCard product={item} />}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.productScroll}
            ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
            ListEmptyComponent={
              isLoading ? (
                <View style={styles.skeletonRow}>
                  {Array.from({ length: 3 }).map((_, i) => <ProductCardSkeleton key={i} />)}
                </View>
              ) : null
            }
            scrollEnabled={!!products.length}
          />
        </LinearGradient>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={[styles.stickyHeader, { paddingTop: topPadding + 8 }]}>
        <View style={styles.stickyHeaderInner}>
          <View style={styles.stickyHeaderLeft}>
            <Animated.View style={[styles.logoLayer, { opacity: logoOpacity }]} pointerEvents={searchBarVisible ? 'none' : 'auto'}>
              <Image
                source={require('@/assets/images/logo.png')}
                style={styles.headerLogo}
                contentFit="contain"
                contentPosition="left"
              />
            </Animated.View>
            <Animated.View style={[styles.searchLayer, { opacity: searchBarOpacity }]} pointerEvents={searchBarVisible ? 'auto' : 'none'}>
              <View style={styles.searchBarBtn}>
                <Ionicons name="search" size={17} color={Colors.dark.textSecondary} />
                <TextInput
                  ref={searchInputRef}
                  style={styles.searchBarInput}
                  placeholder="Cerca prodotti..."
                  placeholderTextColor={Colors.dark.textTertiary}
                  value={headerSearch}
                  onChangeText={setHeaderSearch}
                  onSubmitEditing={handleSearchSubmit}
                  returnKeyType="search"
                  autoCorrect={false}
                  autoCapitalize="none"
                />
                {headerSearch.length > 0 && (
                  <Pressable onPress={() => setHeaderSearch('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={16} color={Colors.dark.textTertiary} />
                  </Pressable>
                )}
              </View>
            </Animated.View>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => router.push('/notifications')}
              style={styles.headerIconBtn}
            >
              <Ionicons name="notifications-outline" size={19} color={Colors.dark.textSecondary} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/(tabs)/cart')}
              style={styles.headerIconBtn}
            >
              <Ionicons name="cart-outline" size={19} color={Colors.dark.textSecondary} />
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
        contentContainerStyle={{ paddingBottom: 100, paddingTop: topPadding + 66 }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: false, listener: (e: any) => {
            const y = e.nativeEvent.contentOffset.y;
            setSearchBarVisible(y > HEADER_SCROLL_THRESHOLD * 0.5);
          }}
        )}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.dark.accent}
          />
        }
      >
        <View style={styles.shippingStrip}>
          <Ionicons name="car-outline" size={14} color={Colors.dark.accent} />
          <Text style={styles.shippingStripText}>
            Spedizione gratuita oltre <Text style={styles.shippingStripBold}>{shippingThreshold} €</Text>
          </Text>
        </View>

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
                      colors={['transparent', 'rgba(0,0,0,0.85)']}
                      style={styles.heroImageOverlay}
                    >
                      <Text style={styles.heroTag}>{banner.title}</Text>
                      {banner.subtitle ? <Text style={styles.heroSubtitle}>{banner.subtitle}</Text> : null}
                      <View style={styles.heroBtn}>
                        <Text style={styles.heroBtnText}>{banner.button_text || 'Scopri'}</Text>
                        <Ionicons name="arrow-forward" size={14} color="#000" />
                      </View>
                    </LinearGradient>
                  </View>
                ) : (
                  <LinearGradient
                    colors={[Colors.dark.accent, '#B71C1C', '#000']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.heroGradient}
                  >
                    <View style={styles.heroContent}>
                      <Text style={styles.heroTag}>{banner.title}</Text>
                      <Text style={styles.heroTitle}>{banner.subtitle}</Text>
                      <View style={styles.heroBtn}>
                        <Text style={styles.heroBtnText}>{banner.button_text || 'Scopri'}</Text>
                        <Ionicons name="arrow-forward" size={14} color="#000" />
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
          <LinearGradient
            colors={['rgba(255,255,255,0.05)', 'rgba(255,255,255,0.01)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.sectionGradientBox, { borderColor: 'rgba(255,255,255,0.08)' }]}
          >
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleBlock}>
                <Text style={styles.sectionTitle}>Categorie</Text>
              </View>
              <Pressable onPress={() => { setExpandedCategory(null); setShowCategoriesModal(true); }} style={styles.seeAllBtn}>
                <Text style={styles.seeAll}>Mostra tutto</Text>
                <Ionicons name="chevron-forward" size={14} color={Colors.dark.textSecondary} />
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoriesScroll}>
              {categoriesQuery.isLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <View key={i} style={styles.categoryChip}>
                    <View style={[styles.categoryIconWrap, { backgroundColor: Colors.dark.skeleton }]} />
                    <View style={{ width: 46, height: 10, borderRadius: 5, backgroundColor: Colors.dark.skeleton, marginTop: 2 }} />
                  </View>
                ))
              ) : (
                categories.map(renderCategoryItem)
              )}
            </ScrollView>
          </LinearGradient>
        </View>

        {renderProductSection(
          'Novità',
          newProducts,
          newProductsQuery.isLoading || refreshing,
          () => router.push({ pathname: '/(tabs)/search', params: { sort: 'date' } }),
          { badge: 'NEW', badgeColor: Colors.dark.accent, gradientColors: ['rgba(238,49,36,0.10)', 'rgba(238,49,36,0.02)'], borderAccent: 'rgba(238,49,36,0.15)' }
        )}

        {renderProductSection(
          'Offerte',
          saleProducts,
          saleProductsQuery.isLoading || refreshing,
          () => router.push({ pathname: '/(tabs)/search', params: { onSale: 'true' } }),
          { icon: 'flash', iconColor: '#FFB300', gradientColors: ['rgba(255,179,0,0.10)', 'rgba(255,152,0,0.02)'], borderAccent: 'rgba(255,179,0,0.15)' }
        )}

        {renderProductSection(
          'Pre-ordini',
          preorderProducts,
          backorderQuery.isLoading || refreshing,
          () => router.push({ pathname: '/(tabs)/search', params: { stockStatus: 'onbackorder' } }),
          { icon: 'calendar-outline', iconColor: '#B388FF', subtitle: 'Prenota ora, ricevi al lancio', gradientColors: ['rgba(149,117,255,0.10)', 'rgba(149,117,255,0.02)'], borderAccent: 'rgba(149,117,255,0.15)' }
        )}

        {renderProductSection(
          'In arrivo',
          inArrivoProducts,
          backorderQuery.isLoading || refreshing,
          () => router.push({ pathname: '/(tabs)/search', params: { stockStatus: 'onbackorder' } }),
          { icon: 'rocket-outline', iconColor: '#4A9EFF', subtitle: 'Prezzi speciali su ordini anticipati', gradientColors: ['rgba(74,158,255,0.10)', 'rgba(74,158,255,0.02)'], borderAccent: 'rgba(74,158,255,0.15)' }
        )}

        {renderProductSection(
          'Più venduti',
          popularProducts,
          popularQuery.isLoading || refreshing,
          () => router.push({ pathname: '/(tabs)/search', params: { sort: 'popularity' } }),
          { icon: 'trending-up', iconColor: '#34C759', gradientColors: ['rgba(52,199,89,0.10)', 'rgba(52,199,89,0.02)'], borderAccent: 'rgba(52,199,89,0.15)' }
        )}

        {recentProducts.length > 0 && (
          <View style={styles.section}>
            <LinearGradient
              colors={['rgba(255,255,255,0.05)', 'rgba(255,255,255,0.01)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.sectionGradientBox, { borderColor: 'rgba(255,255,255,0.08)' }]}
            >
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleBlock}>
                  <View style={styles.sectionTitleRow}>
                    <Ionicons name="time-outline" size={22} color={Colors.dark.textSecondary} />
                    <Text style={styles.sectionTitle}>Visti di recente</Text>
                  </View>
                </View>
              </View>
              <FlatList
                horizontal
                data={recentProducts}
                keyExtractor={(item) => String(item.id)}
                renderItem={({ item }) => <ProductCard product={item} />}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.productScroll}
                ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
                scrollEnabled={recentProducts.length > 0}
              />
            </LinearGradient>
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
              const fc = featuredCategories.find((f: any) => f.wc_category_id === cat.id);
              const catIcon = fc?.icon || getCategoryIcon(cat.slug);
              const catImage = fc?.image_url;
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
                    <View style={[styles.modalCategoryIcon, !!catImage && styles.modalCategoryIconImage]}>
                      {catImage ? (
                        <Image source={{ uri: catImage }} style={{ width: 24, height: 24 }} contentFit="contain" />
                      ) : (
                        <Ionicons name={catIcon as any} size={20} color={Colors.dark.accent} />
                      )}
                    </View>
                    <Text style={styles.modalCategoryName}>{cat.name}</Text>
                    <View style={styles.modalCategoryCount}>
                      <Text style={styles.modalCategoryCountText}>{cat.count}</Text>
                    </View>
                    {subcategories.length > 0 ? (
                      <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={16} color={Colors.dark.textTertiary} />
                    ) : (
                      <Ionicons name="chevron-forward" size={16} color={Colors.dark.textTertiary} />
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
                        <Text style={[styles.subcategoryName, { color: Colors.dark.accent }]}>Tutti in {cat.name}</Text>
                        <Ionicons name="chevron-forward" size={14} color={Colors.dark.accent} />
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
                          <View style={styles.subcategoryCount}>
                            <Text style={styles.subcategoryCountText}>{sub.count}</Text>
                          </View>
                          <Ionicons name="chevron-forward" size={14} color={Colors.dark.textTertiary} />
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
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  stickyHeaderInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 44,
  },
  stickyHeaderLeft: {
    flex: 1,
    marginRight: 10,
    height: 44,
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
    backgroundColor: '#111111',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 38,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  searchBarInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.text,
    padding: 0,
    margin: 0,
    height: 38,
  },
  headerLogo: {
    height: 40,
    width: 200,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#111111',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  cartBadge: {
    position: 'absolute',
    top: -3,
    right: -5,
    backgroundColor: Colors.dark.accent,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: Colors.dark.background,
  },
  cartBadgeText: {
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
    color: '#fff',
  },
  shippingStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: 'rgba(238, 49, 36, 0.06)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(238, 49, 36, 0.1)',
  },
  shippingStripText: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
  },
  shippingStripBold: {
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  heroBanner: {
    marginHorizontal: 16,
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 28,
  },
  heroGradient: {
    paddingVertical: 32,
    paddingHorizontal: 24,
    minHeight: 160,
    justifyContent: 'flex-end',
  },
  heroContent: {
    gap: 6,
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
    paddingBottom: 16,
    gap: 4,
  },
  heroTag: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
    color: 'rgba(255,255,255,0.85)',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  heroTitle: {
    fontSize: 24,
    fontFamily: 'Inter_700Bold',
    color: '#fff',
    lineHeight: 30,
  },
  heroSubtitle: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: 'rgba(255,255,255,0.75)',
    lineHeight: 20,
  },
  heroBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#fff',
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginTop: 8,
  },
  heroBtnText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    color: '#000',
  },
  dotsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 5,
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
    width: 20,
  },
  section: {
    marginBottom: 28,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  sectionTitleBlock: {
    flex: 1,
    marginRight: 12,
  },
  sectionTitle: {
    fontSize: 24,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
    letterSpacing: -0.5,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionSubtitle: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textSecondary,
    marginTop: 2,
  },
  sectionBadge: {
    backgroundColor: Colors.dark.accent,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  sectionBadgeText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    color: '#fff',
    letterSpacing: 0.5,
  },
  sectionGradientBox: {
    borderRadius: 16,
    borderWidth: 1,
    marginHorizontal: 12,
    paddingVertical: 18,
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 4,
  },
  seeAll: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.textSecondary,
  },
  categoriesScroll: {
    paddingHorizontal: 16,
    gap: 10,
  },
  categoryChip: {
    alignItems: 'center',
    gap: 6,
    width: 70,
  },
  categoryIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#111111',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  categoryIconWrapImage: {
    backgroundColor: '#0A0A0A',
    padding: 8,
  },
  categoryImage: {
    width: '100%',
    height: '100%',
  },
  categoryLabel: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.textSecondary,
    textAlign: 'center',
  },
  productScroll: {
    paddingHorizontal: 16,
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
    backgroundColor: 'rgba(255,255,255,0.08)',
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
    borderBottomColor: 'rgba(255,255,255,0.04)',
  },
  modalCategoryIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#111111',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  modalCategoryIconImage: {
    padding: 6,
  },
  modalCategoryName: {
    flex: 1,
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  modalCategoryCount: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    marginRight: 10,
  },
  modalCategoryCountText: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.textSecondary,
  },
  subcategoriesWrap: {
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  subcategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingLeft: 74,
    paddingRight: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.03)',
  },
  subcategoryName: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.textSecondary,
  },
  subcategoryCount: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    marginRight: 8,
  },
  subcategoryCountText: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
  },
});
