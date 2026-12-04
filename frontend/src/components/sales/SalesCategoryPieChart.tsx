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
import { fetchCategoryRevenue } from "../../lib/api/salesStatsService";
import type {
  SalesFilter,
  CategoryRevenue,
} from "../../lib/types/salesStatsTypes";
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
  filters: SalesFilter;
}

export default function SalesCategoryPieChart({ filters }: Props) {
  const [data, setData] = useState<CategoryRevenue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchRevenue = async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchCategoryRevenue(filters);

        if (!Array.isArray(result)) {
          setData([]);
          setError("Unexpected data format.");
          return;
        }
        setData(result);
      } catch (error) {
        console.error("Failed to fetch category revenue:", error);
        setData([]);
        setError("Failed to load category revenue.");
      } finally {
        setLoading(false);
      }
    };

    fetchRevenue();
  }, [filters]);

  const totalRev = data.reduce((s, d) => s + Number(d.total_revenue || 0), 0);

  const renderPie = (outerRadius = 85, innerRadius = 45) => {
    if (loading) {
      return (
        <Box
          display="flex"
          justifyContent="center"
          alignItems="center"
          height="100%"
        >
          <CircularProgress size={24} />
        </Box>
      );
    }
    if (error) {
      return (
        <Typography variant="body2" color="error">
          {error}
        </Typography>
      );
    }
    if (data.length === 0) {
      return (
        <Box
          display="flex"
          justifyContent="center"
          alignItems="center"
          height="100%"
        >
          <Typography variant="body2" color="text.secondary">
            No category sales data for this period.
          </Typography>
        </Box>
      );
    }

    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="total_revenue"
            nameKey="category_name"
            cx="50%"
            cy="50%"
            outerRadius={outerRadius}
            innerRadius={innerRadius}
            paddingAngle={2}
          >
            {data.map((_, index) => (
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
      title="Category-wise Net Revenue"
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
                      Net Revenue
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                      Share
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.map((row, idx) => {
                    const pct =
                      totalRev > 0
                        ? (
                            (Number(row.total_revenue) / totalRev) *
                            100
                          ).toFixed(1)
                        : "0.0";
                    return (
                      <TableRow key={idx} hover>
                        <TableCell sx={{ fontWeight: 600 }}>
                          {row.category_name}
                        </TableCell>
                        <TableCell align="right">
                          {row.net_qty ?? "-"}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>
                          ₹
                          {Number(row.total_revenue || 0).toLocaleString(
                            "en-IN",
                          )}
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
