import { useState, useCallback, useEffect, useMemo } from 'react';
import { StyleSheet, Text, View, TextInput, FlatList, Pressable, ActivityIndicator, Platform, Modal, ScrollView, KeyboardAvoidingView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { ThemeColors } from '@/constants/colors';
import { useTheme } from '@/contexts/ThemeContext';
import ProductCard from '@/components/ProductCard';
import SkeletonLoader, { ProductCardSkeleton } from '@/components/SkeletonLoader';
import { getQueryFn } from '@/lib/query-client';
import { decodeHtml, getCategoryIcon } from '@/lib/utils';

type SortOption = 'popularity' | 'date_desc' | 'price_asc' | 'price_desc' | 'rating';
type AvailabilityOption = 'available' | 'all' | 'instock' | 'onbackorder' | 'on_sale';

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'popularity', label: 'Più popolari' },
  { value: 'date_desc', label: 'Novità' },
  { value: 'price_asc', label: 'Prezzo crescente' },
  { value: 'price_desc', label: 'Prezzo decrescente' },
  { value: 'rating', label: 'Più venduti' },
];

const AVAILABILITY_OPTIONS: { value: AvailabilityOption; label: string; icon: string }[] = [
  { value: 'available', label: 'Disponibili', icon: 'checkmark-circle' },
  { value: 'all', label: 'Tutti (anche esauriti)', icon: 'apps' },
  { value: 'instock', label: 'Solo in stock', icon: 'cube' },
  { value: 'onbackorder', label: 'Pre-ordini / In arrivo', icon: 'time' },
  { value: 'on_sale', label: 'Solo in offerta', icon: 'pricetag' },
];

const PLATFORM_OPTIONS: { id: string; label: string; icon: string }[] = [
  { id: '79', label: 'PS5', icon: 'logo-playstation' },
  { id: '80', label: 'PS4', icon: 'logo-playstation' },
  { id: '82', label: 'Xbox', icon: 'logo-xbox' },
  { id: '81', label: 'Switch', icon: 'game-controller' },
];

const PRODUCT_TYPE_OPTIONS: { id: string; label: string; icon: string }[] = [
  { id: '75', label: 'Videogiochi', icon: 'game-controller-outline' },
  { id: '97', label: 'Console', icon: 'tv-outline' },
  { id: '78', label: 'Accessori', icon: 'headset-outline' },
  { id: '76', label: 'Informatica', icon: 'desktop-outline' },
  { id: '130', label: 'Trading Card', icon: 'layers-outline' },
  { id: '77', label: 'Merchandising', icon: 'gift-outline' },
];

