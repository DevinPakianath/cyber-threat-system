import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { BarChart } from 'react-native-gifted-charts';
import { colors } from '../theme/colors';
import { buildDays } from '../utils/calculations';

export default function ThreatTimelineChart({ logs = [] }) {
  const days = buildDays(logs);

  const stackData = days.map((day) => ({
    stacks: [
      { value: day.Safe, color: colors.safe },
      { value: day.Suspicious, color: colors.suspicious },
      { value: day.Dangerous, color: colors.dangerous },
    ],
    label: day.date.split(' ')[1] || day.day,
  }));

  const maxVal = Math.max(...days.map(d => d.total), 4);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>7-Day Activity Trend</Text>
        <Text style={styles.subtitle}>Logins by risk level</Text>
      </View>

      <View style={styles.chartWrap}>
        <BarChart
          stackData={stackData}
          width={260}
          height={140}
          spacing={18}
          barWidth={18}
          barBorderRadius={4}
          noOfSections={4}
          maxValue={Math.max(maxVal, 4)}
          yAxisTextStyle={{ color: colors.textMuted, fontSize: 10 }}
          xAxisLabelTextStyle={{ color: colors.textSecondary, fontSize: 10 }}
          yAxisColor={colors.borderLight}
          xAxisColor={colors.borderLight}
          hideRules
        />
      </View>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors.safe }]} />
          <Text style={styles.legendText}>Safe</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors.suspicious }]} />
          <Text style={styles.legendText}>Suspicious</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors.dangerous }]} />
          <Text style={styles.legendText}>Dangerous</Text>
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
    marginBottom: 16,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  chartWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  legendText: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500',
  },
});
