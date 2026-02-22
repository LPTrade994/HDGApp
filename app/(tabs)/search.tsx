import { useState, useCallback, useEffect } from 'react';
import { StyleSheet, Text, View, TextInput, FlatList, Pressable, ActivityIndicator, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import Colors from '@/constants/colors';
import ProductCard from '@/components/ProductCard';
import { ProductCardSkeleton } from '@/components/SkeletonLoader';
import { getQueryFn } from '@/lib/query-client';

function decodeHtml(html: string): string {
  return html
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#039;/g, "'")
    .replace(/<[^>]*>/g, '');
}

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ categoryId?: string; categoryName?: string; sort?: string; onSale?: string }>();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const [searchText, setSearchText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(params.categoryId || '');
  const [page, setPage] = useState(1);
  const [allProducts, setAllProducts] = useState<any[]>([]);

  const buildQueryString = () => {
    const parts = [`/api/products?per_page=20&page=${page}`];
    if (searchText.trim()) parts.push(`search=${encodeURIComponent(searchText.trim())}`);
    if (selectedCategory) parts.push(`category=${selectedCategory}`);
    if (params.onSale === 'true') parts.push('on_sale=true');
    if (params.sort === 'date') parts.push('orderby=date&order=desc');
    else if (params.sort === 'popularity') parts.push('orderby=popularity&order=desc');
    else parts.push('orderby=date&order=desc');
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
    if (productsQuery.data?.products) {
      if (page === 1) {
        setAllProducts(productsQuery.data.products);
      } else {
        setAllProducts(prev => [...prev, ...productsQuery.data.products]);
      }
    }
  }, [productsQuery.data]);

  useEffect(() => {
    setPage(1);
    setAllProducts([]);
  }, [searchText, selectedCategory]);

  const categories = (categoriesQuery.data || []).filter((c: any) => c.parent === 0);
  const hasMore = productsQuery.data?.totalPages ? page < productsQuery.data.totalPages : false;

  const loadMore = () => {
    if (hasMore && !productsQuery.isLoading) {
      setPage(p => p + 1);
    }
  };

  const renderItem = useCallback(({ item, index }: { item: any; index: number }) => (
    <View style={[styles.gridItem, index % 2 === 0 ? { paddingRight: 6 } : { paddingLeft: 6 }]}>
      <ProductCard product={item} size="large" />
    </View>
  ), []);

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 8 }]}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={Colors.dark.textTertiary} />
          <TextInput
            style={styles.searchInput}
            placeholder="Cerca prodotti..."
            placeholderTextColor={Colors.dark.textTertiary}
            value={searchText}
            onChangeText={setSearchText}
            returnKeyType="search"
            autoCorrect={false}
          />
          {searchText.length > 0 && (
            <Pressable onPress={() => setSearchText('')}>
              <Ionicons name="close-circle" size={18} color={Colors.dark.textTertiary} />
            </Pressable>
          )}
        </View>
      </View>

      <FlatList
        horizontal
        data={[{ id: '', name: 'Tutti' }, ...categories]}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <Pressable
            style={[
              styles.filterChip,
              selectedCategory === String(item.id) && styles.filterChipActive,
            ]}
            onPress={() => {
              setSelectedCategory(selectedCategory === String(item.id) ? '' : String(item.id));
            }}
          >
            <Text style={[
              styles.filterChipText,
              selectedCategory === String(item.id) && styles.filterChipTextActive,
            ]}>
              {decodeHtml(item.name)}
            </Text>
          </Pressable>
        )}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filtersScroll}
        style={styles.filtersContainer}
        scrollEnabled={!!categories.length}
      />

      <FlatList
        data={allProducts}
        keyExtractor={(item, index) => `${item.id}-${index}`}
        renderItem={renderItem}
        numColumns={2}
        contentContainerStyle={styles.gridContent}
        showsVerticalScrollIndicator={false}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        scrollEnabled={!!allProducts.length}
        ListEmptyComponent={
          productsQuery.isLoading ? (
            <View style={styles.loadingGrid}>
              {Array.from({ length: 6 }).map((_, i) => (
                <View key={i} style={[styles.gridItem, i % 2 === 0 ? { paddingRight: 6 } : { paddingLeft: 6 }]}>
                  <ProductCardSkeleton />
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.empty}>
              <Ionicons name="search-outline" size={48} color={Colors.dark.textTertiary} />
              <Text style={styles.emptyText}>Nessun prodotto trovato</Text>
            </View>
          )
        }
        ListFooterComponent={
          productsQuery.isLoading && page > 1 ? (
            <ActivityIndicator color={Colors.dark.accent} style={{ padding: 20 }} />
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.dark.card,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
  },
  filtersContainer: {
    maxHeight: 48,
    marginBottom: 8,
  },
  filtersScroll: {
    paddingHorizontal: 20,
    gap: 8,
    alignItems: 'center',
  },
  filterChip: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: Colors.dark.card,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  filterChipActive: {
    backgroundColor: Colors.dark.accentLight,
    borderColor: Colors.dark.accent,
  },
  filterChipText: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: Colors.dark.textSecondary,
    textTransform: 'capitalize',
  },
  filterChipTextActive: {
    color: Colors.dark.accent,
  },
  gridContent: {
    padding: 20,
    paddingBottom: 100,
  },
  gridItem: {
    flex: 1,
    marginBottom: 12,
  },
  loadingGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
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
    color: Colors.dark.textTertiary,
  },
});
