import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as ExpoLinking from 'expo-linking';
import { ThemeProvider, useTheme } from './src/providers/ThemeProvider';
import { AuthProvider } from './src/providers/AuthProvider';
import { CurrencyProvider } from './src/providers/CurrencyProvider';
import { PaymentMethodsProvider } from './src/providers/PaymentMethodsProvider';
import { NotificationProvider } from './src/providers/NotificationProvider';
import AppNavigator from './src/navigation/AppNavigator';
import './src/i18n';

// ExpoLinking.createURL('/') returns the correct base for the current environment:
//   Expo Go (dev):  exp://192.168.x.x:8081/--/
//   Standalone app: parkpal:///
const linking = {
  prefixes: [
    'parkpal://',
    ExpoLinking.createURL('/'),   // resolves to exp://localhost:8081/-- in Expo Go
    'exp://localhost:8081',       // explicit fallback for simulator browser clicks
  ],
  config: {
    screens: {
      ResetPassword: 'reset-password',
      ForgotPassword: 'forgot-password',
    },
  },
};

function AppContent() {
  const { isDark } = useTheme();
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <NavigationContainer linking={linking}>
        <AppNavigator />
      </NavigationContainer>
      <Toast />
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <CurrencyProvider>
            <PaymentMethodsProvider>
              <NotificationProvider>
                <AppContent />
              </NotificationProvider>
            </PaymentMethodsProvider>
          </CurrencyProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
