import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { notificationApi } from '../services/api';
import { useAuth } from './AuthProvider';

interface NotificationCtx {
  unreadCount: number;
  refetch: () => void;
}

const Ctx = createContext<NotificationCtx>({ unreadCount: 0, refetch: () => {} });

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);

  const refetch = useCallback(async () => {
    if (!user) { setUnreadCount(0); return; }
    try {
      const { data } = await notificationApi.getAll();
      setUnreadCount(Array.isArray(data) ? data.filter((n: any) => !n.isRead).length : 0);
    } catch {
      // non-critical — leave count unchanged
    }
  }, [user]);

  return (
    <Ctx.Provider value={{ unreadCount, refetch }}>
      {children}
    </Ctx.Provider>
  );
}

export function useNotifications() {
  return useContext(Ctx);
}