export default function SearchScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ categoryId?: string; categoryName?: string; sort?: string; onSale?: string; stockStatus?: string; q?: string; productIds?: string }>();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const [searchText, setSearchText] = useState(params.q || '');
  const [selectedCategory, setSelectedCategory] = useState(params.categoryId || '');
  const [page, setPage] = useState(1);
  const [allProducts, setAllProducts] = useState<any[]>([]);
  const [productIds, setProductIds] = useState(params.productIds || '');

  const [showFilters, setShowFilters] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>(() => {
    if (params.sort === 'date') return 'date_desc';
    if (params.sort === 'popularity') return 'popularity';
    if (params.sort === 'rating') return 'rating';
    return 'popularity';
  });
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [availability, setAvailability] = useState<AvailabilityOption>(() => {
    if (params.onSale === 'true') return 'on_sale';
    if (params.stockStatus === 'onbackorder') return 'onbackorder';
    return 'available';
  });
  const [selectedPlatform, setSelectedPlatform] = useState('');
  const [selectedProductType, setSelectedProductType] = useState('');

  useEffect(() => {
    if (params.categoryId !== undefined) {
      setSelectedCategory(params.categoryId || '');
      setSelectedPlatform('');
      setSelectedProductType('');
      setSearchText('');
      setProductIds('');
      setPage(1);
    }
  }, [params.categoryId]);

  useEffect(() => {
    if (params.sort !== undefined) {
      let newSort: SortOption = 'popularity';
      if (params.sort === 'date') newSort = 'date_desc';
      else if (params.sort === 'popularity') newSort = 'popularity';
      else if (params.sort === 'rating') newSort = 'rating';
      setSortBy(newSort);
      setSearchText('');
      setProductIds('');
      setPage(1);
    }
  }, [params.sort]);

  useEffect(() => {
    if (params.onSale !== undefined) {
      setAvailability(params.onSale === 'true' ? 'on_sale' : 'available');
      setSearchText('');
      setProductIds('');
      setPage(1);
    }
  }, [params.onSale]);

  useEffect(() => {
    if (params.stockStatus !== undefined) {
      if (params.stockStatus === 'onbackorder') {
        setAvailability('onbackorder');
      }
      setSearchText('');
      setProductIds('');
      setPage(1);
    }
  }, [params.stockStatus]);

  useEffect(() => {
    if (params.q !== undefined) {
      setSearchText(params.q);
      setSelectedCategory('');
      setSelectedPlatform('');
      setSelectedProductType('');
      setSortBy('popularity');
      setAvailability('available');
      setProductIds('');
      setPage(1);
    }
  }, [params.q]);

  useEffect(() => {
    if (params.productIds !== undefined) {
      setProductIds(params.productIds);
      setSearchText('');
      setSelectedCategory('');
      setSelectedPlatform('');
      setSelectedProductType('');
      setPage(1);
    }
  }, [params.productIds]);

  const [tempSort, setTempSort] = useState<SortOption>(sortBy);
  const [tempMinPrice, setTempMinPrice] = useState(minPrice);
  const [tempMaxPrice, setTempMaxPrice] = useState(maxPrice);
  const [tempAvailability, setTempAvailability] = useState<AvailabilityOption>(availability);
  const [tempCategory, setTempCategory] = useState(selectedCategory);
  const [tempPlatform, setTempPlatform] = useState(selectedPlatform);
  const [tempProductType, setTempProductType] = useState(selectedProductType);

  const activeFilterCount = [
    sortBy !== 'popularity' ? 1 : 0,
    minPrice ? 1 : 0,
    maxPrice ? 1 : 0,
    availability !== 'available' ? 1 : 0,
    selectedPlatform ? 1 : 0,
    selectedProductType ? 1 : 0,
  ].reduce((a, b) => a + b, 0);

  const isProductListMode = !!productIds;

  const buildQueryString = () => {
    if (isProductListMode) {
      return `/api/products/batch?ids=${productIds}`;
    }
    const parts = [`/api/products?per_page=40&page=${page}`];
    if (searchText.trim()) parts.push(`search=${encodeURIComponent(searchText.trim())}`);
    const categoryParts: string[] = [];
    if (selectedPlatform) categoryParts.push(selectedPlatform);
    if (selectedProductType && !selectedPlatform) categoryParts.push(selectedProductType);
    if (!selectedPlatform && !selectedProductType && selectedCategory) categoryParts.push(selectedCategory);
    if (categoryParts.length > 0) parts.push(`category=${categoryParts[0]}`);
    if (availability === 'available') parts.push('stock_status=instock,onbackorder');
    else if (availability === 'instock') parts.push('stock_status=instock');
    else if (availability === 'onbackorder') parts.push('stock_status=onbackorder');
    else if (availability === 'on_sale') parts.push('on_sale=true');
    if (minPrice) parts.push(`min_price=${minPrice}`);
    if (maxPrice) parts.push(`max_price=${maxPrice}`);
    if (sortBy === 'popularity') parts.push('orderby=popularity&order=desc');
    else if (sortBy === 'date_desc') parts.push('orderby=date&order=desc');
    else if (sortBy === 'price_asc') parts.push('orderby=price&order=asc');
    else if (sortBy === 'price_desc') parts.push('orderby=price&order=desc');
    else if (sortBy === 'rating') parts.push('orderby=rating&order=desc');
    return parts.join('&');
  };

  const productsQuery = useQuery<any>({
    queryKey: [buildQueryString()],
    queryFn: getQueryFn({ on401: 'throw' }),
  });

  const categoriesQuery = useQuery<any[]>({
    queryKey: ['/api/categories'],
    queryFn: getQueryFn({ on401: 'throw' }),
  });

  useEffect(() => {
    if (isProductListMode && Array.isArray(productsQuery.data)) {
      setAllProducts(productsQuery.data);
    } else if (productsQuery.data?.products) {
      if (page === 1) {
        setAllProducts(productsQuery.data.products);
      } else {
        setAllProducts(prev => [...prev, ...productsQuery.data.products]);
      }
    }
  }, [productsQuery.data]);

  useEffect(() => {
    setPage(1);
  }, [searchText, selectedCategory, sortBy, minPrice, maxPrice, availability, selectedPlatform, selectedProductType, productIds]);

  const categories = (categoriesQuery.data || []).filter((c: any) => c.parent === 0);
  const hasMore = productsQuery.data?.totalPages ? page < productsQuery.data.totalPages : false;

  const loadMore = () => {
    if (hasMore && !productsQuery.isFetching) {
      setPage(p => p + 1);
    }
  };

  const openFilters = () => {
    setTempSort(sortBy);
    setTempMinPrice(minPrice);
    setTempMaxPrice(maxPrice);
    setTempAvailability(availability);
    setTempCategory(selectedCategory);
    setTempPlatform(selectedPlatform);
    setTempProductType(selectedProductType);
    setShowFilters(true);
  };

  const applyFilters = () => {
    setSortBy(tempSort);
    setMinPrice(tempMinPrice);
    setMaxPrice(tempMaxPrice);
    setAvailability(tempAvailability);
    setSelectedCategory(tempCategory);
    setSelectedPlatform(tempPlatform);
    setSelectedProductType(tempProductType);
    setShowFilters(false);
  };

  const resetFilters = () => {
    setTempSort('popularity');
    setTempMinPrice('');
    setTempMaxPrice('');
    setTempAvailability('available');
    setTempCategory('');
    setTempPlatform('');
    setTempProductType('');
  };

  const renderItem = useCallback(({ item, index }: { item: any; index: number }) => (
    <View style={[styles.gridItem, index % 2 === 0 ? { paddingRight: 8 } : { paddingLeft: 8 }]}>
      <ProductCard product={item} size="large" />
    </View>
  ), []);

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 12 }]}>
        <View style={styles.searchRow}>
          <View style={styles.searchBar}>
            <Ionicons name="search" size={18} color={colors.textTertiary} />
            <TextInput
              style={styles.searchInput}
              placeholder="Cerca prodotti..."
              placeholderTextColor={colors.textTertiary}
              value={searchText}
              onChangeText={(text) => { setSearchText(text); if (productIds) setProductIds(''); }}
              returnKeyType="search"
              autoCorrect={false}
            />
            {searchText.length > 0 && (
              <Pressable onPress={() => setSearchText('')}>
                <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
              </Pressable>
            )}
          </View>
          <Pressable onPress={openFilters} style={styles.filterBtn} testID="filter-button">
            <Ionicons name="options-outline" size={20} color={activeFilterCount > 0 ? colors.accent : colors.textSecondary} />
            {activeFilterCount > 0 && (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
              </View>
            )}
          </Pressable>
        </View>
      </View>

      <FlatList
        data={(productsQuery.isFetching && page === 1) ? [] : allProducts}
        keyExtractor={(item, index) => `${item.id}-${index}`}
        renderItem={renderItem}
        numColumns={2}
        style={{ flex: 1 }}
        contentContainerStyle={styles.gridContent}
        showsVerticalScrollIndicator={false}
        onEndReached={loadMore}
        onEndReachedThreshold={0.8}
        scrollEnabled={true}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListHeaderComponent={
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filtersScroll}
            style={styles.filtersContainer}
            keyboardShouldPersistTaps="handled"
          >
            {categoriesQuery.isLoading ? (
              <>
                {[80, 100, 120, 90, 110, 85].map((w, i) => (
                  <SkeletonLoader key={i} width={w} height={38} borderRadius={19} />
                ))}
              </>
            ) : (
              [{id: '', name: 'Tutti', slug: '__tutti'}, ...categories].map((item: any) => {
                const isActive = selectedCategory === String(item.id);
                const iconName = item.slug === '__tutti' ? 'apps-outline' : getCategoryIcon(item.slug || '');
                return (
                  <Pressable
                    key={String(item.id)}
                    style={[
                      styles.filterChip,
                      isActive && styles.filterChipActive,
                    ]}
                    onPress={() => {
                      setSelectedCategory(isActive ? '' : String(item.id));
                    }}
                  >
                    <Ionicons
                      name={iconName as any}
                      size={14}
                      color={isActive ? colors.accent : colors.textSecondary}
                    />
                    <Text style={[
                      styles.filterChipText,
                      isActive && styles.filterChipTextActive,
                    ]}>
                      {decodeHtml(item.name)}
                    </Text>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        }
        ListEmptyComponent={
          productsQuery.isFetching ? (
            <View style={styles.loadingGrid}>
              {Array.from({ length: 6 }).map((_, i) => (
                <View key={i} style={[styles.loadingGridItem, i % 2 === 0 ? { paddingRight: 8 } : { paddingLeft: 8 }]}>
                  <ProductCardSkeleton fullWidth />
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.empty}>
              <Ionicons name="search-outline" size={48} color={colors.textTertiary} />
              <Text style={styles.emptyText}>Nessun prodotto trovato</Text>
            </View>
          )
        }
        ListFooterComponent={
          productsQuery.isFetching && page > 1 ? (
            <ActivityIndicator color={colors.accent} style={{ padding: 20 }} />
          ) : null
        }
      />

      <Modal
        visible={showFilters}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowFilters(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Filtri</Text>
            <Pressable onPress={() => setShowFilters(false)} style={styles.modalCloseBtn}>
              <Ionicons name="close" size={18} color={colors.text} />
            </Pressable>
          </View>
          <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
            <View style={styles.filterSection}>
              <Text style={styles.filterSectionTitle}>Ordina per</Text>
              <View style={styles.filterOptionsGrid}>
                {SORT_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.value}
                    style={[styles.filterOption, tempSort === opt.value && styles.filterOptionActive]}
                    onPress={() => setTempSort(opt.value)}
                  >
                    <Text style={[styles.filterOptionText, tempSort === opt.value && styles.filterOptionTextActive]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.filterSection}>
              <Text style={styles.filterSectionTitle}>Piattaforma</Text>
              <View style={styles.filterOptionsGrid}>
                <Pressable
                  style={[styles.platformOption, !tempPlatform && styles.platformOptionActive]}
                  onPress={() => setTempPlatform('')}
                >
                  <Ionicons name="apps-outline" size={18} color={!tempPlatform ? colors.accent : colors.textSecondary} />
                  <Text style={[styles.platformOptionText, !tempPlatform && styles.platformOptionTextActive]}>Tutte</Text>
                </Pressable>
                {PLATFORM_OPTIONS.map((p) => (
                  <Pressable
                    key={p.id}
                    style={[styles.platformOption, tempPlatform === p.id && styles.platformOptionActive]}
                    onPress={() => setTempPlatform(tempPlatform === p.id ? '' : p.id)}
                  >
                    <Ionicons name={p.icon as any} size={18} color={tempPlatform === p.id ? colors.accent : colors.textSecondary} />
                    <Text style={[styles.platformOptionText, tempPlatform === p.id && styles.platformOptionTextActive]}>{p.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.filterSection}>
              <Text style={styles.filterSectionTitle}>Tipo prodotto</Text>
              <View style={styles.filterOptionsGrid}>
                <Pressable
                  style={[styles.platformOption, !tempProductType && styles.platformOptionActive]}
                  onPress={() => setTempProductType('')}
                >
                  <Ionicons name="grid-outline" size={18} color={!tempProductType ? colors.accent : colors.textSecondary} />
                  <Text style={[styles.platformOptionText, !tempProductType && styles.platformOptionTextActive]}>Tutti</Text>
                </Pressable>
                {PRODUCT_TYPE_OPTIONS.map((t) => (
                  <Pressable
                    key={t.id}
                    style={[styles.platformOption, tempProductType === t.id && styles.platformOptionActive]}
                    onPress={() => setTempProductType(tempProductType === t.id ? '' : t.id)}
                  >
                    <Ionicons name={t.icon as any} size={18} color={tempProductType === t.id ? colors.accent : colors.textSecondary} />
                    <Text style={[styles.platformOptionText, tempProductType === t.id && styles.platformOptionTextActive]}>{t.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.filterSection}>
              <Text style={styles.filterSectionTitle}>Prezzo</Text>
              <View style={styles.priceRow}>
                <View style={styles.priceInputWrap}>
                  <Text style={styles.priceLabel}>Min €</Text>
                  <TextInput
                    style={styles.priceInput}
                    placeholder="0"
                    placeholderTextColor={colors.textTertiary}
                    value={tempMinPrice}
                    onChangeText={setTempMinPrice}
                    keyboardType="numeric"
                  />
                </View>
                <View style={styles.priceDash}>
                  <Text style={styles.priceDashText}>—</Text>
                </View>
                <View style={styles.priceInputWrap}>
                  <Text style={styles.priceLabel}>Max €</Text>
                  <TextInput
                    style={styles.priceInput}
                    placeholder="∞"
                    placeholderTextColor={colors.textTertiary}
                    value={tempMaxPrice}
                    onChangeText={setTempMaxPrice}
                    keyboardType="numeric"
                  />
                </View>
              </View>
            </View>

            <View style={styles.filterSection}>
              <Text style={styles.filterSectionTitle}>Disponibilità</Text>
              <View style={styles.availabilityList}>
                {AVAILABILITY_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.value}
                    style={[styles.availabilityOption, tempAvailability === opt.value && styles.availabilityOptionActive]}
                    onPress={() => setTempAvailability(opt.value)}
                  >
                    <Ionicons
                      name={opt.icon as any}
                      size={18}
                      color={tempAvailability === opt.value ? colors.accent : colors.textSecondary}
                    />
                    <Text style={[styles.availabilityOptionText, tempAvailability === opt.value && styles.availabilityOptionTextActive]}>
                      {opt.label}
                    </Text>
                    {tempAvailability === opt.value && (
                      <Ionicons name="checkmark" size={18} color={colors.accent} style={{ marginLeft: 'auto' }} />
                    )}
                  </Pressable>
                ))}
              </View>
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <Pressable style={styles.resetBtn} onPress={resetFilters}>
              <Text style={styles.resetBtnText}>Reset</Text>
            </Pressable>
            <Pressable style={styles.applyBtn} onPress={applyFilters}>
              <Text style={styles.applyBtnText}>Applica filtri</Text>
            </Pressable>
          </View>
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
  header: {
    paddingHorizontal: 20,
    paddingBottom: 4,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.inputBg,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
  },
  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.inputBg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadgeText: {
    color: '#fff',
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
  },
  filtersContainer: {
    height: 48,
    flexShrink: 0,
    marginBottom: 12,
  },
  filtersScroll: {
    paddingHorizontal: 20,
    gap: 8,
    alignItems: 'center',
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: {
    backgroundColor: colors.accentLight,
    borderColor: colors.accent,
  },
  filterChipText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: colors.textSecondary,
    includeFontPadding: false,
  },
  filterChipTextActive: {
    color: colors.accent,
    fontFamily: 'Inter_600SemiBold',
  },
  gridContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 100,
  },
  gridItem: {
    flex: 1,
    marginBottom: 16,
  },
  loadingGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  loadingGridItem: {
    width: '50%',
    marginBottom: 16,
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
    gap: 12,
  },
  emptyText: {
    fontSize: 16,
    fontFamily: 'Inter_500Medium',
    color: colors.textTertiary,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: colors.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.cardElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: {
    flex: 1,
  },
  filterSection: {
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  filterSectionTitle: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
    marginBottom: 14,
  },
  filterOptionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  filterOption: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterOptionActive: {
    backgroundColor: colors.accentLight,
    borderColor: colors.accent,
  },
  filterOptionText: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.textSecondary,
  },
  filterOptionTextActive: {
    color: colors.accent,
  },
  platformOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  platformOptionActive: {
    backgroundColor: colors.accentLight,
    borderColor: colors.accent,
  },
  platformOptionText: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.textSecondary,
  },
  platformOptionTextActive: {
    color: colors.accent,
    fontFamily: 'Inter_600SemiBold',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  priceInputWrap: {
    flex: 1,
  },
  priceLabel: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: colors.textTertiary,
    marginBottom: 6,
  },
  priceInput: {
    backgroundColor: colors.inputBg,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    color: colors.text,
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    borderWidth: 1,
    borderColor: colors.border,
  },
  priceDash: {
    paddingTop: 18,
  },
  priceDashText: {
    color: colors.textTertiary,
    fontSize: 16,
  },
  categoryList: {
    gap: 2,
  },
  categoryOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  categoryOptionActive: {
    backgroundColor: colors.accentLight,
  },
  categoryOptionText: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.textSecondary,
  },
  categoryOptionTextActive: {
    color: colors.accent,
    fontFamily: 'Inter_600SemiBold',
  },
  availabilityList: {
    gap: 2,
  },
  availabilityOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  availabilityOptionActive: {
    backgroundColor: colors.accentLight,
  },
  availabilityOptionText: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.textSecondary,
  },
  availabilityOptionTextActive: {
    color: colors.accent,
    fontFamily: 'Inter_600SemiBold',
  },
  modalFooter: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 34,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  resetBtn: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  resetBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  applyBtn: {
    flex: 2,
    height: 50,
    borderRadius: 14,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
});
