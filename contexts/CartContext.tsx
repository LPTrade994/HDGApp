import { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef, ReactNode } from 'react';
import { Animated, StyleSheet, Text, View, Platform, LayoutAnimation } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Colors from '@/constants/colors';

export interface CartItem {
  id: number;
  name: string;
  price: string;
  regular_price: string;
  sale_price: string;
  image: string;
  quantity: number;
  stock_status: string;
}

export interface ToastInfo {
  name: string;
  image: string;
}

interface CartContextValue {
  items: CartItem[];
  itemCount: number;
  total: number;
  addItem: (product: any, quantity?: number) => void;
  removeItem: (productId: number) => void;
  updateQuantity: (productId: number, quantity: number) => void;
  clearCart: () => void;
  isInCart: (productId: number) => boolean;
  toastInfo: ToastInfo | null;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartToast() {
  const { toastInfo } = useCart();
  const insets = useSafeAreaInsets();
  const topOffset = Platform.OS === 'web' ? 67 : insets.top;
  const translateY = useRef(new Animated.Value(-120)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (toastInfo) {
      if (timerRef.current) clearTimeout(timerRef.current);
      translateY.setValue(-120);
      opacity.setValue(0);

      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        tension: 80,
        friction: 10,
      }).start();
      Animated.timing(opacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }).start();

      timerRef.current = setTimeout(() => {
        Animated.parallel([
          Animated.timing(translateY, {
            toValue: -120,
            duration: 300,
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 0,
            duration: 300,
            useNativeDriver: true,
          }),
        ]).start();
      }, 2000);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [toastInfo]);

  if (!toastInfo) return null;

  return (
    <Animated.View
      style={[
        toastStyles.container,
        { top: topOffset + 8, transform: [{ translateY }], opacity },
      ]}
      pointerEvents="none"
    >
      <View style={toastStyles.card}>
        {toastInfo.image ? (
          <Image
            source={{ uri: toastInfo.image }}
            style={toastStyles.thumb}
            contentFit="contain"
            transition={150}
          />
        ) : (
          <View style={toastStyles.thumbPlaceholder}>
            <Ionicons name="image-outline" size={18} color={Colors.dark.textTertiary} />
          </View>
        )}
        <View style={toastStyles.textWrap}>
          <Text style={toastStyles.title} numberOfLines={1}>{toastInfo.name}</Text>
          <Text style={toastStyles.subtitle}>Aggiunto al carrello</Text>
        </View>
        <Ionicons name="checkmark-circle" size={22} color={Colors.dark.success} />
      </View>
    </Animated.View>
  );
}

const toastStyles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 9999,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(22, 22, 22, 0.95)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 12,
  },
  thumb: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#0C0C0C',
  },
  thumbPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#0C0C0C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.dark.text,
  },
  subtitle: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.success,
  },
});

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [toastInfo, setToastInfo] = useState<ToastInfo | null>(null);

  useEffect(() => {
    loadCart();
  }, []);

  useEffect(() => {
    AsyncStorage.setItem('hdg_cart', JSON.stringify(items));
  }, [items]);

  async function loadCart() {
    try {
      const stored = await AsyncStorage.getItem('hdg_cart');
      if (stored) setItems(JSON.parse(stored));
    } catch (e) {
      console.error('Failed to load cart:', e);
    }
  }

  const addItem = useCallback((product: any, quantity = 1) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    setItems(prev => {
      const existing = prev.find(i => i.id === product.id);
      if (existing) {
        return prev.map(i =>
          i.id === product.id ? { ...i, quantity: i.quantity + quantity } : i
        );
      }
      return [...prev, {
        id: product.id,
        name: product.name,
        price: product.price,
        regular_price: product.regular_price,
        sale_price: product.sale_price,
        image: product.images?.[0]?.src || '',
        quantity,
        stock_status: product.stock_status,
      }];
    });
    setToastInfo({
      name: product.name || '',
      image: product.images?.[0]?.src || '',
    });
  }, []);

  const removeItem = useCallback((productId: number) => {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setItems(prev => prev.filter(i => i.id !== productId));
  }, []);

  const updateQuantity = useCallback((productId: number, quantity: number) => {
    if (quantity <= 0) {
      removeItem(productId);
      return;
    }
    setItems(prev => prev.map(i =>
      i.id === productId ? { ...i, quantity } : i
    ));
  }, [removeItem]);

  const clearCart = useCallback(() => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setItems([]);
  }, []);

  const isInCart = useCallback((productId: number) => {
    return items.some(i => i.id === productId);
  }, [items]);

  const itemCount = useMemo(() => items.reduce((sum, i) => sum + i.quantity, 0), [items]);
  const total = useMemo(() => items.reduce((sum, i) => sum + parseFloat(i.price || '0') * i.quantity, 0), [items]);

  const value = useMemo(() => ({
    items,
    itemCount,
    total,
    addItem,
    removeItem,
    updateQuantity,
    clearCart,
    isInCart,
    toastInfo,
  }), [items, itemCount, total, addItem, removeItem, updateQuantity, clearCart, isInCart, toastInfo]);

  return (
    <CartContext.Provider value={value}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within CartProvider');
  return context;
}
