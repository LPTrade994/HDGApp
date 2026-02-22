import { useCallback, useState } from 'react';
import { StyleSheet, Text, View, ScrollView, FlatList, Pressable, RefreshControl, Platform } from 'react-native';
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
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;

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
      categoriesQuery.refetch(),
      newProductsQuery.refetch(),
      saleProductsQuery.refetch(),
      popularQuery.refetch(),
    ]);
    setRefreshing(false);
  }, []);

  const categories = (categoriesQuery.data || []).filter((c: any) => c.parent === 0).slice(0, 8);
  const newProducts = newProductsQuery.data?.products || [];
  const saleProducts = saleProductsQuery.data?.products || [];
  const popularProducts = popularQuery.data?.products || [];

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.dark.accent}
          />
        }
      >
        <View style={[styles.header, { paddingTop: topPadding + 12 }]}>
          <View style={styles.headerLeft}>
            <Text style={styles.logo}>HD</Text>
            <Text style={styles.logoSuffix}>GAMING</Text>
          </View>
          <Pressable
            onPress={() => router.push('/(tabs)/search')}
            style={styles.searchBtn}
          >
            <Ionicons name="search" size={20} color={Colors.dark.textSecondary} />
          </Pressable>
        </View>

        <View style={styles.heroBanner}>
          <LinearGradient
            colors={[Colors.dark.accent, Colors.dark.accentDark, '#000']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroGradient}
          >
            <View style={styles.heroContent}>
              <Text style={styles.heroTag}>SPEDIZIONE GRATUITA</Text>
              <Text style={styles.heroTitle}>Per ordini{'\n'}oltre 39,99 &euro;</Text>
              <Pressable
                style={styles.heroBtn}
                onPress={() => router.push('/(tabs)/search')}
              >
                <Text style={styles.heroBtnText}>Acquista ora</Text>
                <Ionicons name="arrow-forward" size={16} color="#000" />
              </Pressable>
            </View>
          </LinearGradient>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { paddingHorizontal: 20, marginBottom: 14 }]}>Categorie</Text>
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
                    <Ionicons name={getCategoryIcon(cat.slug) as any} size={22} color={Colors.dark.accent} />
                  </View>
                  <Text style={styles.categoryLabel} numberOfLines={1}>{cat.name}</Text>
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Novit&agrave;</Text>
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
            ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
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
              ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
              scrollEnabled={!!saleProducts.length}
            />
          </View>
        )}

        {popularProducts.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Pi&ugrave; venduti</Text>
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
              ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
              scrollEnabled={!!popularProducts.length}
            />
          </View>
        )}
      </ScrollView>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  logo: {
    fontSize: 28,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.accent,
  },
  logoSuffix: {
    fontSize: 28,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
  },
  searchBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.dark.card,
    alignItems: 'center',
    justifyContent: 'center',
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
  section: {
    marginBottom: 28,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    color: Colors.dark.text,
  },
  saleTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  seeAll: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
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
    fontSize: 11,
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
});
