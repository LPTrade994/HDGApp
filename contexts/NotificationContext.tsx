import { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode, useRef } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { apiRequest } from '@/lib/query-client';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const PREFS_KEY = 'hdg_notification_prefs';
const TOKEN_KEY = 'hdg_push_token';

export interface NotifPrefs {
  ordersEnabled: boolean;
  promotionsEnabled: boolean;
  newsEnabled: boolean;
}

const defaultPrefs: NotifPrefs = {
  ordersEnabled: true,
  promotionsEnabled: true,
  newsEnabled: true,
};

interface NotificationContextValue {
  permissionGranted: boolean | null;
  prefs: NotifPrefs;
  pushToken: string | null;
  requestPermission: () => Promise<boolean>;
  updatePref: (key: keyof NotifPrefs, value: boolean) => Promise<void>;
  registerToken: (customerId?: number) => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function NotificationProvider({ children, customerId }: { children: ReactNode; customerId?: number }) {
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
  const [prefs, setPrefs] = useState<NotifPrefs>(defaultPrefs);
  const [pushToken, setPushToken] = useState<string | null>(null);
  const notifResponseListener = useRef<Notifications.EventSubscription | null>(null);
  const notifReceivedListener = useRef<Notifications.EventSubscription | null>(null);
  const prefsSyncedRef = useRef(false);

  useEffect(() => {
    init();
    setupListeners();
    handleInitialNotification();

    return () => {
      notifResponseListener.current?.remove();
      notifReceivedListener.current?.remove();
    };
  }, []);

  useEffect(() => {
    if (pushToken && customerId) {
      sendTokenToServer(pushToken, customerId);
    }
  }, [customerId, pushToken]);

  useEffect(() => {
    if (pushToken && !prefsSyncedRef.current) {
      prefsSyncedRef.current = true;
      syncPrefsToServer(prefs, pushToken);
    }
  }, [pushToken]);

  async function init() {
    const loadedPrefs = await loadPrefs();
    await checkPermissionAndRegister(loadedPrefs);
  }

  async function handleInitialNotification() {
    if (Platform.OS === 'web') return;
    try {
      const lastResponse = await Notifications.getLastNotificationResponseAsync();
      if (lastResponse) {
        handleNotificationResponse(lastResponse);
      }
    } catch {}
  }

  function handleNotificationResponse(response: Notifications.NotificationResponse) {
    const data = response.notification.request.content.data;
    if (!data) return;
    const screen = data.screen as string | undefined;
    setTimeout(() => {
      if (data.ticketId) {
        router.push(`/ticket/${data.ticketId}` as any);
      } else if (screen === 'order-detail' && data.orderId) {
        router.push({ pathname: '/order-detail', params: { id: String(data.orderId) } });
      } else if (screen === 'product' && data.productId) {
        router.push({ pathname: '/product/[id]', params: { id: String(data.productId) } });
      } else if (screen === 'orders') {
        router.push('/orders');
      } else if (screen === 'search') {
        router.push('/(tabs)/search');
      }
    }, 500);
  }

  function setupListeners() {
    notifReceivedListener.current = Notifications.addNotificationReceivedListener(notification => {
      const data = notification.request.content.data;
      if (data?.badge !== undefined) {
        Notifications.setBadgeCountAsync(data.badge as number);
      }
    });

    notifResponseListener.current = Notifications.addNotificationResponseReceivedListener(response => {
      handleNotificationResponse(response);
    });
  }

  async function checkPermissionAndRegister(currentPrefs: NotifPrefs) {
    if (Platform.OS === 'web') {
      setPermissionGranted(true);
      return;
    }

    const { status } = await Notifications.getPermissionsAsync();
    const granted = status === 'granted';
    setPermissionGranted(granted);

    if (granted) {
      await obtainAndRegisterToken(customerId, currentPrefs);
    } else {
      const storedToken = await AsyncStorage.getItem(TOKEN_KEY);
      if (storedToken) {
        setPushToken(storedToken);
      }
    }
  }

  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (Platform.OS === 'web') {
      setPermissionGranted(true);
      return true;
    }

    const { status } = await Notifications.requestPermissionsAsync();
    const granted = status === 'granted';
    setPermissionGranted(granted);

    if (granted) {
      await obtainAndRegisterToken(customerId, prefs);
    }

    return granted;
  }, [customerId, prefs]);

  async function obtainAndRegisterToken(custId?: number, currentPrefs?: NotifPrefs) {
    if (Platform.OS === 'web') return;

    const isExpoGo = Constants.appOwnership === 'expo';
    if (isExpoGo) {
      const storedToken = await AsyncStorage.getItem(TOKEN_KEY);
      if (storedToken) {
        setPushToken(storedToken);
      }
      return;
    }

    try {
      const tokenData = await Notifications.getExpoPushTokenAsync({
        projectId: Constants.expoConfig?.extra?.eas?.projectId,
      });
      const token = tokenData.data;
      setPushToken(token);
      await AsyncStorage.setItem(TOKEN_KEY, token);
      await sendTokenToServer(token, custId);
      if (currentPrefs) {
        await syncPrefsToServer(currentPrefs, token);
        prefsSyncedRef.current = true;
      }
    } catch (e) {
      console.log('Push token registration failed:', e);
      const storedToken = await AsyncStorage.getItem(TOKEN_KEY);
      if (storedToken) {
        setPushToken(storedToken);
        await sendTokenToServer(storedToken, custId);
      }
    }
  }

  const registerToken = useCallback(async (custId?: number) => {
    await obtainAndRegisterToken(custId, prefs);
  }, [prefs]);

  async function sendTokenToServer(token: string, custId?: number) {
    try {
      await apiRequest('POST', '/api/push-token', {
        token,
        platform: Platform.OS,
        customer_id: custId || null,
      });
    } catch (e) {
      console.log('Failed to send push token to server:', e);
    }
  }

  async function syncPrefsToServer(prefsToSync: NotifPrefs, token: string) {
    try {
      await apiRequest('POST', '/api/push-token/prefs', {
        token,
        prefs: prefsToSync,
      });
    } catch {}
  }

  async function loadPrefs(): Promise<NotifPrefs> {
    try {
      const stored = await AsyncStorage.getItem(PREFS_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        setPrefs(parsed);
        return parsed;
      }
    } catch {}
    return defaultPrefs;
  }

  const updatePref = useCallback(async (key: keyof NotifPrefs, value: boolean) => {
    setPrefs(prev => {
      const updated = { ...prev, [key]: value };
      AsyncStorage.setItem(PREFS_KEY, JSON.stringify(updated));
      if (pushToken) {
        syncPrefsToServer(updated, pushToken);
      }
      return updated;
    });
  }, [pushToken]);

  const value = useMemo(() => ({
    permissionGranted,
    prefs,
    pushToken,
    requestPermission,
    updatePref,
    registerToken,
  }), [permissionGranted, prefs, pushToken, requestPermission, updatePref, registerToken]);

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) throw new Error('useNotifications must be used within NotificationProvider');
  return context;
}
