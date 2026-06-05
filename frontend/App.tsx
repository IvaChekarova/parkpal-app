import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from './src/providers/ThemeProvider';
import { AuthProvider } from './src/providers/AuthProvider';
import { CurrencyProvider } from './src/providers/CurrencyProvider';
import { PaymentMethodsProvider } from './src/providers/PaymentMethodsProvider';
import { NotificationProvider } from './src/providers/NotificationProvider';
import AppNavigator from './src/navigation/AppNavigator';
import './src/i18n';

function AppContent() {
  const { isDark } = useTheme();
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <NavigationContainer>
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
