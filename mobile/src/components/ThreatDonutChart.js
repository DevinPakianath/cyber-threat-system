import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { PieChart } from 'react-native-gifted-charts';
import { colors } from '../theme/colors';

export default function ThreatDonutChart({ safe = 0, suspicious = 0, dangerous = 0 }) {
  const total = safe + suspicious + dangerous;

  const pieData = [
    { value: safe, color: colors.safe, text: `${safe}` },
    { value: suspicious, color: colors.suspicious, text: `${suspicious}` },
    { value: dangerous, color: colors.dangerous, text: `${dangerous}` },
  ].filter(d => d.value > 0);

  // If no data, show empty placeholder
  if (total === 0) {
    pieData.push({ value: 1, color: '#1e293b' });
  }

  const safePct = total ? Math.round((safe / total) * 100) : 0;
  const suspPct = total ? Math.round((suspicious / total) * 100) : 0;
  const dangPct = total ? Math.round((dangerous / total) * 100) : 0;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Threat Split</Text>
        <Text style={styles.totalBadge}>{total} Total Logins</Text>
      </View>

      <View style={styles.chartRow}>
        <View style={styles.chartWrap}>
          <PieChart
            data={pieData}
            donut
            sectionAutoFocus
            radius={65}
            innerRadius={45}
            innerCircleColor={colors.card}
            centerLabelComponent={() => (
              <View style={styles.centerLabel}>
                <Text style={styles.centerValue}>{total}</Text>
                <Text style={styles.centerText}>LOGINS</Text>
              </View>
            )}
          />
        </View>

        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.safe }]} />
            <Text style={styles.legendLabel}>Safe</Text>
            <Text style={[styles.legendValue, { color: colors.safe }]}>
              {safe} ({safePct}%)
            </Text>
          </View>

          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.suspicious }]} />
            <Text style={styles.legendLabel}>Suspicious</Text>
            <Text style={[styles.legendValue, { color: colors.suspicious }]}>
              {suspicious} ({suspPct}%)
            </Text>
          </View>

          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.dangerous }]} />
            <Text style={styles.legendLabel}>Dangerous</Text>
            <Text style={[styles.legendValue, { color: colors.dangerous }]}>
              {dangerous} ({dangPct}%)
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  totalBadge: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: '600',
    backgroundColor: 'rgba(0, 255, 213, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  chartWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLabel: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerValue: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
  },
  centerText: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.textMuted,
    letterSpacing: 0.5,
  },
  legend: {
    gap: 10,
    flex: 1,
    marginLeft: 20,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  legendLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    flex: 1,
  },
  legendValue: {
    fontSize: 12,
    fontWeight: '700',
  },
});
