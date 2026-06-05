import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { useTheme } from '../../providers/ThemeProvider';
import { adminApi } from '../../services/api';
import { Badge } from '../../components/ui/Badge';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme/colors';

export default function AdminUsersScreen({ navigation }: any) {
  const { colors } = useTheme();
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useFocusEffect(useCallback(() => { load(); }, []));

  const load = async () => {
    try {
      setLoading(true);
      const { data } = await adminApi.getUsers();
      setUsers(data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const roleVariant: any = { DRIVER: 'info', OWNER: 'success', ADMIN: 'warning' };

  const filtered = users.filter(u =>
    u.fullName?.toLowerCase().includes(search.toLowerCase()) ||
    u.email?.toLowerCase().includes(search.toLowerCase())
  );

  const renderItem = ({ item: u }: any) => (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.cardRow}>
        <View style={[styles.avatar, { backgroundColor: Colors.primary + '20' }]}>
          <Text style={[styles.avatarText, { color: Colors.primary }]}>
            {u.fullName?.[0]?.toUpperCase() || '?'}
          </Text>
        </View>
        <View style={styles.info}>
          <Text style={[styles.name, { color: colors.text }]}>{u.fullName}</Text>
          <Text style={[styles.email, { color: colors.textSecondary }]}>{u.email}</Text>
          <Text style={[styles.date, { color: colors.textMuted }]}>Joined {format(new Date(u.createdAt), 'dd MMM yyyy')}</Text>
        </View>
        <Badge label={u.role} variant={roleVariant[u.role] || 'info'} size="sm" />
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>Users</Text>
        <View style={{ width: 22 }} />
      </View>

      <View style={[styles.searchBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Ionicons name="search-outline" size={16} color={colors.textMuted} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Search by name or email..."
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: Spacing.xl, gap: Spacing.md }}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <Text style={[styles.count, { color: colors.textSecondary }]}>{filtered.length} users</Text>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.xl, paddingVertical: Spacing.lg, borderBottomWidth: 1 },
  title: { ...Typography.screenTitle },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, margin: Spacing.xl, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
  searchInput: { flex: 1, ...Typography.body },
  count: { ...Typography.caption, marginBottom: Spacing.sm },
  card: { borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.lg },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontWeight: '700', fontSize: 18 },
  info: { flex: 1 },
  name: { ...Typography.bodyMedium },
  email: { ...Typography.caption, marginTop: 2 },
  date: { ...Typography.caption, marginTop: 2 },
});
