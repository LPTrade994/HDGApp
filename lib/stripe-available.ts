import { NativeModules, Platform } from 'react-native';

export const isStripeAvailable: boolean =
  Platform.OS !== 'web' && !!NativeModules.StripeSdk;
