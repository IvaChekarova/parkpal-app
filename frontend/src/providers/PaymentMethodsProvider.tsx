// This is a simulated payment method storage for demo purposes only.
// Only safe display metadata is stored — never the full card number or CVV.
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CardBrand } from '../utils/cardValidation';
import { useAuth } from './AuthProvider';

export interface SavedCard {
  id: string;
  cardholderName: string;
  brand: CardBrand;
  last4: string;
  expiryMonth: number;
  expiryYear: number;
  isDefault: boolean;
  createdAt: string;
}

interface PaymentMethodsCtx {
  cards: SavedCard[];
  loading: boolean;
  addCard: (card: Omit<SavedCard, 'id' | 'isDefault' | 'createdAt'>) => Promise<SavedCard>;
  removeCard: (id: string) => Promise<void>;
  setDefault: (id: string) => Promise<void>;
}

const Ctx = createContext<PaymentMethodsCtx | null>(null);

// Each user gets their own isolated key so cards are never shared between accounts.
const storageKey = (userId: string) => `parkpal_payment_methods_${userId}`;

export function PaymentMethodsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [cards, setCards] = useState<SavedCard[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Reset and reload whenever the logged-in user changes (including logout)
    setCards([]);
    if (!user) { setLoading(false); return; }
    setLoading(true);
    AsyncStorage.getItem(storageKey(user.id))
      .then(raw => { if (raw) setCards(JSON.parse(raw)); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user?.id]);

  const persist = async (updated: SavedCard[]) => {
    if (!user) return;
    await AsyncStorage.setItem(storageKey(user.id), JSON.stringify(updated));
    setCards(updated);
  };

  const addCard = async (card: Omit<SavedCard, 'id' | 'isDefault' | 'createdAt'>): Promise<SavedCard> => {
    const isFirst = cards.length === 0;
    const newCard: SavedCard = {
      ...card,
      id: `card_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      isDefault: isFirst,
      createdAt: new Date().toISOString(),
    };
    await persist([...cards, newCard]);
    return newCard;
  };

  const removeCard = async (id: string) => {
    let updated = cards.filter(c => c.id !== id);
    if (updated.length > 0 && !updated.some(c => c.isDefault)) {
      updated = updated.map((c, i) => ({ ...c, isDefault: i === 0 }));
    }
    await persist(updated);
  };

  const setDefault = async (id: string) => {
    await persist(cards.map(c => ({ ...c, isDefault: c.id === id })));
  };

  return (
    <Ctx.Provider value={{ cards, loading, addCard, removeCard, setDefault }}>
      {children}
    </Ctx.Provider>
  );
}

export function usePaymentMethods(): PaymentMethodsCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('usePaymentMethods must be inside PaymentMethodsProvider');
  return ctx;
}
