import { createContext, useContext, useState, useEffect, useMemo, useCallback, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiRequest } from '@/lib/query-client';

interface CustomerMeta {
  id?: number;
  key: string;
  value: string;
}

interface Customer {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  avatar_url: string;
  meta_data?: CustomerMeta[];
  billing: {
    first_name: string;
    last_name: string;
    company: string;
    address_1: string;
    address_2: string;
    city: string;
    state: string;
    postcode: string;
    country: string;
    email: string;
    phone: string;
  };
  shipping: {
    first_name: string;
    last_name: string;
    company: string;
    address_1: string;
    address_2: string;
    city: string;
    state: string;
    postcode: string;
    country: string;
  };
}

interface AuthContextValue {
  customer: Customer | null;
  isLoading: boolean;
  isLoggedIn: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: (email: string, firstName: string, lastName: string, googleId: string) => Promise<void>;
  loginWithCustomerData: (data: Customer) => Promise<void>;
  register: (email: string, firstName: string, lastName: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateCustomer: (data: Partial<Customer>) => Promise<void>;
  refreshCustomer: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadStoredCustomer();
  }, []);

  async function loadStoredCustomer() {
    try {
      const stored = await AsyncStorage.getItem('hdg_customer');
      if (stored) {
        const parsed = JSON.parse(stored);
        setCustomer(parsed);
        syncFromWooCommerce(parsed.id);
      }
    } catch (e) {
      console.error('Failed to load customer:', e);
    } finally {
      setIsLoading(false);
    }
  }

  async function syncFromWooCommerce(customerId: number) {
    try {
      const res = await apiRequest('GET', `/api/customers/${customerId}`);
      const data = await res.json();
      if (data && data.id) {
        setCustomer(data);
        await AsyncStorage.setItem('hdg_customer', JSON.stringify(data));
      }
    } catch (e) {
      console.error('Failed to sync customer:', e);
    }
  }

  async function login(email: string, password: string) {
    const res = await apiRequest('POST', '/api/auth/login', { email, password });
    const data = await res.json();
    if (res.status === 404) throw new Error('Account non trovato');
    if (res.status === 401) throw new Error(data.error || 'Password errata');
    if (!res.ok) throw new Error(data.error || 'Errore di login');
    setCustomer(data);
    await AsyncStorage.setItem('hdg_customer', JSON.stringify(data));
  }

  async function loginWithGoogle(email: string, firstName: string, lastName: string, googleId: string) {
    const res = await apiRequest('POST', '/api/auth/google', {
      email,
      first_name: firstName,
      last_name: lastName,
      google_id: googleId,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Errore login Google');
    setCustomer(data);
    await AsyncStorage.setItem('hdg_customer', JSON.stringify(data));
  }

  async function loginWithCustomerData(data: Customer) {
    setCustomer(data);
    await AsyncStorage.setItem('hdg_customer', JSON.stringify(data));
  }

  async function register(email: string, firstName: string, lastName: string, password: string) {
    const res = await apiRequest('POST', '/api/auth/register', {
      email,
      first_name: firstName,
      last_name: lastName,
      password,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Errore di registrazione');
    setCustomer(data);
    await AsyncStorage.setItem('hdg_customer', JSON.stringify(data));
  }

  async function logout() {
    setCustomer(null);
    await AsyncStorage.removeItem('hdg_customer');
  }

  const updateCustomer = useCallback(async (data: Partial<Customer>) => {
    if (!customer) return;
    const res = await apiRequest('PUT', `/api/customers/${customer.id}`, data);
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Errore aggiornamento');
    }
    const updated = await res.json();
    setCustomer(updated);
    await AsyncStorage.setItem('hdg_customer', JSON.stringify(updated));
  }, [customer]);

  const refreshCustomer = useCallback(async () => {
    if (!customer) return;
    await syncFromWooCommerce(customer.id);
  }, [customer]);

  const value = useMemo(() => ({
    customer,
    isLoading,
    isLoggedIn: !!customer,
    login,
    loginWithGoogle,
    loginWithCustomerData,
    register,
    logout,
    updateCustomer,
    refreshCustomer,
  }), [customer, isLoading, updateCustomer, refreshCustomer]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
