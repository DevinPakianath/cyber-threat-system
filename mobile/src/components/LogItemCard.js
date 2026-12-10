import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { formatDateTime, scoreColor, riskColor, riskBgColor, riskBorderColor } from '../utils/formatters';

export default function LogItemCard({ log }) {
  const [expanded, setExpanded] = useState(false);

  const status = log.riskStatus || 'Safe';
  const score = log.riskScore ?? 0;
  const isSuccess = log.loginStatus === 'success';

  return (
    <TouchableOpacity
      style={[
        styles.card,
        { borderLeftColor: riskColor(status), borderLeftWidth: 3 },
      ]}
      onPress={() => setExpanded(!expanded)}
      activeOpacity={0.7}
    >
      <View style={styles.header}>
        <View style={styles.ipRow}>
          <Feather name="globe" size={14} color={colors.primary} style={styles.globeIcon} />
          <Text style={styles.ipText}>{log.ip || 'Unknown IP'}</Text>
        </View>
        <Text style={styles.timeText}>{formatDateTime(log.timestamp)}</Text>
      </View>

      <View style={styles.locationRow}>
        <Text style={styles.locationText}>
          {log.userId?.username ? `${log.userId.username} (${log.userId.role || 'user'}) · ` : ''}
          {log.location || 'Local / Unknown Location'}
        </Text>
      </View>

      <View style={styles.badgesRow}>
        <View style={[styles.badge, isSuccess ? styles.badgeSuccess : styles.badgeFailed]}>
          <View style={[styles.badgeDot, { backgroundColor: isSuccess ? colors.safe : colors.dangerous }]} />
          <Text style={[styles.badgeText, { color: isSuccess ? colors.safe : colors.dangerous }]}>
            {log.loginStatus?.toUpperCase() || 'UNKNOWN'}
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

        <View style={styles.scoreContainer}>
          <Text style={styles.scoreLabel}>Risk Score:</Text>
          <Text style={[styles.scoreValue, { color: scoreColor(score) }]}>{score}</Text>
        </View>

        <Feather
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={colors.textMuted}
          style={styles.chevron}
        />
      </View>

      {/* Expandable Details */}
      {expanded && (
        <View style={styles.detailPanel}>
          <View style={styles.detailField}>
            <Text style={styles.detailLabel}>Full Timestamp</Text>
            <Text style={styles.detailValue}>
              {new Date(log.timestamp).toLocaleString('en-US', {
                dateStyle: 'medium',
                timeStyle: 'medium',
              })}
            </Text>
          </View>

          <View style={styles.detailField}>
            <Text style={styles.detailLabel}>IP Location</Text>
            <Text style={styles.detailValue}>{log.location || 'Local Network'}</Text>
          </View>

          <View style={styles.detailField}>
            <Text style={styles.detailLabel}>Risk Assessment</Text>
            <Text style={[styles.detailValue, { color: riskColor(status) }]}>
              {status} ({score} / 100)
            </Text>
          </View>

          <View style={styles.detailField}>
            <Text style={styles.detailLabel}>Login Outcome</Text>
            <Text
              style={[
                styles.detailValue,
                { color: isSuccess ? colors.safe : colors.dangerous, textTransform: 'capitalize' },
              ]}
            >
              {log.loginStatus}
            </Text>
          </View>
        </View>
      )}
    </TouchableOpacity>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  ipRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  globeIcon: {
    marginRight: 6,
  },
  ipText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  timeText: {
    fontSize: 11,
    color: colors.textMuted,
  },
  locationRow: {
    marginBottom: 10,
  },
  locationText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 5,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  badgeSuccess: {
    backgroundColor: colors.safeBg,
  },
  badgeFailed: {
    backgroundColor: colors.dangerousBg,
  },
  scoreContainer: {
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
  chevron: {
    marginLeft: 6,
  },
  detailPanel: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    gap: 8,
  },
  detailField: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  detailLabel: {
    fontSize: 11,
    color: colors.textMuted,
  },
  detailValue: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.text,
  },
});
