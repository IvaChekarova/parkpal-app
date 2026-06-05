import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Currency = 'EUR' | 'MKD' | 'USD';

const RATES: Record<Currency, number> = {
  EUR: 1,
  MKD: 61.5,
  USD: 1.09,
};

const SYMBOLS: Record<Currency, string> = {
  EUR: '€',
  MKD: 'ден',
  USD: '$',
};

interface CurrencyContextType {
  currency: Currency;
  setCurrency: (c: Currency) => void;
  formatPrice: (eur: number) => string;
  convertPrice: (eur: number) => number;
  symbol: string;
}

const CurrencyContext = createContext<CurrencyContextType>({
  currency: 'EUR',
  setCurrency: () => {},
  formatPrice: (e) => `€${e.toFixed(2)}`,
  convertPrice: (e) => e,
  symbol: '€',
});

export const CurrencyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currency, setCurrencyState] = useState<Currency>('EUR');

  useEffect(() => {
    AsyncStorage.getItem('parkpal_currency').then(saved => {
      if (saved === 'EUR' || saved === 'MKD' || saved === 'USD') setCurrencyState(saved);
    });
  }, []);

  const setCurrency = async (c: Currency) => {
    setCurrencyState(c);
    await AsyncStorage.setItem('parkpal_currency', c);
  };

  const convertPrice = (eur: number) => eur * RATES[currency];

  const formatPrice = (eur: number) => {
    const converted = convertPrice(eur);
    const symbol = SYMBOLS[currency];
    if (currency === 'MKD') return `${Math.round(converted)} ${symbol}`;
    return `${symbol}${converted.toFixed(2)}`;
  };

  return (
    <CurrencyContext.Provider value={{ currency, setCurrency, formatPrice, convertPrice, symbol: SYMBOLS[currency] }}>
      {children}
    </CurrencyContext.Provider>
  );
};

export const useCurrency = () => useContext(CurrencyContext);
