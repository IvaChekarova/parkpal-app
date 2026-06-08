import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../services/api';

interface User {
  id: string;
  fullName: string;
  email: string;
  role: 'DRIVER' | 'OWNER' | 'ADMIN';
  status?: 'ACTIVE' | 'SUSPENDED';
  profileImageUrl?: string;
  phoneNumber?: string;
  createdAt: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string, role?: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (data: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null, token: null, isLoading: true, isAuthenticated: false,
  login: async () => {}, register: async () => {}, logout: async () => {}, updateUser: () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadStoredAuth();
  }, []);

  const loadStoredAuth = async () => {
    try {
      const [storedToken, storedUser] = await Promise.all([
        AsyncStorage.getItem('parkpal_token'),
        AsyncStorage.getItem('parkpal_user'),
      ]);
      if (storedToken && storedUser) {
        setToken(storedToken);
        setUser(JSON.parse(storedUser));
        api.defaults.headers.common['Authorization'] = `Bearer ${storedToken}`;
      }
    } catch (e) {
      console.error('Failed to load auth:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (email: string, password: string) => {
    const { data } = await api.post('/auth/login', { email, password });
    await saveAuth(data.token, data.user);
  };

  const register = async (fullName: string, email: string, password: string, role = 'DRIVER') => {
    const { data } = await api.post('/auth/register', { fullName, email, password, role });
    await saveAuth(data.token, data.user);
  };

  const saveAuth = async (newToken: string, newUser: User) => {
    setToken(newToken);
    setUser(newUser);
    api.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
    await Promise.all([
      AsyncStorage.setItem('parkpal_token', newToken),
      AsyncStorage.setItem('parkpal_user', JSON.stringify(newUser)),
    ]);
  };

  const logout = async () => {
    setToken(null);
    setUser(null);
    delete api.defaults.headers.common['Authorization'];
    await Promise.all([
      AsyncStorage.removeItem('parkpal_token'),
      AsyncStorage.removeItem('parkpal_user'),
    ]);
  };

  const updateUser = (data: Partial<User>) => {
    if (user) {
      const updated = { ...user, ...data };
      setUser(updated);
      AsyncStorage.setItem('parkpal_user', JSON.stringify(updated));
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, isAuthenticated: !!token, login, register, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
