"use client";
import {
  ResponsiveContainer,
  BarChart,
  YAxis,
  XAxis,
  Tooltip,
  CartesianGrid,
  Bar,
  Legend,
} from "recharts";
import { Box, CircularProgress } from "@mui/material";
import { useEffect, useState } from "react";
import { format } from "date-fns";
import { fetchSalesTrend } from "../../lib/api/salesStatsService";
import type {
  DashboardFilterType,
  ApiFilterParams,
  DashboardFilter,
} from "../../lib/types/inventoryDashboardTypes";
import type { TrendPoint } from "../../lib/types/salesStatsTypes";
import ExpandableChartCard from "../common/ExpandableChartCard";
import theme from "../../../theme";

interface SalesTrendChartProps {
  filters: DashboardFilter;
}

const generateCompleteData = (
  trend: TrendPoint[],
  filter: DashboardFilterType,
): TrendPoint[] => {
  const filled: TrendPoint[] = [];

  if (filter === "year") {
    const months = Array.from({ length: 12 }, (_, i) => i);
    months.forEach((m) => {
      const monthKey = String(m + 1).padStart(2, "0");
      const entry = trend.find((t) => t.period.endsWith(`-${monthKey}`));
      filled.push({
        period: format(new Date(2000, m), "MMM"),
        gross_total: entry?.gross_total ?? entry?.total ?? 0,
        return_total: entry?.return_total ?? 0,
        total: entry ? entry.total : 0,
      });
    });
  } else if (filter === "month") {
    const daysInMonth = 31;
    for (let i = 1; i <= daysInMonth; i++) {
      const dayKey = String(i).padStart(2, "0");
      const entry = trend.find((t) => t.period.endsWith(`-${dayKey}`));
      filled.push({
        period: String(i),
        gross_total: entry?.gross_total ?? entry?.total ?? 0,
        return_total: entry?.return_total ?? 0,
        total: entry ? entry.total : 0,
      });
    }
  } else {
    return trend;
  }

  return filled;
};

const SalesTrendChart = ({ filters }: SalesTrendChartProps) => {
  const [data, setData] = useState<TrendPoint[] | null>(null);
  const loading = data === null;

  const loadData = async () => {
    const apiParams: ApiFilterParams = {
      filter: filters.filter!,
      from: filters.from,
      to: filters.to,
      startDate: filters.from,
      endDate: filters.to,
      query: filters.query,
    };

    const res = await fetchSalesTrend(apiParams);
    setData(res?.monthly || []);
  };

  useEffect(() => {
    loadData();
  }, [filters]);

  const processedData =
    !loading && data
      ? generateCompleteData(data, filters.filter || "month")
      : [];

  const renderChart = (isExpanded = false) =>
    loading ? (
      <Box
        display="flex"
        justifyContent="center"
        alignItems="center"
        height="100%"
      >
        <CircularProgress size={28} />
      </Box>
    ) : (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={processedData}
          margin={{ left: 0, right: 10, top: 10, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} />

          <XAxis
            dataKey="period"
            tick={{
              fontSize: isExpanded ? 13 : 11,
              fill: theme.palette.text.secondary,
            }}
            axisLine={{ stroke: theme.palette.divider }}
            tickLine={false}
          />

          <YAxis
            tick={{
              fontSize: isExpanded ? 13 : 11,
              fill: theme.palette.text.secondary,
            }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(val) =>
              `₹${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`
            }
          />

          <Tooltip
            contentStyle={{
              background: "#ffffff",
              border: `1px solid ${theme.palette.divider}`,
              borderRadius: "10px",
              boxShadow: "0 4px 16px rgba(0,0,0,0.1)",
              fontSize: "0.85rem",
            }}
            cursor={{ fill: "rgba(0,0,0,0.04)" }}
            formatter={(value: number, name: string) => [
              `₹ ${Number(value || 0).toLocaleString("en-IN")}`,
              name,
            ]}
          />
          <Legend wrapperStyle={{ fontSize: "0.8rem" }} />
          {isExpanded && (
            <Bar
              dataKey="gross_total"
              name="Gross Billed"
              fill="#90caf9"
              radius={[4, 4, 0, 0]}
              maxBarSize={44}
            />
          )}
          <Bar
            dataKey="total"
            name="Net Sales"
            fill={theme.palette.primary.main}
            radius={[4, 4, 0, 0]}
            maxBarSize={44}
          />
          <Bar
            dataKey="return_total"
            name="Returns (CN)"
            fill={theme.palette.error.light}
            radius={[4, 4, 0, 0]}
            maxBarSize={44}
          />
        </BarChart>
      </ResponsiveContainer>
    );

  return (
    <ExpandableChartCard
      title="Sales & Returns Trend"
      subtitle="Click chart to expand with Gross Billed comparison"
      badge={filters.filter === "month" ? "Daily" : "Monthly"}
      height={280}
      expandedChildren={renderChart(true)}
    >
      {renderChart(false)}
    </ExpandableChartCard>
  );
};

export default SalesTrendChart;
