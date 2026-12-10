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

export default function ThreatsScreen() {
  const { user, logout } = useContext(AuthContext);

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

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
        setError('Failed to fetch threat logs. Tap to retry.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [logout]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const threats = logs.filter(
    (l) => l.riskStatus === 'Suspicious' || l.riskStatus === 'Dangerous'
  );
  const dangerousCount = threats.filter((l) => l.riskStatus === 'Dangerous').length;
  const avgScore = threats.length
    ? Math.round(threats.reduce((sum, t) => sum + (t.riskScore || 0), 0) / threats.length)
    : 0;
  const peakScore = threats.length ? Math.max(...threats.map((t) => t.riskScore || 0)) : 0;

  return (
    <View style={styles.container}>
      <HeaderBar
        title="Threat Analysis"
        subtitle="Suspicious and anomalous events"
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

        {/* Threat Metric Cards */}
        <View style={styles.statsGrid}>
          <View style={styles.statsRow}>
            <StatCard
              title="Total Threats"
              value={threats.length}
              iconName="alert-triangle"
              type="dangerous"
            />
            <StatCard
              title="Dangerous Logins"
              value={dangerousCount}
              iconName="target"
              type="dangerous"
            />
          </View>
          <View style={styles.statsRow}>
            <StatCard
              title="Avg Risk Score"
              value={`${avgScore}/100`}
              iconName="trending-up"
              type="suspicious"
            />
            <StatCard
              title="Peak Risk Score"
              value={`${peakScore}/100`}
              iconName="zap"
              type="dangerous"
            />
          </View>
        </View>

        {/* Threats List Section */}
        <View style={styles.listSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Threat Events</Text>
            <Text style={styles.sectionCount}>{threats.length} Anomaly Events</Text>
          </View>

          {loading && logs.length === 0 ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
          ) : threats.length === 0 ? (
            <View style={styles.allClearCard}>
              <View style={styles.allClearIcon}>
                <Feather name="shield" size={40} color={colors.safe} />
              </View>
              <Text style={styles.allClearTitle}>All Clear</Text>
              <Text style={styles.allClearDesc}>
                No suspicious or dangerous authentication attempts have been detected.
              </Text>
            </View>
          ) : (
            threats.map((log) => <LogItemCard key={log._id || log.timestamp} log={log} />)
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
  listSection: {
    marginTop: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
  },
  sectionCount: {
    fontSize: 12,
    color: colors.dangerous,
    fontWeight: '700',
  },
  allClearCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.safeBorder,
    marginTop: 10,
  },
  allClearIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.safeBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  allClearTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 6,
  },
  allClearDesc: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
});
