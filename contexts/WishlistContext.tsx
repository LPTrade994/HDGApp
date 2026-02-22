import { createContext, useContext, useState, useEffect, useMemo, useCallback, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export interface WishlistItem {
  id: number;
  name: string;
  price: string;
  regular_price: string;
  sale_price: string;
  image: string;
  on_sale: boolean;
}

interface WishlistContextValue {
  items: WishlistItem[];
  addItem: (product: any) => void;
  removeItem: (productId: number) => void;
  toggleItem: (product: any) => void;
  isInWishlist: (productId: number) => boolean;
  itemCount: number;
}

const WishlistContext = createContext<WishlistContextValue | null>(null);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<WishlistItem[]>([]);

  useEffect(() => {
    loadWishlist();
  }, []);

  useEffect(() => {
    AsyncStorage.setItem('hdg_wishlist', JSON.stringify(items));
  }, [items]);

  async function loadWishlist() {
    try {
      const stored = await AsyncStorage.getItem('hdg_wishlist');
      if (stored) setItems(JSON.parse(stored));
    } catch (e) {
      console.error('Failed to load wishlist:', e);
    }
  }

  const addItem = useCallback((product: any) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setItems(prev => {
      if (prev.some(i => i.id === product.id)) return prev;
      return [...prev, {
        id: product.id,
        name: product.name,
        price: product.price,
        regular_price: product.regular_price,
        sale_price: product.sale_price,
        image: product.images?.[0]?.src || '',
        on_sale: product.on_sale,
      }];
    });
  }, []);

  const removeItem = useCallback((productId: number) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setItems(prev => prev.filter(i => i.id !== productId));
  }, []);

  const toggleItem = useCallback((product: any) => {
    if (items.some(i => i.id === product.id)) {
      removeItem(product.id);
    } else {
      addItem(product);
    }
  }, [items, addItem, removeItem]);

  const isInWishlist = useCallback((productId: number) => {
    return items.some(i => i.id === productId);
  }, [items]);

  const value = useMemo(() => ({
    items,
    addItem,
    removeItem,
    toggleItem,
    isInWishlist,
    itemCount: items.length,
  }), [items, addItem, removeItem, toggleItem, isInWishlist]);

  return (
    <WishlistContext.Provider value={value}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (!context) throw new Error('useWishlist must be used within WishlistProvider');
  return context;
}
