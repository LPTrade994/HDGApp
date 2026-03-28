import { useCallback, useState, useRef, useEffect, useMemo } from 'react';
import { StyleSheet, Text, View, ScrollView, FlatList, Pressable, RefreshControl, Platform, Dimensions, Modal, Animated, TextInput, Easing } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, Pattern, Rect, Circle } from 'react-native-svg';
import { ThemeColors } from '@/constants/colors';
import ProductCard from '@/components/ProductCard';
import SkeletonLoader, { ProductCardSkeleton, HomeBannerSkeleton, HomeCategoryRowSkeleton } from '@/components/SkeletonLoader';
import { getQueryFn } from '@/lib/query-client';
import { getCategoryIcon } from '@/lib/utils';
import { useCart } from '@/contexts/CartContext';
import { useRecentlyViewed } from '@/contexts/RecentlyViewedContext';
import { useTheme } from '@/contexts/ThemeContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const BANNER_WIDTH = SCREEN_WIDTH;

export default function HomeScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const [activeBanner, setActiveBanner] = useState(0);
  const [showCategoriesModal, setShowCategoriesModal] = useState(false);
  const [expandedCategory, setExpandedCategory] = useState<number | null>(null);
  const bannerScrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(new Animated.Value(0)).current;
  const [categoriesSticky, setCategoriesSticky] = useState(false);
  const categoriesYRef = useRef<number>(0);
  const [categorySearchText, setCategorySearchText] = useState('');
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const { itemCount } = useCart();
  const { recentProducts } = useRecentlyViewed();
  const [headerSearch, setHeaderSearch] = useState('');

  const recentCategoryIds = useMemo(() => {
    const catCounts = new Map<number, number>();
    for (const p of recentProducts.slice(0, 5)) {
      const cats = (p as any).categories as Array<{ id: number; name: string }> | undefined;
      if (Array.isArray(cats)) {
        cats.forEach((c) => {
          if (c?.id) catCounts.set(c.id, (catCounts.get(c.id) || 0) + 1);
        });
      }
    }
    if (catCounts.size === 0) return null;
    const sorted = Array.from(catCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id]) => id);
    return sorted;
  }, [recentProducts]);
  const searchInputRef = useRef<TextInput>(null);
  const [searchBarVisible, setSearchBarVisible] = useState(false);
  const marqueeAnim = useRef(new Animated.Value(0)).current;
  const marqueeContentWidthRef = useRef(0);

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

  const recommendedQuery = useQuery<any>({
    queryKey: [`/api/products?per_page=12&categories=${recentCategoryIds ? recentCategoryIds.join(',') : '0'}&orderby=popularity&order=desc`],
    queryFn: getQueryFn({ on401: 'throw' }),
    enabled: !!recentCategoryIds && recentCategoryIds.length > 0,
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
      ...(recentCategoryIds ? [recommendedQuery.refetch()] : []),
    ]);
    setRefreshing(false);
  }, [recentCategoryIds]);

  const DEFAULT_HOME_BLOCKS: any[] = [
    { key: 'hero', type: 'hero', label: 'Hero Banner', visible: true, core: true, config: {} },
    { key: 'shipping_strip', type: 'shipping_strip', label: 'Barra Spedizione', visible: true, core: true, config: {} },
    { key: 'usp_strip', type: 'usp_strip', label: 'Proposte di Valore', visible: true, core: true, config: {
      items: [
        { icon: 'flash-outline', color: '#FFB300', title: 'Spedizione Rapida', sub: 'Consegna in 24/48h' },
        { icon: 'refresh-circle-outline', color: '#34C759', title: 'Reso Gratuito', sub: 'Entro 30 giorni' },
        { icon: 'shield-checkmark-outline', color: '#4A9EFF', title: 'Pagamenti Sicuri', sub: 'Stripe, PayPal & altro' },
      ]
    }},
    { key: 'category_pills', type: 'category_pills', label: 'Categorie', visible: true, core: true, config: {} },
    { key: 'macro_grid', type: 'macro_grid', label: 'Griglia Macro-Categorie', visible: true, core: true, config: {
      tiles: [
        { key: 'console', label: 'Console', icon: 'game-controller-outline', color: '#EE3124', category_key: 'console' },
        { key: 'accessori', label: 'Accessori', icon: 'headset-outline', color: '#4A9EFF', category_key: 'accessori' },
        { key: 'merchandising', label: 'Merch', icon: 'gift-outline', color: '#34C759', category_key: 'merchandising' },
        { key: 'usato', label: 'Usato', icon: 'swap-horizontal-outline', color: '#FFB300', category_key: 'usato' },
      ]
    }},
    { key: 'brand_marquee', type: 'brand_marquee', label: 'Brand Marquee', visible: true, core: true, config: {} },
    { key: 'new', type: 'product_carousel', label: 'Novità', visible: true, core: true, config: { carousel_key: 'new' } },
    { key: 'featured_collection', type: 'featured_collection', label: 'Collezione in Evidenza', visible: true, core: true, config: {
      badge: 'SELEZIONE DEL MESE',
      title: 'Gioca al Massimo Livello',
      subtitle: 'Console, accessori e giochi premium',
      cta_text: 'Esplora ora',
      link_type: 'sale',
      link_value: '',
    }},
    { key: 'offers', type: 'product_carousel', label: 'Offerte', visible: true, core: true, config: { carousel_key: 'offers' } },
    { key: 'flash_offer', type: 'flash_offer', label: 'Banner Offerta Flash', visible: true, core: true, config: {
      title: 'Sconti Esclusivi',
      subtitle: 'Prezzi tagliati su centinaia di titoli',
      cta_text: 'Vedi tutte le offerte',
      link_type: 'sale',
      link_value: '',
    }},
    { key: 'preorder', type: 'product_carousel', label: 'Pre-ordini', visible: true, core: true, config: { carousel_key: 'preorder' } },
    { key: 'incoming', type: 'product_carousel', label: 'In arrivo', visible: true, core: true, config: { carousel_key: 'incoming' } },
    { key: 'mini_product_grid', type: 'mini_product_grid', label: 'Mini Griglia Prodotti', visible: true, core: true, config: {} },
    { key: 'popular', type: 'product_carousel', label: 'Più Venduti', visible: true, core: true, config: { carousel_key: 'popular' } },
    { key: 'recommended', type: 'product_carousel', label: 'Consigliati per te', visible: true, core: true, config: { carousel_key: 'recommended' } },
    { key: 'recent', type: 'product_carousel', label: 'Visti di Recente', visible: true, core: true, config: { carousel_key: 'recent' } },
  ];

  const homeBlocks: any[] = useMemo(() => {
    const hb = appConfigQuery.data?.home_blocks;
    if (Array.isArray(hb) && hb.length > 0) return hb;
    const hs = appConfigQuery.data?.home_sections;
    if (Array.isArray(hs) && hs.length > 0) {
      const sectionMap = new Map(hs.map((s: any) => [s.key, s]));
      return DEFAULT_HOME_BLOCKS.map((block: any) => {
        if (block.type !== 'product_carousel') return block;
        const section = sectionMap.get(block.key);
        return section ? { ...block, visible: section.visible } : block;
      });
    }
    return DEFAULT_HOME_BLOCKS;
  }, [appConfigQuery.data]);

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

  const recommendedRaw = recommendedQuery.data?.products || [];

  const { dedupedNew, dedupedSale, dedupedPreorder, dedupedInArrivo, dedupedPopular, dedupedRecommended, miniGridProducts } = useMemo(() => {
    const seenIds = new Set<number>();

    const popInStock = popularProducts.filter((p: any) => p.stock_status !== 'outofstock');
    const miniGrid = popInStock.slice(0, 4);
    const miniGridIds = new Set(miniGrid.map((p: any) => p.id));

    let dNew = [...newProducts];
    let dSale = [...saleProducts];
    let dPreorder = [...preorderProducts];
    let dInArrivo = [...inArrivoProducts];
    let dPop = popInStock.filter((p: any) => !miniGridIds.has(p.id));
    let dRec = [...recommendedRaw];

    for (const block of homeBlocks) {
      if (!block.visible) continue;
      if (block.type !== 'product_carousel') continue;
      switch (block.key) {
        case 'new':
          dNew = dNew.filter((p: any) => !seenIds.has(p.id));
          dNew.forEach((p: any) => seenIds.add(p.id));
          break;
        case 'offers':
          dSale = dSale.filter((p: any) => !seenIds.has(p.id));
          dSale.forEach((p: any) => seenIds.add(p.id));
          break;
        case 'preorder':
          dPreorder = dPreorder.filter((p: any) => !seenIds.has(p.id));
          dPreorder.forEach((p: any) => seenIds.add(p.id));
          break;
        case 'incoming':
          dInArrivo = dInArrivo.filter((p: any) => !seenIds.has(p.id));
          dInArrivo.forEach((p: any) => seenIds.add(p.id));
          break;
        case 'popular':
          dPop = dPop.filter((p: any) => !seenIds.has(p.id));
          dPop.forEach((p: any) => seenIds.add(p.id));
          break;
        case 'recommended':
          dRec = dRec.filter((p: any) => !seenIds.has(p.id));
          dRec.forEach((p: any) => seenIds.add(p.id));
          break;
      }
    }

    return {
      dedupedNew: dNew,
      dedupedSale: dSale,
      dedupedPreorder: dPreorder,
      dedupedInArrivo: dInArrivo,
      dedupedPopular: dPop,
      dedupedRecommended: dRec,
      miniGridProducts: miniGrid,
    };
  }, [newProducts, saleProducts, preorderProducts, inArrivoProducts, popularProducts, recommendedRaw, homeBlocks]);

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

  const marqueeLoopRef = useRef<ReturnType<typeof Animated.loop> | null>(null);

  useEffect(() => {
    return () => {
      marqueeLoopRef.current?.stop();
    };
  }, []);

  const startMarquee = useCallback((width: number) => {
    if (width <= 0) return;
    marqueeLoopRef.current?.stop();
    marqueeAnim.setValue(0);
    marqueeLoopRef.current = Animated.loop(
      Animated.timing(marqueeAnim, {
        toValue: -width,
        duration: 20000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    marqueeLoopRef.current.start();
  }, [marqueeAnim]);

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

  const MARQUEE_TEXT = 'HDGaming.it  ·  Videogiochi & Console  ·  Spedizione Rapida  ·  Prezzi Competitivi  ·  Pre-ordini Garantiti  ·  Reso Gratuito 30gg  ·  Assistenza Dedicata  ·  ';

  const renderUSPStrip = (cfg?: any) => {
    const items = (cfg?.items && Array.isArray(cfg.items) && cfg.items.length > 0) ? cfg.items : [
      { icon: 'flash-outline', color: '#FFB300', title: 'Spedizione Rapida', sub: 'Consegna in 24/48h' },
      { icon: 'refresh-circle-outline', color: '#34C759', title: 'Reso Gratuito', sub: 'Entro 30 giorni' },
      { icon: 'shield-checkmark-outline', color: '#4A9EFF', title: 'Pagamenti Sicuri', sub: 'Stripe, PayPal & altro' },
    ];
    return (
      <View style={styles.uspStrip}>
        {(items as any[]).map((item: any, i: number) => (
          <View key={i} style={[styles.uspCard, i < items.length - 1 && styles.uspCardBorder]}>
            <View style={[styles.uspIconWrap, { backgroundColor: `${item.color}18` }]}>
              <Ionicons name={item.icon as any} size={20} color={item.color} />
            </View>
            <View style={styles.uspTextWrap}>
              <Text style={styles.uspTitle} numberOfLines={1}>{item.title}</Text>
              <Text style={styles.uspSub} numberOfLines={1}>{item.sub}</Text>
            </View>
          </View>
        ))}
      </View>
    );
  };

  const renderFeaturedCollectionCard = (cfg?: any) => {
    const badge = cfg?.badge || 'SELEZIONE DEL MESE';
    const title = cfg?.title || 'Gioca al\nMassimo Livello';
    const subtitle = cfg?.subtitle || 'Console, accessori e giochi premium';
    const ctaText = cfg?.cta_text || 'Esplora ora';
    const linkType = cfg?.link_type || 'sale';
    const linkValue = cfg?.link_value || '';
    const handlePress = () => {
      if (linkType === 'category' && linkValue) {
        router.push({ pathname: '/(tabs)/search', params: { categoryId: linkValue } });
      } else if (linkType === 'product' && linkValue) {
        router.push({ pathname: '/product/[id]', params: { id: linkValue } });
      } else {
        router.push({ pathname: '/(tabs)/search', params: { onSale: 'true' } });
      }
    };
    return (
    <Pressable
      style={({ pressed }) => [styles.featuredCard, pressed && { opacity: 0.88 }]}
      onPress={handlePress}
    >
      <View style={styles.featuredCardBg}>
        <Svg style={StyleSheet.absoluteFillObject as any} width="100%" height="100%">
          <Defs>
            <Pattern id="dots" x="0" y="0" width="24" height="24" patternUnits="userSpaceOnUse">
              <Circle cx="12" cy="12" r="1.2" fill="rgba(238,49,36,0.18)" />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="#0A0000" />
          <Rect width="100%" height="100%" fill="url(#dots)" />
        </Svg>
        <LinearGradient
          colors={['rgba(26,0,0,0.55)', 'rgba(0,0,0,0.92)', 'rgba(0,0,0,0.97)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFillObject as any}
        />
        <View style={styles.featuredCardAccentBar} />
        <View style={styles.featuredCardInner}>
          <View style={styles.featuredCardContent}>
            <View style={styles.featuredCardBadge}>
              <Ionicons name="game-controller-outline" size={11} color="#EE3124" />
              <Text style={styles.featuredCardBadgeText}>{badge}</Text>
            </View>
            <Text style={styles.featuredCardTitle}>{title}</Text>
            <Text style={styles.featuredCardSub}>{subtitle}</Text>
            <View style={styles.featuredCardCTA}>
              <Text style={styles.featuredCardCTAText}>{ctaText}</Text>
              <Ionicons name="arrow-forward" size={13} color="#000" />
            </View>
          </View>
          <View style={styles.featuredCardDecor}>
            <View style={styles.featuredCardCircle1} />
            <View style={styles.featuredCardCircle2} />
            <Ionicons name="game-controller" size={72} color="rgba(238,49,36,0.14)" style={styles.featuredCardIcon} />
          </View>
        </View>
      </View>
    </Pressable>
    );
  };

  const renderBrandMarquee = () => (
    <View style={styles.marqueeContainer}>
      <View style={styles.marqueeInner}>
        <Animated.View style={[styles.marqueeTrack, { transform: [{ translateX: marqueeAnim }] }]}>
          <Text
            style={styles.marqueeText}
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width;
              if (w > 0 && marqueeContentWidthRef.current !== w) {
                marqueeContentWidthRef.current = w;
                startMarquee(w);
              }
            }}
          >
            {MARQUEE_TEXT}
          </Text>
          <Text style={styles.marqueeText}>{MARQUEE_TEXT}</Text>
          <Text style={styles.marqueeText}>{MARQUEE_TEXT}</Text>
        </Animated.View>
      </View>
    </View>
  );

  const renderCategoryItem = (cat: any) => {
    const hasImage = !!cat.customImage;
    const iconName = cat.customIcon || getCategoryIcon(cat.slug);
    const displayName = cat.customName || cat.name;

    return (
      <Pressable
        key={cat.id}
        style={({ pressed }) => [styles.categoryPill, pressed && styles.categoryPillPressed]}
        onPress={() => router.push({ pathname: '/(tabs)/search', params: { categoryId: String(cat.id), categoryName: cat.name } })}
      >
        {hasImage ? (
          <Image source={{ uri: cat.customImage }} style={styles.categoryPillImage} contentFit="contain" transition={300} placeholder={{ blurhash: 'LKO2?U%2Tw=w]~RBVZRi};RPxuwH' }} />
        ) : (
          <Ionicons name={iconName as any} size={15} color={colors.accent} />
        )}
        <Text style={styles.categoryPillText} numberOfLines={1}>{displayName}</Text>
      </Pressable>
    );
  };

  const renderMacroGrid = (cfg?: any) => {
    const tileW = (SCREEN_WIDTH - 16 * 2 - 10) / 2;
    const DEFAULT_TILES = [
      { key: 'console', label: 'Console', icon: 'game-controller-outline', color: '#EE3124', category_key: 'console' },
      { key: 'accessori', label: 'Accessori', icon: 'headset-outline', color: '#4A9EFF', category_key: 'accessori' },
      { key: 'merchandising', label: 'Merch', icon: 'gift-outline', color: '#34C759', category_key: 'merchandising' },
      { key: 'usato', label: 'Usato', icon: 'swap-horizontal-outline', color: '#FFB300', category_key: 'usato' },
    ];
    const tiles = (cfg?.tiles && Array.isArray(cfg.tiles) && cfg.tiles.length > 0) ? cfg.tiles : DEFAULT_TILES;
    return (
      <View style={styles.macroGridSection}>
        <View style={styles.macroGridRow}>
          {tiles.map((item: any) => {
            const itemColor: string = item.color || '#EE3124';
            const bgColor = isDark ? `${itemColor}24` : `${itemColor}1A`;
            const searchKey = item.category_key || item.key;
            const found = allCategoriesRaw.find((c: any) =>
              c.slug?.toLowerCase().includes(searchKey) ||
              c.name?.toLowerCase().includes(searchKey === 'usato' ? 'usato' : searchKey === 'merchandising' ? 'merch' : searchKey)
            );
            return (
              <Pressable
                key={item.key}
                style={({ pressed }) => [styles.macroTile, { width: tileW, backgroundColor: bgColor }, pressed && { opacity: 0.78 }]}
                onPress={() => {
                  if (found) {
                    router.push({ pathname: '/(tabs)/search', params: { categoryId: String(found.id), categoryName: found.name } });
                  } else {
                    router.push({ pathname: '/(tabs)/search', params: { q: item.label } });
                  }
                }}
              >
                <View style={[styles.macroTileIconWrap, { backgroundColor: `${itemColor}22` }]}>
                  <Ionicons name={item.icon as any} size={26} color={itemColor} />
                </View>
                <Text style={styles.macroTileLabel}>{item.label}</Text>
                <Ionicons name="chevron-forward" size={14} color={colors.textTertiary} style={{ alignSelf: 'flex-end' }} />
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  };

  const renderFlashOfferBanner = (cfg?: any) => {
    const resolvedCfg = cfg || appConfigQuery.data?.settings?.flash_offer_section;
    if (resolvedCfg?.enabled === false) return null;
    const title = resolvedCfg?.title || 'Sconti Esclusivi';
    const subtitle = resolvedCfg?.subtitle || 'Prezzi tagliati su centinaia di titoli';
    const ctaText = resolvedCfg?.cta_text || 'Vedi tutte le offerte';
    const linkType: string = resolvedCfg?.link_type || 'sale';
    const linkValue: string = resolvedCfg?.link_value || '';
    const handlePress = () => {
      if (linkType === 'category' && linkValue) {
        router.push({ pathname: '/(tabs)/search', params: { categoryId: linkValue } });
      } else if (linkType === 'url' && linkValue) {
        router.push({ pathname: '/(tabs)/search', params: { q: linkValue } });
      } else {
        router.push({ pathname: '/(tabs)/search', params: { onSale: 'true' } });
      }
    };
    return (
      <Pressable
        style={({ pressed }) => [styles.flashBanner, pressed && { opacity: 0.88 }]}
        onPress={handlePress}
      >
        <LinearGradient
          colors={['#FF8C00', '#FF5E00', '#CC3A00']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.flashBannerGradient}
        >
          <View style={styles.flashBannerLeft}>
            <View style={styles.flashBannerBadge}>
              <Ionicons name="flash" size={12} color="#FF5E00" />
              <Text style={styles.flashBannerBadgeText}>OFFERTA FLASH</Text>
            </View>
            <Text style={styles.flashBannerTitle}>{title}</Text>
            <Text style={styles.flashBannerSub}>{subtitle}</Text>
            <View style={styles.flashBannerCTA}>
              <Text style={styles.flashBannerCTAText}>{ctaText}</Text>
              <Ionicons name="arrow-forward" size={12} color="#FF5E00" />
            </View>
          </View>
          <View style={styles.flashBannerDecor}>
            <View style={styles.flashBannerCircle1} />
            <View style={styles.flashBannerCircle2} />
            <Ionicons name="pricetag" size={64} color="rgba(255,255,255,0.12)" style={{ position: 'absolute', right: 8 }} />
          </View>
        </LinearGradient>
      </Pressable>
    );
  };

  const renderMiniProductGrid = () => {
    if (!miniGridProducts || miniGridProducts.length === 0) return null;
    const products = miniGridProducts.slice(0, 4);
    const tileW = (SCREEN_WIDTH - 16 * 2 - 10) / 2;
    return (
      <View style={styles.miniGridSection}>
        <View style={styles.miniGridHeader}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="trophy-outline" size={20} color="#FFB300" />
            <Text style={styles.sectionTitle}>I Più Venduti</Text>
          </View>
          <Pressable onPress={() => router.push({ pathname: '/(tabs)/search', params: { sort: 'popularity' } })} style={styles.seeAllBtn}>
            <Text style={styles.seeAll}>Mostra tutto</Text>
            <Ionicons name="chevron-forward" size={14} color={colors.textSecondary} />
          </Pressable>
        </View>
        <View style={styles.miniGridContainer}>
          {products.map((p: any) => {
            const imageUrl = p.images?.[0]?.src || '';
            const price = parseFloat(p.sale_price || p.price || '0');
            const regularPrice = parseFloat(p.regular_price || '0');
            const discount = regularPrice > 0 && p.on_sale ? Math.round((1 - price / regularPrice) * 100) : 0;
            return (
              <Pressable
                key={p.id}
                style={({ pressed }) => [styles.miniGridTile, { width: tileW }, pressed && { opacity: 0.82 }]}
                onPress={() => router.push({ pathname: '/product/[id]', params: { id: String(p.id) } })}
              >
                <View style={styles.miniGridImageWrap}>
                  {imageUrl ? (
                    <Image source={{ uri: imageUrl }} style={styles.miniGridImage} contentFit="contain" transition={250} placeholder={{ blurhash: 'LKO2?U%2Tw=w]~RBVZRi};RPxuwH' }} />
                  ) : (
                    <Ionicons name="image-outline" size={28} color={colors.textTertiary} />
                  )}
                  {discount > 0 && (
                    <View style={styles.miniGridBadge}>
                      <Text style={styles.miniGridBadgeText}>-{discount}%</Text>
                    </View>
                  )}
                </View>
                <View style={styles.miniGridInfo}>
                  <Text style={styles.miniGridName} numberOfLines={2}>{p.name}</Text>
                  <Text style={[styles.miniGridPrice, p.on_sale && { color: colors.accent }]}>{price.toFixed(2)} €</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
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
    const gradientColors = options?.gradientColors || [isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.01)', 'transparent'];
    const borderColor = options?.borderAccent || (isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)');
    return (
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleBlock}>
            <View style={styles.sectionTitleRow}>
              {options?.icon && (
                <Ionicons name={options.icon as any} size={24} color={options.iconColor || colors.accent} />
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
            <Ionicons name="chevron-forward" size={14} color={colors.textSecondary} />
          </Pressable>
        </View>
        <LinearGradient
          colors={gradientColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.sectionGradientBox, { borderColor }]}
        >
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

  const renderSectionByKey = (key: string) => {
    switch (key) {
      case 'new':
        return renderProductSection(
          'Novità', dedupedNew, newProductsQuery.isLoading || refreshing,
          () => router.push({ pathname: '/(tabs)/search', params: { sort: 'date' } }),
          { badge: 'NEW', badgeColor: colors.accent, gradientColors: isDark ? ['rgba(238,49,36,0.22)', 'rgba(238,49,36,0.05)'] : ['rgba(204,0,0,0.12)', 'rgba(204,0,0,0.03)'], borderAccent: isDark ? 'rgba(238,49,36,0.35)' : 'rgba(204,0,0,0.25)' }
        );
      case 'offers':
        return renderProductSection(
          'Offerte', dedupedSale, saleProductsQuery.isLoading || refreshing,
          () => router.push({ pathname: '/(tabs)/search', params: { onSale: 'true' } }),
          { icon: 'flash', iconColor: '#FFB300', gradientColors: ['rgba(255,179,0,0.22)', 'rgba(255,152,0,0.05)'], borderAccent: 'rgba(255,179,0,0.35)' }
        );
      case 'preorder':
        return renderProductSection(
          'Pre-ordini', dedupedPreorder, backorderQuery.isLoading || refreshing,
          () => router.push({ pathname: '/(tabs)/search', params: { stockStatus: 'onbackorder' } }),
          { icon: 'calendar-outline', iconColor: '#B388FF', subtitle: 'Prenota ora, ricevi al lancio', gradientColors: ['rgba(149,117,255,0.22)', 'rgba(149,117,255,0.05)'], borderAccent: 'rgba(149,117,255,0.35)' }
        );
      case 'incoming':
        return renderProductSection(
          'In arrivo', dedupedInArrivo, backorderQuery.isLoading || refreshing,
          () => router.push({ pathname: '/(tabs)/search', params: { stockStatus: 'onbackorder' } }),
          { icon: 'rocket-outline', iconColor: '#4A9EFF', subtitle: 'Prezzi speciali su ordini anticipati', gradientColors: ['rgba(74,158,255,0.22)', 'rgba(74,158,255,0.05)'], borderAccent: 'rgba(74,158,255,0.35)' }
        );
      case 'popular':
        return renderProductSection(
          'Più venduti', dedupedPopular, popularQuery.isLoading || refreshing,
          () => router.push({ pathname: '/(tabs)/search', params: { sort: 'popularity' } }),
          { icon: 'trending-up', iconColor: '#34C759', gradientColors: ['rgba(52,199,89,0.22)', 'rgba(52,199,89,0.05)'], borderAccent: 'rgba(52,199,89,0.35)' }
        );
      case 'recommended':
        if (!recentCategoryIds || (!recommendedQuery.isLoading && dedupedRecommended.length === 0)) return null;
        return renderProductSection(
          'Consigliati per te', dedupedRecommended, recommendedQuery.isLoading || refreshing,
          () => router.push({ pathname: '/(tabs)/search', params: { sort: 'popularity' } }),
          { icon: 'sparkles-outline', iconColor: '#A78BFF', subtitle: 'Basato sui tuoi interessi', gradientColors: ['rgba(167,139,255,0.22)', 'rgba(167,139,255,0.05)'], borderAccent: 'rgba(167,139,255,0.35)' }
        );
      case 'recent':
        if (recentProducts.length === 0) return null;
        return (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleBlock}>
                <View style={styles.sectionTitleRow}>
                  <Ionicons name="time-outline" size={24} color={colors.textSecondary} />
                  <Text style={styles.sectionTitle}>Visti di recente</Text>
                </View>
              </View>
            </View>
            <LinearGradient
              colors={isDark ? ['rgba(255,255,255,0.12)', 'rgba(255,255,255,0.03)'] : ['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.01)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.sectionGradientBox, { borderColor: isDark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.12)' }]}
            >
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
        );
      default:
        return null;
    }
  };

  const renderCustomPromoCard = (cfg: any) => {
    if (!cfg) return null;
    const promoTitle = cfg.title || 'Promo Speciale';
    const promoSubtitle = cfg.subtitle || '';
    const promoCta = cfg.cta_text || 'Scopri';
    const promoLinkType: string = cfg.link_type || 'sale';
    const promoLinkValue: string = cfg.link_value || '';
    const gradStart: string = cfg.gradient_start || '#EE3124';
    const gradEnd: string = cfg.gradient_end || '#CC0000';
    const handlePromoPress = () => {
      if (promoLinkType === 'category' && promoLinkValue) {
        router.push({ pathname: '/(tabs)/search', params: { categoryId: promoLinkValue } });
      } else if (promoLinkType === 'product' && promoLinkValue) {
        router.push({ pathname: '/product/[id]', params: { id: promoLinkValue } });
      } else {
        router.push({ pathname: '/(tabs)/search', params: { onSale: 'true' } });
      }
    };
    return (
      <Pressable
        style={({ pressed }) => [styles.flashBanner, pressed && { opacity: 0.88 }]}
        onPress={handlePromoPress}
      >
        <LinearGradient
          colors={[gradStart, gradEnd]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.flashBannerGradient}
        >
          <View style={styles.flashBannerLeft}>
            <Text style={styles.flashBannerTitle}>{promoTitle}</Text>
            {!!promoSubtitle && <Text style={styles.flashBannerSub}>{promoSubtitle}</Text>}
            <View style={styles.flashBannerCTA}>
              <Text style={styles.flashBannerCTAText}>{promoCta}</Text>
              <Ionicons name="arrow-forward" size={12} color="rgba(255,255,255,0.7)" />
            </View>
          </View>
          <View style={styles.flashBannerDecor}>
            <View style={styles.flashBannerCircle1} />
            <View style={styles.flashBannerCircle2} />
            <Ionicons name="star" size={64} color="rgba(255,255,255,0.10)" style={{ position: 'absolute', right: 8 }} />
          </View>
        </LinearGradient>
      </Pressable>
    );
  };

  const renderHeroSection = () => (
    <View style={styles.heroBanner}>
      {appConfigQuery.isLoading ? (
        <HomeBannerSkeleton />
      ) : (
        <>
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
                    <Image source={{ uri: banner.image_url }} style={styles.heroImage} contentFit="cover" placeholder={{ blurhash: 'LKO2?U%2Tw=w]~RBVZRi};RPxuwH' }} />
                    <LinearGradient
                      colors={['transparent', 'rgba(0,0,0,0.90)']}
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
                    colors={[colors.accent, colors.accentDark, '#000']}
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
          {displayBanners.length === 1 && (
            <View pointerEvents="none" style={styles.heroBadgeOverlay}>
              <View style={styles.heroBadge}>
                <Ionicons name={displayBanners[0]?.link_type === 'sale' ? 'flash' : 'star'} size={11} color="#fff" />
                <Text style={styles.heroBadgeText}>
                  {displayBanners[0]?.badge_text || (displayBanners[0]?.link_type === 'sale' ? 'Promo Flash' : 'Release del giorno')}
                </Text>
              </View>
            </View>
          )}
          {displayBanners.length > 1 && (
            <View style={styles.dotsContainer}>
              {displayBanners.map((_: any, i: number) => (
                <View key={i} style={[styles.dot, activeBanner === i && styles.dotActive]} />
              ))}
            </View>
          )}
        </>
      )}
    </View>
  );

  const renderShippingStrip = (cfg?: any) => {
    const stripText = cfg?.text || 'Spedizione gratuita oltre';
    return (
      <View style={styles.shippingStrip}>
        <Ionicons name="car-outline" size={14} color={colors.accent} />
        <Text style={styles.shippingStripText}>
          {stripText} <Text style={styles.shippingStripBold}>{shippingThreshold} €</Text>
        </Text>
      </View>
    );
  };

  const renderCategoryPills = () => (
    <View
      style={styles.categoriesSection}
      onLayout={(e) => { categoriesYRef.current = e.nativeEvent.layout.y; }}
    >
      <View style={styles.categoriesSectionHeader}>
        <Text style={styles.sectionTitle}>Categorie</Text>
        <Pressable onPress={() => { setExpandedCategory(null); setShowCategoriesModal(true); }} style={styles.seeAllBtn}>
          <Text style={styles.seeAll}>Mostra tutto</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.textSecondary} />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoriesScroll}>
        {categoriesQuery.isLoading ? (
          Array.from({ length: 7 }).map((_, i) => (
            <SkeletonLoader key={i} width={70 + (i % 3) * 20} height={38} borderRadius={20} />
          ))
        ) : (
          categories.map(renderCategoryItem)
        )}
      </ScrollView>
    </View>
  );

  const renderHomeBlock = (block: any) => {
    switch (block.type) {
      case 'hero': return renderHeroSection();
      case 'shipping_strip': return renderShippingStrip(block.config);
      case 'usp_strip': return renderUSPStrip(block.config);
      case 'category_pills': return renderCategoryPills();
      case 'macro_grid': return renderMacroGrid(block.config);
      case 'brand_marquee': return renderBrandMarquee();
      case 'product_carousel': return renderSectionByKey(block.key);
      case 'flash_offer': return renderFlashOfferBanner(block.config);
      case 'mini_product_grid': return renderMiniProductGrid();
      case 'featured_collection': return renderFeaturedCollectionCard(block.config);
      case 'custom_promo': return renderCustomPromoCard(block.config);
      default: return null;
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.stickyHeader, { paddingTop: topPadding + 8 }]}>
        <View style={styles.stickyHeaderInner}>
          <View style={styles.stickyHeaderLeft}>
            <Animated.View style={[styles.logoLayer, { opacity: logoOpacity }]} pointerEvents={searchBarVisible ? 'none' : 'auto'}>
              <Image
                source={isDark ? require('@/assets/images/logo.png') : require('@/assets/images/logo-light.png')}
                style={styles.headerLogo}
                contentFit="contain"
                contentPosition="left"
              />
            </Animated.View>
            <Animated.View style={[styles.searchLayer, { opacity: searchBarOpacity }]} pointerEvents={searchBarVisible ? 'auto' : 'none'}>
              <View style={styles.searchBarBtn}>
                <Ionicons name="search" size={17} color={colors.textSecondary} />
                <TextInput
                  ref={searchInputRef}
                  style={styles.searchBarInput}
                  placeholder="Cerca prodotti..."
                  placeholderTextColor={colors.textTertiary}
                  value={headerSearch}
                  onChangeText={setHeaderSearch}
                  onSubmitEditing={handleSearchSubmit}
                  returnKeyType="search"
                  autoCorrect={false}
                  autoCapitalize="none"
                />
                {headerSearch.length > 0 && (
                  <Pressable onPress={() => setHeaderSearch('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={16} color={colors.textTertiary} />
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
              <Ionicons name="notifications-outline" size={19} color={colors.textSecondary} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/(tabs)/cart')}
              style={styles.headerIconBtn}
            >
              <Ionicons name="cart-outline" size={19} color={colors.textSecondary} />
              {itemCount > 0 && (
                <View style={styles.cartBadge}>
                  <Text style={styles.cartBadgeText}>{itemCount > 99 ? '99+' : itemCount}</Text>
                </View>
              )}
            </Pressable>
          </View>
        </View>
      </View>

      {categoriesSticky && categories.length > 0 && (
        <View style={[styles.stickyCategoriesBar, { top: topPadding + 60 }]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoriesScroll}
            keyboardShouldPersistTaps="handled"
          >
            {categories.map(renderCategoryItem)}
          </ScrollView>
        </View>
      )}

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
            const headerH = topPadding + 60;
            if (categoriesYRef.current > 0) {
              setCategoriesSticky(y >= categoriesYRef.current - headerH);
            }
          }}
        )}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
          />
        }
      >
        {homeBlocks.map((block: any) =>
          block.visible ? (
            <View key={block.key}>
              {renderHomeBlock(block)}
            </View>
          ) : null
        )}
      </Animated.ScrollView>

      <Modal
        visible={showCategoriesModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => { setShowCategoriesModal(false); setCategorySearchText(''); }}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHandleBar}>
            <View style={styles.modalHandle} />
          </View>
          <View style={styles.modalHeader}>
            <View style={styles.modalTitleBlock}>
              <Text style={styles.modalTitle}>Tutte le categorie</Text>
              <Text style={styles.modalSubtitle}>{allCategories.length} categorie disponibili</Text>
            </View>
            <Pressable
              onPress={() => { setShowCategoriesModal(false); setCategorySearchText(''); }}
              style={styles.modalCloseBtn}
            >
              <Ionicons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>
          <View style={styles.modalSearchRow}>
            <Ionicons name="search" size={16} color={colors.textTertiary} />
            <TextInput
              style={styles.modalSearchInput}
              placeholder="Cerca categorie..."
              placeholderTextColor={colors.textTertiary}
              value={categorySearchText}
              onChangeText={setCategorySearchText}
              autoCorrect={false}
              autoCapitalize="none"
            />
            {categorySearchText.length > 0 && (
              <Pressable onPress={() => setCategorySearchText('')} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={colors.textTertiary} />
              </Pressable>
            )}
          </View>
          <ScrollView
            style={styles.modalScroll}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 48, paddingTop: 8 }}
            keyboardShouldPersistTaps="handled"
          >
            {allCategories
              .filter((cat: any) =>
                !categorySearchText || cat.name.toLowerCase().includes(categorySearchText.toLowerCase())
              )
              .map((cat: any) => {
                const subcategories = allCategoriesRaw.filter((c: any) => c.parent === cat.id);
                const isExpanded = expandedCategory === cat.id;
                const fc = featuredCategories.find((f: any) => f.wc_category_id === cat.id);
                const catIcon = fc?.icon || getCategoryIcon(cat.slug);
                const catImage = fc?.image_url;
                const hasSubcats = subcategories.length > 0 && !categorySearchText;
                return (
                  <View key={cat.id} style={styles.modalCategoryBlock}>
                    <Pressable
                      style={({ pressed }) => [styles.modalCategoryRow, pressed && { opacity: 0.75 }]}
                      onPress={() => {
                        if (hasSubcats) {
                          setExpandedCategory(isExpanded ? null : cat.id);
                        } else {
                          setShowCategoriesModal(false);
                          setCategorySearchText('');
                          router.push({ pathname: '/(tabs)/search', params: { categoryId: String(cat.id), categoryName: cat.name } });
                        }
                      }}
                    >
                      <View style={[styles.modalCategoryIcon, !!catImage && styles.modalCategoryIconImage]}>
                        {catImage ? (
                          <Image source={{ uri: catImage }} style={{ width: 28, height: 28 }} contentFit="contain" placeholder={{ blurhash: 'LKO2?U%2Tw=w]~RBVZRi};RPxuwH' }} />
                        ) : (
                          <Ionicons name={catIcon as any} size={22} color={colors.accent} />
                        )}
                      </View>
                      <View style={styles.modalCategoryInfo}>
                        <Text style={styles.modalCategoryName}>{cat.name}</Text>
                        {cat.count > 0 && (
                          <Text style={styles.modalCategoryMeta}>{cat.count} prodotti</Text>
                        )}
                      </View>
                      {hasSubcats ? (
                        <View style={styles.modalCategoryChevron}>
                          <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textTertiary} />
                        </View>
                      ) : (
                        <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
                      )}
                    </Pressable>
                    {isExpanded && hasSubcats && (
                      <View style={styles.subcategoriesWrap}>
                        <Pressable
                          style={styles.subcategoryRow}
                          onPress={() => {
                            setShowCategoriesModal(false);
                            setCategorySearchText('');
                            router.push({ pathname: '/(tabs)/search', params: { categoryId: String(cat.id), categoryName: cat.name } });
                          }}
                        >
                          <View style={styles.subcategoryDot}>
                            <Ionicons name="apps" size={12} color={colors.accent} />
                          </View>
                          <Text style={[styles.subcategoryName, { color: colors.accent }]}>Tutti in {cat.name}</Text>
                          <Ionicons name="chevron-forward" size={13} color={colors.accent} />
                        </Pressable>
                        {subcategories.map((sub: any) => (
                          <Pressable
                            key={sub.id}
                            style={({ pressed }) => [styles.subcategoryRow, pressed && { opacity: 0.7 }]}
                            onPress={() => {
                              setShowCategoriesModal(false);
                              setCategorySearchText('');
                              router.push({ pathname: '/(tabs)/search', params: { categoryId: String(sub.id), categoryName: sub.name } });
                            }}
                          >
                            <View style={styles.subcategoryDot}>
                              <View style={styles.subcategoryDotInner} />
                            </View>
                            <Text style={styles.subcategoryName}>{sub.name}</Text>
                            {sub.count > 0 && (
                              <View style={styles.subcategoryCount}>
                                <Text style={styles.subcategoryCountText}>{sub.count}</Text>
                              </View>
                            )}
                            <Ionicons name="chevron-forward" size={13} color={colors.textTertiary} />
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

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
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
    backgroundColor: colors.background,
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: colors.border,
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
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 38,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchBarInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.text,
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
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    borderWidth: 1,
    borderColor: colors.border,
  },
  cartBadge: {
    position: 'absolute',
    top: -3,
    right: -5,
    backgroundColor: colors.accent,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: colors.background,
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
    backgroundColor: colors.accentLight,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  shippingStripText: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  shippingStripBold: {
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  heroBanner: {
    overflow: 'hidden',
    marginBottom: 20,
  },
  heroGradient: {
    paddingVertical: 48,
    paddingHorizontal: 24,
    minHeight: 220,
    justifyContent: 'flex-end',
  },
  heroContent: {
    gap: 8,
  },
  heroImageWrap: {
    height: 260,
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
    padding: 24,
    paddingBottom: 40,
    gap: 6,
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
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 8,
  },
  heroBtnText: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: '#000',
  },
  dotsContainer: {
    position: 'absolute',
    bottom: 14,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  dotActive: {
    width: 20,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#fff',
  },
  heroBadgeOverlay: {
    position: 'absolute',
    top: 14,
    left: 14,
    zIndex: 10,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  heroBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: 0.3,
  },
  section: {
    marginBottom: 28,
    marginHorizontal: 16,
  },
  sectionGradientBox: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitleBlock: {
    flex: 1,
    gap: 2,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  sectionSubtitle: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  sectionBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  sectionBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  seeAll: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: colors.textSecondary,
  },
  productScroll: {
    paddingRight: 4,
  },
  skeletonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  categoriesSection: {
    marginBottom: 28,
    paddingHorizontal: 16,
  },
  categoriesSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  categoriesScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryPillPressed: {
    opacity: 0.7,
    borderColor: colors.accent,
  },
  categoryPillImage: {
    width: 16,
    height: 16,
  },
  categoryPillText: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: colors.text,
  },
  categoryPillSkeleton: {
    height: 38,
    borderRadius: 20,
    backgroundColor: colors.skeleton,
  },
  stickyCategoriesBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 9,
    backgroundColor: colors.background,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderBottomWidth: 0.5,
    borderBottomColor: colors.border,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: colors.background,
  },
  modalHandleBar: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 4,
  },
  modalHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
  },
  modalTitleBlock: {
    flex: 1,
    gap: 2,
  },
  modalTitle: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  modalSubtitle: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  modalSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 12,
    marginHorizontal: 20,
    marginBottom: 4,
    paddingHorizontal: 14,
    height: 42,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.text,
    height: 42,
    padding: 0,
  },
  modalScroll: {
    flex: 1,
  },
  modalCategoryBlock: {
    marginHorizontal: 16,
    marginBottom: 6,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalCategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 14,
  },
  modalCategoryIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCategoryIconImage: {
    backgroundColor: colors.cardElevated,
    padding: 8,
  },
  modalCategoryInfo: {
    flex: 1,
    gap: 2,
  },
  modalCategoryName: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  modalCategoryMeta: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  modalCategoryChevron: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.cardElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subcategoriesWrap: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingBottom: 4,
  },
  subcategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingLeft: 20,
    paddingRight: 14,
    gap: 10,
  },
  subcategoryDot: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subcategoryDotInner: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.textTertiary,
  },
  subcategoryName: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },
  subcategoryCount: {
    backgroundColor: colors.cardElevated,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  subcategoryCountText: {
    fontSize: 10,
    fontFamily: 'Inter_500Medium',
    color: colors.textTertiary,
  },
  uspStrip: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 28,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  uspCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 8,
    gap: 8,
  },
  uspCardBorder: {
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  uspIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uspTextWrap: {
    alignItems: 'center',
    gap: 2,
  },
  uspTitle: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
    textAlign: 'center',
  },
  uspSub: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  featuredCard: {
    marginHorizontal: 16,
    marginBottom: 28,
    borderRadius: 20,
    overflow: 'hidden',
  },
  featuredCardBg: {
    minHeight: 140,
    overflow: 'hidden',
    borderRadius: 20,
  },
  featuredCardInner: {
    flexDirection: 'row',
    padding: 20,
    minHeight: 140,
  },
  featuredCardAccentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: '#EE3124',
  },
  featuredCardContent: {
    flex: 1,
    gap: 6,
    zIndex: 2,
  },
  featuredCardBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 2,
  },
  featuredCardBadgeText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    color: '#EE3124',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  featuredCardTitle: {
    fontSize: 24,
    fontFamily: 'Inter_700Bold',
    color: '#FFFFFF',
    lineHeight: 30,
  },
  featuredCardSub: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: 'rgba(255,255,255,0.6)',
    lineHeight: 17,
  },
  featuredCardCTA: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    alignSelf: 'flex-start',
    gap: 5,
    marginTop: 8,
  },
  featuredCardCTAText: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: '#000000',
  },
  featuredCardDecor: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 130,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  featuredCardCircle1: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(238,49,36,0.08)',
    right: -30,
    top: -20,
  },
  featuredCardCircle2: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(238,49,36,0.06)',
    right: 20,
    bottom: -10,
  },
  featuredCardIcon: {
    position: 'absolute',
    right: 10,
  },
  marqueeContainer: {
    marginBottom: 28,
    overflow: 'hidden',
  },
  marqueeInner: {
    overflow: 'hidden',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingVertical: 10,
  },
  marqueeTrack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  marqueeText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    color: colors.textSecondary,
    letterSpacing: 0.5,
    flexShrink: 0,
  },
  macroGridSection: {
    marginHorizontal: 16,
    marginBottom: 28,
  },
  macroGridRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  macroTile: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  macroTileIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  macroTileLabel: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  flashBanner: {
    marginHorizontal: 16,
    marginBottom: 28,
    borderRadius: 20,
    overflow: 'hidden',
  },
  flashBannerGradient: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 18,
    minHeight: 110,
    borderRadius: 20,
    overflow: 'hidden',
  },
  flashBannerLeft: {
    flex: 1,
    gap: 5,
    zIndex: 2,
  },
  flashBannerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    alignSelf: 'flex-start',
    gap: 4,
    marginBottom: 2,
  },
  flashBannerBadgeText: {
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
    color: '#FF5E00',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  flashBannerTitle: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: '#FFFFFF',
    lineHeight: 26,
  },
  flashBannerSub: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: 'rgba(255,255,255,0.75)',
  },
  flashBannerCTA: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 6,
  },
  flashBannerCTAText: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: '#FF5E00',
  },
  flashBannerDecor: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 110,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  flashBannerCircle1: {
    position: 'absolute',
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: 'rgba(255,255,255,0.08)',
    right: -30,
    top: -20,
  },
  flashBannerCircle2: {
    position: 'absolute',
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: 'rgba(255,255,255,0.06)',
    right: 20,
    bottom: -10,
  },
  miniGridSection: {
    marginHorizontal: 16,
    marginBottom: 28,
  },
  miniGridHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  miniGridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  miniGridTile: {
    backgroundColor: colors.card,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  miniGridImageWrap: {
    height: 110,
    backgroundColor: colors.inputBg,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  miniGridImage: {
    width: '100%',
    height: '100%',
  },
  miniGridBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: colors.accent,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  miniGridBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
  },
  miniGridInfo: {
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 4,
  },
  miniGridName: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: colors.text,
    lineHeight: 16,
  },
  miniGridPrice: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
});
