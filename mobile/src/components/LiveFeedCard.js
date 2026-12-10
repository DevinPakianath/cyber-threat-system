import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { timeAgo, scoreColor, riskColor, riskBgColor, riskBorderColor } from '../utils/formatters';

export default function LiveFeedCard({ log, isNew }) {
  const [highlight, setHighlight] = useState(isNew);

  useEffect(() => {
    if (!isNew) return;
    setHighlight(true);
    const timer = setTimeout(() => setHighlight(false), 3000);
    return () => clearTimeout(timer);
  }, [isNew]);

  const status = log.riskStatus || 'Safe';
  const score = log.riskScore ?? 0;
  const isSuccess = log.loginStatus === 'success';

  return (
    <View
      style={[
        styles.card,
        highlight && styles.cardHighlight,
        { borderLeftColor: riskColor(status), borderLeftWidth: 3 },
      ]}
    >
      <View style={styles.topRow}>
        <View style={styles.ipRow}>
          <Feather name="activity" size={14} color={colors.primary} style={styles.activityIcon} />
          <Text style={styles.ipText}>{log.ip || 'Unknown IP'}</Text>
          {highlight && (
            <View style={styles.newBadge}>
              <Text style={styles.newText}>NEW</Text>
            </View>
          )}
        </View>
        <Text style={styles.timeText}>{timeAgo(log.timestamp)}</Text>
      </View>

      <Text style={styles.locationText}>
        {log.userId?.username ? `${log.userId.username} (${log.userId.role || 'user'}) · ` : ''}
        {log.location || 'Local / Internal'}
      </Text>

      <View style={styles.bottomRow}>
        <View style={[styles.badge, isSuccess ? styles.badgeSuccess : styles.badgeFailed]}>
          <Text style={[styles.badgeText, { color: isSuccess ? colors.safe : colors.dangerous }]}>
            {log.loginStatus?.toUpperCase()}
          </Text>
        </View>

        <View
          style={[
            styles.badge,
            { backgroundColor: riskBgColor(status), borderColor: riskBorderColor(status), borderWidth: 1 },
          ]}
        >
          <Text style={[styles.badgeText, { color: riskColor(status) }]}>{status}</Text>
        </View>

        <View style={styles.scoreWrap}>
          <Text style={styles.scoreLabel}>Score:</Text>
          <Text style={[styles.scoreValue, { color: scoreColor(score) }]}>{score}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardHighlight: {
    borderColor: colors.primary,
    backgroundColor: '#0d2238',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  ipRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  activityIcon: {
    marginRight: 6,
  },
  ipText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  newBadge: {
    backgroundColor: colors.primary,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 8,
  },
  newText: {
    color: colors.bg,
    fontSize: 9,
    fontWeight: '900',
  },
  timeText: {
    fontSize: 11,
    color: colors.primary,
    fontWeight: '600',
  },
  locationText: {
    fontSize: 12,
    color: colors.textSecondary,
    marginBottom: 10,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  badgeSuccess: {
    backgroundColor: colors.safeBg,
  },
  badgeFailed: {
    backgroundColor: colors.dangerousBg,
  },
  scoreWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 'auto',
  },
  scoreLabel: {
    fontSize: 11,
    color: colors.textMuted,
    marginRight: 4,
  },
  scoreValue: {
    fontSize: 12,
    fontWeight: '800',
  },
});
