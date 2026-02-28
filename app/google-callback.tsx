import { useEffect, useState } from 'react';
import { StyleSheet, Text, View, ActivityIndicator, Platform } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { getApiUrl } from '@/lib/query-client';

export default function GoogleCallbackScreen() {
  const params = useLocalSearchParams<{ code?: string }>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!params.code) {
      setError('Codice di autorizzazione mancante');
      return;
    }
    exchangeCode(params.code);
  }, [params.code]);

  const exchangeCode = async (code: string) => {
    try {
      const baseUrl = getApiUrl();
      const domain = Platform.OS === 'web' ? window.location.hostname : '';
      const redirectUri = `https://${domain}/google-callback`;

      const res = await fetch(`${baseUrl}/api/auth/google/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, redirect_uri: redirectUri }),
      });

      const data = await res.json();
      if (!res.ok || !data.token) {
        setError(data.error || 'Errore durante il login');
        return;
      }

      if (Platform.OS === 'web') {
        window.location.href = `hdgaming://oauth-callback?token=${data.token}`;
      }
    } catch (e: any) {
      setError(e.message || 'Errore di rete');
    }
  };

  if (error) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#EE3124" />
      <Text style={styles.text}>Accesso in corso...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 20,
  },
  text: {
    marginTop: 16,
    fontSize: 16,
    color: '#333',
  },
  errorText: {
    fontSize: 16,
    color: '#EE3124',
    textAlign: 'center',
  },
});
