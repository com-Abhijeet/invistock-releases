import { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LabelList,
} from "recharts";
import { ToggleButton, ToggleButtonGroup } from "@mui/material";
import { getTopProducts } from "../../lib/api/inventoryDashboardService";
import type {
  DashboardFilter,
  TopProduct,
} from "../../lib/types/inventoryDashboardTypes";
import { formatIndianNumber } from "../../utils/formatNumber";
import ExpandableChartCard from "../common/ExpandableChartCard";

export default function TopSellingProducts({
  filters,
}: {
  filters: DashboardFilter;
}) {
  const [products, setProducts] = useState<TopProduct[]>([]);
  const [metric, setMetric] = useState<"qty" | "revenue">("qty");

  useEffect(() => {
    getTopProducts(filters).then(setProducts);
  }, [filters]);

  const toggleGroup = (
    <ToggleButtonGroup
      value={metric}
      exclusive
      onChange={(_, val) => val && setMetric(val)}
      size="small"
    >
      <ToggleButton value="qty" sx={{ py: 0.35, fontSize: "0.75rem" }}>
        Qty
      </ToggleButton>
      <ToggleButton value="revenue" sx={{ py: 0.35, fontSize: "0.75rem" }}>
        Revenue
      </ToggleButton>
    </ToggleButtonGroup>
  );

  const renderChart = (isExpanded = false) => (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        layout="vertical"
        data={products}
        margin={{ top: 10, right: 35, left: 10, bottom: 10 }}
      >
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis
          type="number"
          tickFormatter={(val) => formatIndianNumber(Number(val))}
        />
        <YAxis
          dataKey="name"
          type="category"
          width={isExpanded ? 180 : 125}
          tick={{ fontSize: isExpanded ? 13 : 11 }}
        />
        <Tooltip
          formatter={(val: number) =>
            metric === "revenue"
              ? `₹${formatIndianNumber(val)}`
              : `${formatIndianNumber(val)} units`
          }
        />
        <Bar
          dataKey={metric}
          fill={metric === "revenue" ? "#7e57c2" : "#1976d2"}
          radius={[0, 5, 5, 0]}
          maxBarSize={isExpanded ? 44 : 28}
        >
          <LabelList
            dataKey={metric}
            position="right"
            formatter={(label) => {
              if (typeof label !== "number") return label;
              return metric === "revenue"
                ? `₹${formatIndianNumber(label)}`
                : formatIndianNumber(label);
            }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );

  return (
    <ExpandableChartCard
      title="Top Selling Products (Net of Returns)"
      subtitle="Click chart to expand"
      headerActions={toggleGroup}
      height={250}
      expandedChildren={renderChart(true)}
    >
      {renderChart(false)}
    </ExpandableChartCard>
  );
}
