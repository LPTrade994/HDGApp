import { createContext, useContext, useState, useEffect, useMemo, useCallback, ReactNode, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { Platform, LayoutAnimation } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from './AuthContext';
import { apiRequest } from '@/lib/query-client';

export interface WishlistItem {
  id: number;
  name: string;
  price: string;
  regular_price: string;
  sale_price: string;
  image: string;
  on_sale: boolean;
  stock_status?: string;
  price_at_add?: number;
  notifyBackInStock?: boolean;
}

interface WishlistContextValue {
  items: WishlistItem[];
  addItem: (product: any) => void;
  removeItem: (productId: number) => void;
  toggleItem: (product: any) => void;
  isInWishlist: (productId: number) => boolean;
  toggleNotifyBackInStock: (productId: number) => void;
  updateItemsFromLiveData: (liveProducts: any[]) => void;
  itemCount: number;
  isSyncing: boolean;
}

const WishlistContext = createContext<WishlistContextValue | null>(null);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const { customer, isLoggedIn } = useAuth();
  const prevCustomerIdRef = useRef<number | null>(null);
  const initialLoadDone = useRef(false);

  useEffect(() => {
    loadWishlist();
  }, []);

  useEffect(() => {
    if (!initialLoadDone.current) return;
    AsyncStorage.setItem('hdg_wishlist', JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    const customerId = customer?.id || null;
    if (customerId && customerId !== prevCustomerIdRef.current) {
      syncWithServer(customerId);
    }
    prevCustomerIdRef.current = customerId;
  }, [customer?.id]);

  async function loadWishlist() {
    try {
      const stored = await AsyncStorage.getItem('hdg_wishlist');
      if (stored) setItems(JSON.parse(stored));
    } catch (e) {
      console.error('Failed to load wishlist:', e);
    }
    initialLoadDone.current = true;
  }

  async function syncWithServer(customerId: number) {
    try {
      setIsSyncing(true);
      const res = await apiRequest('GET', `/api/wishlist/${customerId}`);
      const serverItems: any[] = await res.json();

      setItems(prev => {
        const serverMap = new Map<number, any>();
        for (const si of serverItems) {
          serverMap.set(si.product_id, si);
        }

        const merged: WishlistItem[] = [];
        const seenIds = new Set<number>();

        for (const si of serverItems) {
          seenIds.add(si.product_id);
          const localItem = prev.find(li => li.id === si.product_id);
          merged.push({
            id: si.product_id,
            name: si.product_name || localItem?.name || '',
            price: localItem?.price || String(si.price_at_add || '0'),
            regular_price: localItem?.regular_price || String(si.price_at_add || '0'),
            sale_price: localItem?.sale_price || '',
            image: localItem?.image || '',
            on_sale: localItem?.on_sale || false,
            stock_status: localItem?.stock_status,
            price_at_add: parseFloat(si.price_at_add) || 0,
            notifyBackInStock: si.notify_back_in_stock || false,
          });
        }

        for (const li of prev) {
          if (!seenIds.has(li.id)) {
            merged.push(li);
            apiRequest('POST', '/api/wishlist', {
              customerId,
              productId: li.id,
              productName: li.name,
              priceAtAdd: parseFloat(li.price || '0'),
              notifyBackInStock: li.notifyBackInStock || false,
            }).catch(() => {});
          }
        }

        return merged;
      });
    } catch (e) {
      console.error('Failed to sync wishlist:', e);
    } finally {
      setIsSyncing(false);
    }
  }

  const { mutate: mutateAdd } = useMutation({
    mutationFn: async ({ customerId, item }: { customerId: number; item: WishlistItem }) => {
      await apiRequest('POST', '/api/wishlist', {
        customerId,
        productId: item.id,
        productName: item.name,
        priceAtAdd: parseFloat(item.price || '0'),
        notifyBackInStock: item.notifyBackInStock || false,
      });
    },
    onError: (_error, { item }) => {
      setItems(prev => prev.filter(i => i.id !== item.id));
    },
  });

  const { mutate: mutateRemove } = useMutation({
    mutationFn: async ({ customerId, productId }: { customerId: number; productId: number }) => {
      await apiRequest('DELETE', `/api/wishlist/${customerId}/${productId}`);
    },
  });

  const mutateAddRef = useRef(mutateAdd);
  const mutateRemoveRef = useRef(mutateRemove);
  mutateAddRef.current = mutateAdd;
  mutateRemoveRef.current = mutateRemove;

  const addItem = useCallback((product: any) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    const newItem: WishlistItem = {
      id: product.id,
      name: product.name,
      price: product.price,
      regular_price: product.regular_price,
      sale_price: product.sale_price,
      image: product.images?.[0]?.src || '',
      on_sale: product.on_sale,
      stock_status: product.stock_status,
      price_at_add: parseFloat(product.price || '0'),
      notifyBackInStock: false,
    };
    setItems(prev => {
      if (prev.some(i => i.id === product.id)) return prev;
      return [...prev, newItem];
    });
    if (customer?.id) {
      mutateAddRef.current({ customerId: customer.id, item: newItem });
    }
  }, [customer?.id]);

  const removeItem = useCallback((productId: number) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    let snapshot: WishlistItem | undefined;
    setItems(prev => {
      snapshot = prev.find(i => i.id === productId);
      return prev.filter(i => i.id !== productId);
    });
    if (customer?.id && snapshot) {
      const captured = snapshot;
      mutateRemoveRef.current({ customerId: customer.id, productId }, {
        onError: () => {
          setItems(prev => [...prev, captured]);
        },
      });
    }
  }, [customer?.id]);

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

  const updateItemsFromLiveData = useCallback((liveProducts: any[]) => {
    setItems(prev => prev.map(item => {
      const live = liveProducts.find((p: any) => p.id === item.id);
      if (!live) return item;
      return {
        ...item,
        name: live.name || item.name,
        price: live.price || item.price,
        regular_price: live.regular_price || item.regular_price,
        sale_price: live.sale_price || item.sale_price,
        image: live.images?.[0]?.src || item.image,
        on_sale: live.on_sale ?? item.on_sale,
        stock_status: live.stock_status || item.stock_status,
      };
    }));
  }, []);

  const toggleNotifyBackInStock = useCallback((productId: number) => {
    setItems(prev => prev.map(item => {
      if (item.id !== productId) return item;
      const newVal = !item.notifyBackInStock;
      if (customer?.id) {
        apiRequest('PATCH', `/api/wishlist/${customer.id}/${productId}`, {
          notifyBackInStock: newVal,
        }).catch(e => console.error('Failed to update notify preference:', e));
      }
      return { ...item, notifyBackInStock: newVal };
    }));
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  }, [customer?.id]);

  const value = useMemo(() => ({
    items,
    addItem,
    removeItem,
    toggleItem,
    isInWishlist,
    toggleNotifyBackInStock,
    updateItemsFromLiveData,
    itemCount: items.length,
    isSyncing,
  }), [items, addItem, removeItem, toggleItem, isInWishlist, toggleNotifyBackInStock, updateItemsFromLiveData, isSyncing]);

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
