import { createContext, useContext, useState, useEffect, useMemo, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiRequest } from '@/lib/query-client';

interface Customer {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  avatar_url: string;
  billing: any;
  shipping: any;
}

interface AuthContextValue {
  customer: Customer | null;
  isLoading: boolean;
  isLoggedIn: boolean;
  login: (email: string) => Promise<void>;
  register: (email: string, firstName: string, lastName: string) => Promise<void>;
  logout: () => Promise<void>;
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
        setCustomer(JSON.parse(stored));
      }
    } catch (e) {
      console.error('Failed to load customer:', e);
    } finally {
      setIsLoading(false);
    }
  }

  async function login(email: string) {
    const res = await apiRequest('POST', '/api/auth/login', { email });
    const data = await res.json();
    setCustomer(data);
    await AsyncStorage.setItem('hdg_customer', JSON.stringify(data));
  }

  async function register(email: string, firstName: string, lastName: string) {
    const res = await apiRequest('POST', '/api/auth/register', {
      email,
      first_name: firstName,
      last_name: lastName,
    });
    const data = await res.json();
    setCustomer(data);
    await AsyncStorage.setItem('hdg_customer', JSON.stringify(data));
  }

  async function logout() {
    setCustomer(null);
    await AsyncStorage.removeItem('hdg_customer');
  }

  const value = useMemo(() => ({
    customer,
    isLoading,
    isLoggedIn: !!customer,
    login,
    register,
    logout,
  }), [customer, isLoading]);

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
