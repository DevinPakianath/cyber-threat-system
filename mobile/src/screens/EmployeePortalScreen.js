import React, { useState, useEffect, useCallback, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AuthContext } from '../context/AuthContext';
import API from '../api/client';
import { colors } from '../theme/colors';
import HeaderBar from '../components/HeaderBar';
import StatCard from '../components/StatCard';
import LogItemCard from '../components/LogItemCard';

export default function EmployeePortalScreen() {
  const { user, logout } = useContext(AuthContext);

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchMyLogs = useCallback(async (isPull = false) => {
    if (isPull) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const res = await API.get('/logs/my?limit=30');
      setLogs(res.data.logs || []);
    } catch (err) {
      if (err.response?.status === 401) {
        logout();
      } else {
        setError('Personal login activity is currently unavailable. Pull to retry.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [logout]);

  useEffect(() => {
    fetchMyLogs();
  }, [fetchMyLogs]);

  const safeCount = logs.filter((l) => l.riskStatus === 'Safe').length;
  const flaggedCount = logs.filter(
    (l) => l.riskStatus === 'Suspicious' || l.riskStatus === 'Dangerous'
  ).length;

  return (
    <View style={styles.container}>
      <HeaderBar
        title="My Security"
        subtitle="Employee Account Portal"
        onRefresh={() => fetchMyLogs(false)}
        loading={loading}
        user={user}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchMyLogs(true)}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        <View style={styles.noticeCard}>
          <Feather name="user-check" size={22} color={colors.safe} />
          <View style={{ flex: 1 }}>
            <Text style={styles.noticeTitle}>Authenticated Employee Account</Text>
            <Text style={styles.noticeDesc}>
              Your personal login events are monitored by CTI Guard. Administrative and team logs are restricted to Managers and Admins.
            </Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <StatCard title="My Logins" value={logs.length} iconName="list" type="default" />
          <StatCard title="Safe" value={safeCount} iconName="check-circle" type="safe" />
          <StatCard
            title="Flagged"
            value={flaggedCount}
            iconName="alert-triangle"
            type={flaggedCount > 0 ? 'dangerous' : 'default'}
          />
        </View>

        {error ? (
          <TouchableOpacity style={styles.errorBanner} onPress={() => fetchMyLogs(false)}>
            <Feather name="alert-triangle" size={16} color={colors.dangerous} />
            <Text style={styles.errorText}>{error}</Text>
          </TouchableOpacity>
        ) : null}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>My Recent Login Activity</Text>
          <Text style={styles.sectionCount}>{logs.length} events</Text>
        </View>

        {loading && logs.length === 0 ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
        ) : logs.length === 0 ? (
          <View style={styles.emptyCard}>
            <Feather name="shield" size={32} color={colors.textMuted} />
            <Text style={styles.emptyText}>No personal login history found yet.</Text>
          </View>
        ) : (
          logs.map((log) => <LogItemCard key={log._id || log.timestamp} log={log} />)
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { padding: 16, paddingBottom: 32 },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderWidth: 1,
    borderColor: colors.safeBorder,
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  noticeTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  noticeDesc: { fontSize: 12, color: colors.textSecondary, marginTop: 3, lineHeight: 17 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerousBg,
    borderWidth: 1,
    borderColor: colors.dangerousBorder,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    gap: 8,
  },
  errorText: { color: colors.dangerous, fontSize: 12, fontWeight: '600', flex: 1 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  sectionCount: { fontSize: 12, color: colors.textSecondary, fontWeight: '600' },
  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 8,
  },
  emptyText: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
});
