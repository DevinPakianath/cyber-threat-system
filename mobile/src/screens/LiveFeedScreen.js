import React, { useState, useEffect, useCallback, useRef, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AuthContext } from '../context/AuthContext';
import API from '../api/client';
import { colors } from '../theme/colors';
import HeaderBar from '../components/HeaderBar';
import LiveFeedCard from '../components/LiveFeedCard';

export default function LiveFeedScreen() {
  const { user, logout } = useContext(AuthContext);

  const [feed, setFeed] = useState([]);
  const [paused, setPaused] = useState(false);
  const [newCount, setNewCount] = useState(0);
  const [newIds, setNewIds] = useState(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const latestTsRef = useRef(null);
  const isFetchingRef = useRef(false);
  const hasLoadedRef = useRef(false);

  const fetchFeed = useCallback(async () => {
    // Prevent overlapping requests if a previous request is still in flight
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setLoading(true);

    try {
      const res = await API.get('/logs?limit=30');
      const data = res.data.logs || res.data || [];

      if (latestTsRef.current && data.length > 0) {
        const fresh = data.filter((e) => new Date(e.timestamp) > new Date(latestTsRef.current));
        if (fresh.length > 0) {
          setNewCount((n) => n + fresh.length);
          setNewIds((prev) => new Set([...prev, ...fresh.map((e) => e._id)]));
        }
      }

      if (data.length > 0) {
        latestTsRef.current = data[0].timestamp;
      }
      hasLoadedRef.current = true;
      setFeed(data);
      setError('');
    } catch (err) {
      if (err.response?.status === 401) {
        logout();
        return;
      }
      console.warn('[LiveFeed] Failed to stream events:', err.response?.data?.message || err.message);
      if (!hasLoadedRef.current) {
        setError(err.response?.data?.message || 'Unable to connect to live security stream. Tap to retry.');
      }
    } finally {
      setLoading(false);
      isFetchingRef.current = false;
    }
  }, [logout]);

  useEffect(() => {
    fetchFeed();
  }, [fetchFeed]);

  // Periodic polling every 5s if not paused
  useEffect(() => {
    if (paused) return;
    const interval = setInterval(fetchFeed, 5000);
    return () => clearInterval(interval);
  }, [paused, fetchFeed]);

  const handleResume = () => {
    setPaused(false);
    setNewCount(0);
    setNewIds(new Set());
    setError('');
    fetchFeed();
  };

  return (
    <View style={styles.container}>
      <HeaderBar
        title="Live Feed"
        subtitle="Real-time security event stream"
        showRefresh={false}
        user={user}
      />

      {/* Live Feed Control Toolbar */}
      <View style={styles.toolbar}>
        <View style={styles.statusRow}>
          <View style={[styles.statusDot, { backgroundColor: paused ? colors.textMuted : colors.safe }]} />
          <Text style={styles.statusText}>
            {paused ? 'PAUSED' : 'LIVE'} · {feed.length} events
          </Text>
          {loading && <ActivityIndicator size="small" color={colors.primary} style={{ marginLeft: 8 }} />}
        </View>

        <View style={styles.actionsRow}>
          {newCount > 0 && !paused && (
            <View style={styles.newBadge}>
              <Text style={styles.newBadgeText}>{newCount} new</Text>
            </View>
          )}

          {paused ? (
            <TouchableOpacity style={styles.playBtn} onPress={handleResume}>
              <Feather name="play" size={14} color={colors.bg} />
              <Text style={styles.playBtnText}>Resume</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.pauseBtn} onPress={() => setPaused(true)}>
              <Feather name="pause" size={14} color={colors.textSecondary} />
              <Text style={styles.pauseBtnText}>Pause</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {error && feed.length === 0 ? (
          <TouchableOpacity style={styles.errorCard} onPress={fetchFeed} activeOpacity={0.8}>
            <Feather name="alert-triangle" size={36} color={colors.dangerous} />
            <Text style={styles.errorTitle}>Stream Connection Interrupted</Text>
            <Text style={styles.errorDesc}>{error}</Text>
            <View style={styles.retryBtn}>
              <Feather name="refresh-cw" size={14} color={colors.bg} style={{ marginRight: 6 }} />
              <Text style={styles.retryBtnText}>Retry Connection</Text>
            </View>
          </TouchableOpacity>
        ) : feed.length === 0 ? (
          <View style={styles.emptyCard}>
            <Feather name="activity" size={36} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>Listening for Events...</Text>
            <Text style={styles.emptyDesc}>New authentication attempts will appear here in real time.</Text>
          </View>
        ) : (
          feed.map((log) => (
            <LiveFeedCard
              key={log._id || log.timestamp}
              log={log}
              isNew={newIds.has(log._id)}
            />
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  newBadge: {
    backgroundColor: colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  newBadgeText: {
    color: colors.bg,
    fontSize: 11,
    fontWeight: '800',
  },
  pauseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardElevated,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 5,
  },
  pauseBtnText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  playBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 5,
  },
  playBtnText: {
    color: colors.bg,
    fontSize: 12,
    fontWeight: '800',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  emptyDesc: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
  },
  errorCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    borderWidth: 1,
    borderColor: colors.dangerousBorder,
    gap: 10,
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.dangerous,
  },
  errorDesc: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 6,
  },
  retryBtnText: {
    color: colors.bg,
    fontSize: 13,
    fontWeight: '800',
  },
});
