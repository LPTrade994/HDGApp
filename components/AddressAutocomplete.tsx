import { useState, useRef, useCallback } from 'react';
import { StyleSheet, Text, View, TextInput, Pressable, ActivityIndicator, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Colors from '@/constants/colors';
import { getApiUrl } from '@/lib/query-client';

interface AddressResult {
  address_1: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
}

interface Prediction {
  description: string;
  place_id: string;
}

interface Props {
  onSelect: (address: AddressResult) => void;
  focusedField: string | null;
  onFocusChange: (field: string | null) => void;
}

export default function AddressAutocomplete({ onSelect, focusedField, onFocusChange }: Props) {
  const [query, setQuery] = useState('');
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [loading, setLoading] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFocused = focusedField === 'address_search';

  const [noResults, setNoResults] = useState(false);

  const searchPlaces = useCallback(async (input: string) => {
    if (input.length < 3) {
      setPredictions([]);
      setNoResults(false);
      return;
    }
    setLoading(true);
    setNoResults(false);
    try {
      const baseUrl = getApiUrl();
      const url = new URL('/api/places/autocomplete', baseUrl);
      url.searchParams.set('input', input);
      const res = await fetch(url.toString());
      const data = await res.json();
      const results = data.predictions || [];
      setPredictions(results);
      setNoResults(results.length === 0);
    } catch (e) {
      setPredictions([]);
      setNoResults(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleChangeText = (text: string) => {
    setQuery(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => searchPlaces(text), 300);
  };

  const handleSelect = async (prediction: Prediction) => {
    setSelecting(true);
    setQuery(prediction.description);
    setPredictions([]);
    try {
      const baseUrl = getApiUrl();
      const url = new URL('/api/places/details', baseUrl);
      url.searchParams.set('place_id', prediction.place_id);
      const res = await fetch(url.toString());
      const data = await res.json();
      onSelect({
        address_1: data.address_1 || '',
        city: data.city || '',
        state: data.state || '',
        postcode: data.postcode || '',
        country: data.country || 'IT',
      });
    } catch (e) {
    } finally {
      setSelecting(false);
    }
  };

  const handleClear = () => {
    setQuery('');
    setPredictions([]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.searchRow}>
        <View style={[styles.inputWrap, isFocused && styles.inputWrapFocused]}>
          <Ionicons name="search" size={16} color={Colors.dark.textTertiary} style={styles.searchIcon} />
          <TextInput
            style={styles.input}
            value={query}
            onChangeText={handleChangeText}
            placeholder="Cerca indirizzo..."
            placeholderTextColor={Colors.dark.textTertiary}
            autoCapitalize="words"
            autoCorrect={false}
            onFocus={() => onFocusChange('address_search')}
            onBlur={() => onFocusChange(null)}
          />
          {loading && <ActivityIndicator size="small" color={Colors.dark.accent} style={styles.loadingIcon} />}
          {selecting && <ActivityIndicator size="small" color={Colors.dark.accent} style={styles.loadingIcon} />}
          {query.length > 0 && !loading && !selecting && (
            <Pressable onPress={handleClear} style={styles.clearBtn} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={Colors.dark.textTertiary} />
            </Pressable>
          )}
        </View>
      </View>

      {predictions.length > 0 && (
        <View style={styles.dropdown}>
          {predictions.map((p, index) => (
            <Pressable
              key={p.place_id}
              style={[styles.predictionItem, index < predictions.length - 1 && styles.predictionBorder]}
              onPress={() => handleSelect(p)}
            >
              <Ionicons name="location-outline" size={16} color={Colors.dark.accent} />
              <Text style={styles.predictionText} numberOfLines={2}>{p.description}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {noResults && !loading && query.length >= 3 && predictions.length === 0 && (
        <Text style={styles.noResults}>Nessun indirizzo trovato</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    zIndex: 10,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.dark.card,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.dark.border,
    paddingHorizontal: 12,
  },
  inputWrapFocused: {
    borderColor: Colors.dark.accent,
  },
  searchIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.text,
  },
  loadingIcon: {
    marginLeft: 8,
  },
  clearBtn: {
    marginLeft: 8,
    padding: 2,
  },
  dropdown: {
    backgroundColor: Colors.dark.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    marginTop: 6,
  },
  predictionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  predictionBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  predictionText: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.text,
    lineHeight: 20,
  },
  noResults: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: Colors.dark.textTertiary,
    textAlign: 'center',
    paddingVertical: 8,
  },
});
