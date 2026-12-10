import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors } from '../theme/colors';

function formatDelta(delta, higherIsBetter = true) {
  if (delta === null || delta === undefined) return null;
  if (delta === 0) return { text: '— same', isGood: true, neutral: true };
  const sign = delta > 0 ? '▲' : '▼';
  const abs = Math.abs(delta);
  const isGood = (delta > 0) === higherIsBetter;
  return {
    text: `${sign} ${abs} today`,
    isGood,
    neutral: false,
  };
}

export default function StatCard({ title, value, iconName, type = 'default', delta, higherIsBetter = true }) {
  const dInfo = formatDelta(delta, higherIsBetter);

  let iconColor = colors.primary;
  let iconBg = 'rgba(0, 255, 213, 0.1)';
  let accentBorder = colors.border;

  if (type === 'safe') {
    iconColor = colors.safe;
    iconBg = colors.safeBg;
    accentBorder = colors.safeBorder;
  } else if (type === 'suspicious') {
    iconColor = colors.suspicious;
    iconBg = colors.suspiciousBg;
    accentBorder = colors.suspiciousBorder;
  } else if (type === 'dangerous') {
    iconColor = colors.dangerous;
    iconBg = colors.dangerousBg;
    accentBorder = colors.dangerousBorder;
  }

  return (
    <View style={[styles.card, { borderLeftColor: iconColor, borderLeftWidth: 3 }]}>
      <View style={styles.topRow}>
        <View style={[styles.iconWrap, { backgroundColor: iconBg }]}>
          <Feather name={iconName} size={16} color={iconColor} />
        </View>

        {dInfo && (
          <View
            style={[
              styles.deltaBadge,
              dInfo.neutral
                ? styles.deltaNeutral
                : dInfo.isGood
                ? styles.deltaGood
                : styles.deltaBad,
            ]}
          >
            <Text
              style={[
                styles.deltaText,
                dInfo.neutral
                  ? styles.deltaTextNeutral
                  : dInfo.isGood
                  ? styles.deltaTextGood
                  : styles.deltaTextBad,
              ]}
            >
              {dInfo.text}
            </Text>
          </View>
        )}
      </View>

      <Text style={styles.value}>{value}</Text>
      <Text style={styles.title}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
    flex: 1,
    minWidth: '45%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deltaBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  deltaGood: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
  },
  deltaBad: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
  },
  deltaNeutral: {
    backgroundColor: 'rgba(148, 163, 184, 0.15)',
  },
  deltaText: {
    fontSize: 10,
    fontWeight: '600',
  },
  deltaTextGood: {
    color: colors.safe,
  },
  deltaTextBad: {
    color: colors.dangerous,
  },
  deltaTextNeutral: {
    color: colors.textSecondary,
  },
  value: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.5,
  },
  title: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
    fontWeight: '500',
  },
});
