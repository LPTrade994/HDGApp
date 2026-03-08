import { Platform } from 'react-native';

let available = false;
if (Platform.OS !== 'web') {
  try {
    require('@stripe/stripe-react-native');
    available = true;
  } catch (e) {
    available = false;
  }
}

export const isStripeAvailable = available;
