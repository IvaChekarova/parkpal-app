import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../../providers/ThemeProvider';
import { useNotifications } from '../../providers/NotificationProvider';
import { notificationApi } from '../../services/api';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme/colors';
import { useTranslation } from 'react-i18next';

interface AppNotification {
  id: string;
  title: string;
  body: string;
  type: string;
  isRead: boolean;
  createdAt: string;
  data?: Record<string, any>;
}

// Icon and accent colour for each notification type
const TYPE_STYLE: Record<string, { icon: string; color: string }> = {
  // Driver — reservation lifecycle
  RESERVATION_CONFIRMED:        { icon: 'checkmark-circle-outline',   color: Colors.success  },
  RESERVATION_CANCELLED:        { icon: 'close-circle-outline',       color: Colors.error    },
  RESERVATION_STARTS_SOON:      { icon: 'time-outline',               color: Colors.warning  },
  RESERVATION_EXPIRED:          { icon: 'timer-outline',              color: Colors.error    },
  ENTRY_WINDOW_OPEN:            { icon: 'enter-outline',              color: Colors.success  },
  ENTRY_WINDOW_EXPIRING:        { icon: 'warning-outline',            color: Colors.warning  },
  // Driver — payment & ticket
  PAYMENT_SUCCESSFUL:           { icon: 'card-outline',               color: Colors.success  },
  PAYMENT_FAILED:               { icon: 'alert-circle-outline',       color: Colors.error    },
  QR_TICKET_READY:              { icon: 'qr-code-outline',            color: Colors.primary  },
  QR_TICKET_GENERATED:          { icon: 'qr-code-outline',            color: Colors.primary  },
  // Owner — listing lifecycle
  LISTING_SUBMITTED:            { icon: 'cloud-upload-outline',       color: Colors.primary  },
  LISTING_APPROVED:             { icon: 'checkmark-circle-outline',   color: Colors.success  },
  LISTING_REJECTED:             { icon: 'close-circle-outline',       color: Colors.error    },
  // Owner — reservations & payments
  NEW_RESERVATION:              { icon: 'calendar-outline',           color: Colors.primary  },
  OWNER_RESERVATION_CANCELLED:  { icon: 'close-circle-outline',       color: Colors.warning  },
  PAYMENT_RECEIVED:             { icon: 'cash-outline',               color: Colors.success  },
  NEW_REVIEW:                   { icon: 'star-outline',               color: Colors.warning  },
  // System
  SYSTEM:                       { icon: 'information-circle-outline', color: '#94A3B8'       },
};

const DEFAULT_STYLE = { icon: 'notifications-outline', color: '#94A3B8' };

function timeAgo(iso: string, t: (k: string, o?: any) => string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return t('justNow');
  if (mins < 60) return t('minutesAgo', { count: mins });
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return t('hoursAgo', { count: hrs });
  return t('daysAgo', { count: Math.floor(hrs / 24) });
}

export default function NotificationsScreen({ navigation }: any) {
  const { colors, isDark } = useTheme();
  const { t, i18n } = useTranslation();
  const { refetch: refetchCount } = useNotifications();

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const { data } = await notificationApi.getAll();
      // Filter out soft-dismissed notifications
      const all = Array.isArray(data) ? data : [];
      setNotifications(all.filter((n: AppNotification) => !n.data?.dismissed));
    } catch {
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    setLoading(true);
    load();
  }, [load]));

  // Prefer i18n translation (supports MK); fall back to stored English text
  const getText = (item: AppNotification) => {
    const d = item.data ?? {};
    const tk = `notifTitle_${item.type}`;
    const bk = `notifBody_${item.type}`;
    return {
      title: i18n.exists(tk) ? String(t(tk)) : item.title,
      body:  i18n.exists(bk) ? String(t(bk, d)) : item.body,
    };
  };

  const markRead = async (id: string) => {
    try {
      await notificationApi.markRead(id);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
      refetchCount();
    } catch {}
  };

  const markAllRead = async () => {
    try {
      await notificationApi.markAllRead();
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
      refetchCount();
    } catch {}
  };

  const remove = async (id: string) => {
    try {
      await notificationApi.remove(id); // soft-dismiss on backend
      setNotifications(prev => prev.filter(n => n.id !== id)); // hide immediately in UI
      refetchCount();
    } catch {}
  };

  const unread = notifications.filter(n => !n.isRead).length;

  const renderItem = ({ item }: { item: AppNotification }) => {
    const style  = TYPE_STYLE[item.type] ?? DEFAULT_STYLE;
    const { title, body } = getText(item);
    return (
      <TouchableOpacity
        onPress={() => !item.isRead && markRead(item.id)}
        activeOpacity={0.85}
        style={[
          styles.row,
          { borderColor: item.isRead ? colors.border : style.color + '50' },
          { backgroundColor: item.isRead ? colors.surface : style.color + '08' },
          isDark ? Shadows.dark.card : Shadows.light.card,
        ]}
      >
        {!item.isRead && <View style={[styles.unreadDot, { backgroundColor: style.color }]} />}

        <View style={[styles.iconWrap, { backgroundColor: style.color + '18' }]}>
          <Ionicons name={style.icon as any} size={22} color={style.color} />
        </View>

        <View style={styles.textWrap}>
          <View style={styles.rowTop}>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>{title}</Text>
            <Text style={[styles.time, { color: colors.textMuted }]}>{timeAgo(item.createdAt, t)}</Text>
          </View>
          <Text style={[styles.body, { color: colors.textSecondary }]} numberOfLines={2}>{body}</Text>
        </View>

        <TouchableOpacity
          onPress={() => remove(item.id)}
          style={styles.deleteBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="close" size={16} color={colors.textMuted} />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>{t('notifications')}</Text>
        {unread > 0 ? (
          <TouchableOpacity onPress={markAllRead}>
            <Text style={[styles.markAll, { color: Colors.primary }]}>{t('markAllRead')}</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 72 }} />
        )}
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 48 }} />
      ) : notifications.length === 0 ? (
        <View style={styles.empty}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceAlt }]}>
            <Ionicons name="notifications-off-outline" size={36} color={colors.textMuted} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('noNotifications')}</Text>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={n => n.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md, borderBottomWidth: 1,
  },
  headerTitle: { ...Typography.sectionTitle },
  markAll: { ...Typography.caption, fontWeight: '600' },
  list: { padding: Spacing.xl, gap: Spacing.sm, paddingBottom: 32 },

  row: {
    flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md,
    padding: Spacing.lg, borderRadius: BorderRadius.xl, borderWidth: 1, position: 'relative',
  },
  unreadDot: {
    position: 'absolute', top: Spacing.lg + 2, left: 6,
    width: 6, height: 6, borderRadius: 3,
  },
  iconWrap: {
    width: 44, height: 44, borderRadius: BorderRadius.lg,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  textWrap: { flex: 1 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 },
  title: { ...Typography.bodyMedium, flex: 1 },
  time: { ...Typography.caption, marginLeft: Spacing.sm },
  body: { ...Typography.body },
  deleteBtn: { padding: 2, flexShrink: 0 },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md, paddingBottom: 80 },
  emptyIcon: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { ...Typography.sectionTitle },
});
