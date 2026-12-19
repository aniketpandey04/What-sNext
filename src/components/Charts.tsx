import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing, typography } from '@/theme/tokens';
import { DayStatus, DaySummary } from '@/services/streaks';

interface HeatmapProps {
  summaries: DaySummary[];
}

export function ConsistencyHeatmap({ summaries }: HeatmapProps) {
  const { colors, isDark } = useTheme();
  const cellSize = 14;
  const gap = 4;
  const rows = 7;
  const cols = Math.ceil(summaries.length / rows);
  const width = cols * (cellSize + gap);
  const height = rows * (cellSize + gap);

  const colorForStatus = (status: DayStatus): string => {
    switch (status) {
      case 'done_full':
        return colors.primary;
      case 'done_partial':
        return isDark ? '#3B7867' : '#79B4A1';
      case 'done_fallback':
        return colors.warning;
      case 'grace_freeze':
        return '#5C90C4';
      case 'grace_skip':
        return '#9BA7B4';
      case 'missed':
        return isDark ? '#2F2121' : '#EFE2E2';
      case 'empty':
      default:
        return colors.surfaceMuted;
    }
  };

  return (
    <View style={styles.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Svg width={width} height={height}>
          {summaries.map((day, idx) => {
            const col = Math.floor(idx / rows);
            const row = idx % rows;
            const x = col * (cellSize + gap);
            const y = row * (cellSize + gap);
            return (
              <Rect
                key={day.dateKey}
                x={x}
                y={y}
                width={cellSize}
                height={cellSize}
                rx={3}
                fill={colorForStatus(day.status)}
              />
            );
          })}
        </Svg>
      </ScrollView>

      <View style={styles.legend}>
        <LegendItem color={colors.surfaceMuted} label="Rest" textColor={colors.textMuted} />
        <LegendItem color={isDark ? '#3B7867' : '#79B4A1'} label="Partial" textColor={colors.textMuted} />
        <LegendItem color={colors.primary} label="Full" textColor={colors.textMuted} />
        <LegendItem color={colors.warning} label="Min win" textColor={colors.textMuted} />
        <LegendItem color="#5C90C4" label="Freeze" textColor={colors.textMuted} />
      </View>
    </View>
  );
}

function LegendItem({ color, label, textColor }: { color: string; label: string; textColor: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={[typography.caption, { color: textColor, fontSize: 11 }]}>{label}</Text>
    </View>
  );
}

interface TrendBarChartProps {
  points: { label: string; value: number; dateKey: string }[];
}

export function TrendBarChart({ points }: TrendBarChartProps) {
  const { colors } = useTheme();
  const count = Math.max(points.length, 1);
  const barWidth = count > 10 ? 18 : 28;
  const gap = count > 10 ? 8 : 12;
  const chartHeight = 110;
  const labelHeight = 22;
  const svgWidth = Math.max(260, count * (barWidth + gap));

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <Svg width={svgWidth} height={chartHeight + labelHeight}>
        {points.map((pt, idx) => {
          const x = idx * (barWidth + gap);
          const clamped = Math.max(0, Math.min(100, pt.value));
          const barH = Math.max(4, Math.round((clamped / 100) * (chartHeight - 16)));
          const y = chartHeight - barH;
          return (
            <React.Fragment key={pt.dateKey}>
              <Rect
                x={x}
                y={8}
                width={barWidth}
                height={chartHeight - 8}
                rx={6}
                fill={colors.surfaceMuted}
              />
              <Rect
                x={x}
                y={y}
                width={barWidth}
                height={barH}
                rx={6}
                fill={clamped >= 80 ? colors.primary : clamped > 0 ? colors.warning : colors.border}
              />
              <SvgText
                x={x + barWidth / 2}
                y={chartHeight + 16}
                fontSize={10}
                fill={colors.textMuted}
                textAnchor="middle"
              >
                {pt.label}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
});
