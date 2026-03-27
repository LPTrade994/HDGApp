import { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'recently_viewed_products';
const MAX_ITEMS = 20;

interface RecentProduct {
  id: number;
  name: string;
  image: string;
  price: string;
  regular_price: string;
  sale_price: string;
  on_sale: boolean;
  stock_status: string;
  images: any[];
  meta_data: any[];
  categories?: { id: number; name: string; slug: string }[];
}

interface RecentlyViewedContextValue {
  recentProducts: RecentProduct[];
  addViewed: (product: any) => void;
}

const RecentlyViewedContext = createContext<RecentlyViewedContextValue | null>(null);

export function RecentlyViewedProvider({ children }: { children: ReactNode }) {
  const [recentProducts, setRecentProducts] = useState<RecentProduct[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((data) => {
      if (data) {
        try {
          setRecentProducts(JSON.parse(data));
        } catch {}
      }
    });
  }, []);

  const addViewed = useCallback((product: any) => {
    if (!product?.id) return;
    const item: RecentProduct = {
      id: product.id,
      name: product.name || '',
      image: product.images?.[0]?.src || '',
      price: product.price || '0',
      regular_price: product.regular_price || '0',
      sale_price: product.sale_price || '',
      on_sale: !!product.on_sale,
      stock_status: product.stock_status || 'instock',
      images: product.images || [],
      meta_data: product.meta_data || [],
      categories: product.categories || [],
    };

    setRecentProducts((prev) => {
      const filtered = prev.filter((p) => p.id !== product.id);
      const updated = [item, ...filtered].slice(0, MAX_ITEMS);
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
  }, []);

  const value = useMemo(() => ({
    recentProducts,
    addViewed,
  }), [recentProducts, addViewed]);

  return (
    <RecentlyViewedContext.Provider value={value}>
      {children}
    </RecentlyViewedContext.Provider>
  );
}

export function useRecentlyViewed() {
  const context = useContext(RecentlyViewedContext);
  if (!context) {
    throw new Error('useRecentlyViewed must be used within a RecentlyViewedProvider');
  }
  return context;
}
