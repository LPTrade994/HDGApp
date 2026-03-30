import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from "@expo-google-fonts/inter";
import React, { useEffect, useRef, useState } from "react";
import { AppState, AppStateStatus } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { StatusBar } from "expo-status-bar";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { queryClient } from "@/lib/query-client";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { CartProvider, CartToast } from "@/contexts/CartContext";
import { WishlistProvider } from "@/contexts/WishlistContext";
import { NotificationProvider } from "@/contexts/NotificationContext";
import { RecentlyViewedProvider } from "@/contexts/RecentlyViewedContext";
import { ThemeProvider, useTheme } from "@/contexts/ThemeContext";
import SplashScreenOverlay from "@/components/SplashScreenOverlay";
import { isStripeAvailable } from "@/lib/stripe-available";
import AsyncStorage from "@react-native-async-storage/async-storage";

const PRODUCT_CACHE_KEY = "rq_products_cache_v2";
const PRODUCT_CACHE_MAX_AGE = 12 * 60 * 60 * 1000;
const CACHEABLE_PREFIXES = ["/api/products", "/api/categories", "/api/app-config"];

function isCacheableKey(key: string): boolean {
  return CACHEABLE_PREFIXES.some(prefix => key.startsWith(prefix));
}

async function saveQueryCache() {
  try {
    const entries = queryClient.getQueryCache().getAll()
      .filter(q => {
        const k = q.queryKey[0];
        return typeof k === "string" && isCacheableKey(k) && q.state.data !== undefined;
      })
      .map(q => ({ queryKey: q.queryKey, data: q.state.data }));
    if (entries.length === 0) return;
    await AsyncStorage.setItem(PRODUCT_CACHE_KEY, JSON.stringify({ timestamp: Date.now(), entries }));
  } catch {}
}

async function restoreQueryCache() {
  try {
    const stored = await AsyncStorage.getItem(PRODUCT_CACHE_KEY);
    if (!stored) return;
    const { timestamp, entries } = JSON.parse(stored);
    if (Date.now() - timestamp > PRODUCT_CACHE_MAX_AGE) return;
    for (const { queryKey, data } of entries) {
      if (!queryClient.getQueryData(queryKey)) {
        queryClient.setQueryData(queryKey, data);
      }
    }
  } catch {}
}

let StripeProvider: React.ComponentType<any> = ({ children }: { children: React.ReactNode }) => <>{children}</>;
if (isStripeAvailable) {
  StripeProvider = require("@stripe/stripe-react-native").StripeProvider;
}

SplashScreen.preventAutoHideAsync();

function NotificationWrapper({ children }: { children: React.ReactNode }) {
  const { customer } = useAuth();
  return (
    <NotificationProvider customerId={customer?.id}>
      {children}
    </NotificationProvider>
  );
}

function RootLayoutNav() {
  const { isDark } = useTheme();
  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack screenOptions={{ headerBackTitle: "Back" }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="product/[id]"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="(auth)"
          options={{
            presentation: "modal",
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="orders"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="checkout"
          options={{
            headerShown: false,
            animation: "slide_from_bottom",
          }}
        />
        <Stack.Screen
          name="order-detail"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="edit-profile"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="addresses"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="notifications"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="support"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="about"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="payment-methods"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="google-callback"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="admin"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="my-tickets"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="new-ticket"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="ticket/[id]"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="loyalty-card"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="loyalty-history"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="redeem-points"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const [showSplash, setShowSplash] = useState(true);
  const [stripeKey, setStripeKey] = useState<string>("");
  const [loadProgress, setLoadProgress] = useState(0);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    const prefetchRoutes = [
      "/api/app-config",
      "/api/categories",
      "/api/products?per_page=10&orderby=date&order=desc",
      "/api/products?per_page=10&on_sale=true",
      "/api/products?per_page=10&orderby=popularity&order=desc",
      "/api/products?per_page=20&stock_status=onbackorder&orderby=date&order=desc",
    ];

    (async () => {
      await restoreQueryCache();
      await queryClient.invalidateQueries({
        predicate: (q) => isCacheableKey(q.queryKey[0] as string),
      });
      const total = prefetchRoutes.length;
      let resolved = 0;
      prefetchRoutes.forEach((route) => {
        queryClient
          .prefetchQuery({ queryKey: [route] })
          .finally(() => {
            resolved += 1;
            setLoadProgress(resolved / total);
          });
      });
    })();

    const subscription = AppState.addEventListener("change", (nextState: AppStateStatus) => {
      if (appStateRef.current === "active" && nextState.match(/inactive|background/)) {
        saveQueryCache();
      }
      appStateRef.current = nextState;
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync();
  }, [fontsLoaded]);

  useEffect(() => {
    fetch("/api/stripe/config")
      .then(r => r.json())
      .then(data => { if (data.publishableKey) setStripeKey(data.publishableKey); })
      .catch(() => {});
  }, []);

  if (!fontsLoaded) return null;

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <StripeProvider
            publishableKey={stripeKey}
            merchantIdentifier="merchant.it.hdgaming"
            urlScheme="hdgaming"
          >
            <AuthProvider>
              <NotificationWrapper>
                <CartProvider>
                  <WishlistProvider>
                    <RecentlyViewedProvider>
                      <GestureHandlerRootView style={{ flex: 1 }}>
                        <KeyboardProvider>
                          <RootLayoutNav />
                          <CartToast />
                          {showSplash && (
                            <SplashScreenOverlay
                              progress={loadProgress}
                              onFinish={() => setShowSplash(false)}
                            />
                          )}
                        </KeyboardProvider>
                      </GestureHandlerRootView>
                    </RecentlyViewedProvider>
                  </WishlistProvider>
                </CartProvider>
              </NotificationWrapper>
            </AuthProvider>
          </StripeProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
