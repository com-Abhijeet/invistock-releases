"use client";

import { useEffect, useState } from "react";
import {
  Box,
  Typography,
  CircularProgress,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  TableContainer,
} from "@mui/material";
import Grid from "@mui/material/GridLegacy";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { fetchCategorySpend } from "../../lib/api/purchaseStatsService";
import type { CategorySpend } from "../../lib/types/purchaseStatsTypes";
import type { DashboardFilter } from "../../lib/types/inventoryDashboardTypes";
import ExpandableChartCard from "../common/ExpandableChartCard";

const COLORS = [
  "#1976d2",
  "#7e57c2",
  "#ff7043",
  "#26a69a",
  "#ec407a",
  "#ffa726",
  "#66bb6a",
  "#ab47bc",
];

interface Props {
  filters?: DashboardFilter;
}

export default function PurchaseCategoryPieChart({ filters }: Props) {
  const [data, setData] = useState<CategorySpend[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSpend = async () => {
      setLoading(true);
      try {
        const result = await fetchCategorySpend(
          filters
            ? {
                filter: filters.filter,
                start_date: filters.from,
                end_date: filters.to,
              }
            : undefined
        );
        setData(result || []);
      } catch (error) {
        console.error("Failed to fetch category spend:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchSpend();
  }, [filters]);

  const totalSpend = data.reduce((s, d) => s + Number(d.total_spend || 0), 0);

  const renderPie = (outerRadius = 85, innerRadius = 45) => {
    if (loading) {
      return (
        <Box display="flex" justifyContent="center" alignItems="center" height="100%">
          <CircularProgress size={24} />
        </Box>
      );
    }
    if (data.length === 0) {
      return (
        <Box display="flex" justifyContent="center" alignItems="center" height="100%">
          <Typography variant="body2" color="text.secondary">
            No purchase category data available for this period.
          </Typography>
        </Box>
      );
    }

    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="total_spend"
            nameKey="category_name"
            cx="50%"
            cy="50%"
            outerRadius={outerRadius}
            innerRadius={innerRadius}
            paddingAngle={2}
          >
            {data.map((_entry, index) => (
              <Cell
                key={`cell-${index}`}
                fill={COLORS[index % COLORS.length]}
              />
            ))}
          </Pie>
          <Tooltip
            formatter={(value: number) =>
              `₹${Number(value).toLocaleString("en-IN")}`
            }
            contentStyle={{
              background: "#fff",
              border: "1px solid #ddd",
              borderRadius: "8px",
              fontSize: "0.82rem",
            }}
          />
          <Legend
            layout="horizontal"
            verticalAlign="bottom"
            align="center"
            iconSize={10}
            wrapperStyle={{ fontSize: "0.75rem" }}
          />
        </PieChart>
      </ResponsiveContainer>
    );
  };

  return (
    <ExpandableChartCard
      title="Category-wise Net Spend"
      subtitle="Click to expand chart & category share table"
      badge={`${data.length} Categories`}
      height={280}
      expandedChildren={
        <Grid container spacing={3} sx={{ height: "100%" }}>
          <Grid item xs={12} md={6} sx={{ height: "100%" }}>
            {renderPie(145, 75)}
          </Grid>
          <Grid item xs={12} md={6}>
            <TableContainer sx={{ maxHeight: "60vh" }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700 }}>Category</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                      Net Units
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                      Net Spend
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                      Share
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.map((row, idx) => {
                    const pct =
                      totalSpend > 0
                        ? ((Number(row.total_spend) / totalSpend) * 100).toFixed(1)
                        : "0.0";
                    return (
                      <TableRow key={idx} hover>
                        <TableCell sx={{ fontWeight: 600 }}>
                          {row.category_name}
                        </TableCell>
                        <TableCell align="right">{row.net_qty ?? "-"}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>
                          ₹{Number(row.total_spend || 0).toLocaleString("en-IN")}
                        </TableCell>
                        <TableCell align="right">{pct}%</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </Grid>
        </Grid>
      }
    >
      {renderPie(85, 45)}
    </ExpandableChartCard>
  );
}
