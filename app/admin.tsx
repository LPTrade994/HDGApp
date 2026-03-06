import { useEffect, useState, useMemo } from 'react';
import { Platform, View, Text, StyleSheet, Pressable } from 'react-native';
import { router } from 'expo-router';
import { getApiUrl } from '@/lib/query-client';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeContext';
import { ThemeColors } from '@/constants/colors';

export default function AdminPage() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const apiUrl = getApiUrl();
  const adminUrl = `${apiUrl}admin`;

  if (Platform.OS === 'web') {
    return (
      <View style={styles.container}>
        <iframe
          src={adminUrl}
          style={{
            width: '100%',
            height: '100%',
            border: 'none',
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
          } as any}
          allow="clipboard-write"
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Pressable style={styles.backBtn} onPress={() => router.back()}>
        <Ionicons name="arrow-back" size={22} color={colors.text} />
      </Pressable>
      <Text style={styles.text}>Il pannello admin è accessibile solo da browser web.</Text>
      <Text style={styles.subText}>Apri il link nel browser del computer.</Text>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  backBtn: {
    position: 'absolute',
    top: 60,
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  text: {
    fontSize: 16,
    fontFamily: 'Inter_500Medium',
    color: colors.text,
    textAlign: 'center',
    marginTop: 100,
    paddingHorizontal: 24,
  },
  subText: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    paddingHorizontal: 24,
  },
});
