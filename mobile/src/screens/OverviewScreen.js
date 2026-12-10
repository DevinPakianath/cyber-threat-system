import React, { useState, useEffect, useCallback, useContext, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AuthContext } from '../context/AuthContext';
import API from '../api/client';
import { colors } from '../theme/colors';
import HeaderBar from '../components/HeaderBar';
import StatCard from '../components/StatCard';
import ThreatDonutChart from '../components/ThreatDonutChart';
import ThreatTimelineChart from '../components/ThreatTimelineChart';
import LogItemCard from '../components/LogItemCard';
import { getDelta } from '../utils/calculations';

const FILTERS = ['All', 'Safe', 'Suspicious', 'Dangerous'];

export default function OverviewScreen() {
  const { user, logout } = useContext(AuthContext);

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('All');
  const [search, setSearch] = useState('');

  const fetchLogs = useCallback(async (isPull = false) => {
    if (isPull) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const res = await API.get('/logs?limit=200');
      const data = res.data.logs || res.data || [];
      setLogs(data);
    } catch (err) {
      if (err.response?.status === 401) {
        logout();
      } else {
        setError('Failed to fetch login logs. Tap to retry.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [logout]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  // Calculations
  const safeCount = logs.filter((l) => l.riskStatus === 'Safe').length;
  const suspCount = logs.filter((l) => l.riskStatus === 'Suspicious').length;
  const dangCount = logs.filter((l) => l.riskStatus === 'Dangerous').length;

  const totalDelta = getDelta(logs, () => true, 0) - getDelta(logs, () => true, 1);
  const safeDelta =
    getDelta(logs, (l) => l.riskStatus === 'Safe', 0) -
    getDelta(logs, (l) => l.riskStatus === 'Safe', 1);
  const suspDelta =
    getDelta(logs, (l) => l.riskStatus === 'Suspicious', 0) -
    getDelta(logs, (l) => l.riskStatus === 'Suspicious', 1);
  const dangDelta =
    getDelta(logs, (l) => l.riskStatus === 'Dangerous', 0) -
    getDelta(logs, (l) => l.riskStatus === 'Dangerous', 1);

  const filteredLogs = useMemo(() => {
    const q = search.toLowerCase();
    return logs.filter((l) => {
      const matchFilter = filter === 'All' || l.riskStatus === filter;
      const matchSearch =
        !search ||
        (l.ip && l.ip.includes(search)) ||
        (l.location && l.location.toLowerCase().includes(q)) ||
        (l.userId?.username && l.userId.username.toLowerCase().includes(q)) ||
        (l.userId?.email && l.userId.email.toLowerCase().includes(q));
      return matchFilter && matchSearch;
    });
  }, [logs, filter, search]);

  return (
    <View style={styles.container}>
      <HeaderBar
        title="Overview"
        subtitle="Real-time threat intelligence"
        onRefresh={() => fetchLogs(false)}
        loading={loading}
        user={user}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchLogs(true)}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* Error Banner */}
        {error ? (
          <TouchableOpacity style={styles.errorBanner} onPress={() => fetchLogs(false)}>
            <Feather name="alert-triangle" size={16} color={colors.dangerous} />
            <Text style={styles.errorText}>{error}</Text>
          </TouchableOpacity>
        ) : null}

        {/* 2x2 Stat Cards Grid */}
        <View style={styles.statsGrid}>
          <View style={styles.statsRow}>
            <StatCard
              title="Total Logins"
              value={logs.length}
              iconName="list"
              type="default"
              delta={totalDelta}
              higherIsBetter={true}
            />
            <StatCard
              title="Safe Logins"
              value={safeCount}
              iconName="check-circle"
              type="safe"
              delta={safeDelta}
              higherIsBetter={true}
            />
          </View>
          <View style={styles.statsRow}>
            <StatCard
              title="Suspicious"
              value={suspCount}
              iconName="shield"
              type="suspicious"
              delta={suspDelta}
              higherIsBetter={false}
            />
            <StatCard
              title="Dangerous"
              value={dangCount}
              iconName="alert-triangle"
              type="dangerous"
              delta={dangDelta}
              higherIsBetter={false}
            />
          </View>
        </View>

        {/* Charts */}
        <ThreatDonutChart safe={safeCount} suspicious={suspCount} dangerous={dangCount} />
        <ThreatTimelineChart logs={logs} />

        {/* Recent Audit Logs Section */}
        <View style={styles.logsSection}>
          <View style={styles.logsHeader}>
            <Text style={styles.logsTitle}>Login Audit Trail</Text>
            <Text style={styles.logsCount}>
              {filteredLogs.length} of {logs.length}
            </Text>
          </View>

          {/* Search Input */}
          <View style={styles.searchBar}>
            <Feather name="search" size={16} color={colors.textMuted} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search IP or location..."
              placeholderTextColor={colors.textMuted}
              value={search}
              onChangeText={setSearch}
            />
            {search ? (
              <TouchableOpacity onPress={() => setSearch('')}>
                <Feather name="x" size={16} color={colors.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Filter Pills */}
          <View style={styles.filterRow}>
            {FILTERS.map((f) => (
              <TouchableOpacity
                key={f}
                style={[styles.filterTab, filter === f && styles.filterTabActive]}
                onPress={() => setFilter(f)}
              >
                <Text
                  style={[styles.filterTabText, filter === f && styles.filterTabTextActive]}
                >
                  {f}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Logs List */}
          {loading && logs.length === 0 ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
          ) : filteredLogs.length === 0 ? (
            <View style={styles.emptyState}>
              <Feather name="shield" size={32} color={colors.textMuted} />
              <Text style={styles.emptyText}>
                {search || filter !== 'All'
                  ? 'No logs match your filter criteria'
                  : 'No login activity recorded yet'}
              </Text>
            </View>
          ) : (
            filteredLogs.map((log) => <LogItemCard key={log._id || log.timestamp} log={log} />)
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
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
  errorText: {
    color: colors.dangerous,
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  statsGrid: {
    gap: 12,
    marginBottom: 16,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  logsSection: {
    marginTop: 8,
  },
  logsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  logsTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
  },
  logsCount: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: 'center',
  },
  filterTabActive: {
    backgroundColor: 'rgba(0, 255, 213, 0.12)',
    borderColor: colors.primary,
  },
  filterTabText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  filterTabTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 10,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 13,
    textAlign: 'center',
  },
});
