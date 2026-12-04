"use client";

import { useEffect, useState } from "react";
import {
  Box,
  Typography,
  FormControl,
  Select,
  MenuItem,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  TableContainer,
  CircularProgress,
  ToggleButtonGroup,
  ToggleButton,
} from "@mui/material";
import Grid from "@mui/material/GridLegacy";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { getStockBySize } from "../../lib/api/inventoryDashboardService";
import type {
  DashboardFilter,
  StockBySizeResponse,
} from "../../lib/types/inventoryDashboardTypes";
import { formatIndianNumber } from "../../utils/formatNumber";
import ExpandableChartCard from "../common/ExpandableChartCard";
import theme from "../../../theme";

interface Props {
  filters: DashboardFilter;
}

export default function SizeWiseStockSection({ filters }: Props) {
  const [data, setData] = useState<StockBySizeResponse | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [chartMetric, setChartMetric] = useState<"qty" | "value">("qty");
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    setLoading(true);
    getStockBySize({
      ...filters,
      category: selectedCategory,
    })
      .then((res) => {
        setData(res);
      })
      .catch((err) => {
        console.error("Failed to fetch size-wise stock:", err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [filters, selectedCategory]);

  const sizes = data?.sizes || [];
  const categories = data?.categories || [];
  const summary = data?.summary || {
    unique_sizes: 0,
    total_in_stock_qty: 0,
    total_sold_qty: 0,
  };

  const currency = (val: number | undefined) =>
    val
      ? `₹${Number(val).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
      : "₹0";

  const headerControls = (
    <Box display="flex" alignItems="center" gap={1}>
      <ToggleButtonGroup
        value={chartMetric}
        exclusive
        size="small"
        onChange={(_, val) => val && setChartMetric(val)}
      >
        <ToggleButton value="qty" sx={{ py: 0.35, fontSize: "0.75rem" }}>
          Units
        </ToggleButton>
        <ToggleButton value="value" sx={{ py: 0.35, fontSize: "0.75rem" }}>
          Valuation
        </ToggleButton>
      </ToggleButtonGroup>

      <FormControl size="small" sx={{ minWidth: 145 }}>
        <Select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          sx={{ fontSize: "0.8rem", height: 30 }}
        >
          <MenuItem value="all">All Categories</MenuItem>
          {categories.map((cat) => (
            <MenuItem key={cat} value={cat}>
              {cat}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
    </Box>
  );

  const renderContent = (isExpanded = false) => {
    if (loading) {
      return (
        <Box
          display="flex"
          justifyContent="center"
          alignItems="center"
          height="100%"
        >
          <CircularProgress size={28} />
        </Box>
      );
    }

    if (sizes.length === 0) {
      return (
        <Box
          display="flex"
          justifyContent="center"
          alignItems="center"
          height="100%"
        >
          <Typography variant="body2" color="text.secondary">
            No size/variant inventory found for the selected category.
          </Typography>
        </Box>
      );
    }

    return (
      <Grid container spacing={2.5} sx={{ height: "100%" }}>
        {/* Left: Size Bar Chart */}
        <Grid
          item
          xs={12}
          lg={isExpanded ? 7 : 7}
          sx={{ height: isExpanded ? "100%" : 265 }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={sizes}
              margin={{ top: 10, right: 15, left: 0, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="size"
                tick={{ fontSize: isExpanded ? 13 : 11, fontWeight: 600 }}
              />
              <YAxis
                tick={{ fontSize: isExpanded ? 13 : 11 }}
                tickFormatter={(val) =>
                  chartMetric === "value"
                    ? `₹${formatIndianNumber(Number(val))}`
                    : formatIndianNumber(Number(val))
                }
              />
              <Tooltip
                formatter={(val: number, name: string) =>
                  chartMetric === "value"
                    ? [currency(val), name]
                    : [`${val} Units`, name]
                }
                contentStyle={{
                  background: "#ffffff",
                  borderRadius: "8px",
                  fontSize: "0.85rem",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "0.78rem" }} />
              {chartMetric === "qty" ? (
                <>
                  <Bar
                    dataKey="in_stock_qty"
                    name="In-Stock Qty"
                    fill={theme.palette.primary.main}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                  <Bar
                    dataKey="sold_qty"
                    name="Net Sold Qty"
                    fill={theme.palette.success.main}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                </>
              ) : (
                <>
                  <Bar
                    dataKey="stock_value_mrp"
                    name="Stock Value (MRP)"
                    fill="#7e57c2"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                  <Bar
                    dataKey="stock_value_cost"
                    name="Stock Value (Cost)"
                    fill="#26a69a"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                </>
              )}
            </BarChart>
          </ResponsiveContainer>
        </Grid>

        {/* Right: Detailed Size Breakdown Table */}
        <Grid item xs={12} lg={isExpanded ? 5 : 5}>
          <TableContainer
            className="no-expand-click"
            sx={{ maxHeight: isExpanded ? "62vh" : 265 }}
          >
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>Size</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>
                    In Stock
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>
                    Net Sold
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>
                    Stock (MRP)
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>
                    Stock (Cost)
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {sizes.map((row) => (
                  <TableRow key={row.size} hover>
                    <TableCell sx={{ fontWeight: 700 }}>
                      {row.size}
                      <Typography
                        component="span"
                        variant="caption"
                        color="text.secondary"
                        sx={{ ml: 0.75 }}
                      >
                        ({row.variant_count})
                      </Typography>
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{
                        fontWeight: 700,
                        color:
                          row.in_stock_qty <= 0
                            ? theme.palette.error.main
                            : theme.palette.primary.main,
                      }}
                    >
                      {row.in_stock_qty}
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{
                        color:
                          row.sold_qty > 0
                            ? theme.palette.success.main
                            : "text.secondary",
                        fontWeight: row.sold_qty > 0 ? 600 : 400,
                      }}
                    >
                      {row.sold_qty}
                    </TableCell>
                    <TableCell align="right">
                      {currency(row.stock_value_mrp)}
                    </TableCell>
                    <TableCell align="right" sx={{ color: "text.secondary" }}>
                      {currency(row.stock_value_cost)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Grid>
      </Grid>
    );
  };

  return (
    <Box my={2}>
      <ExpandableChartCard
        title="Size-wise Inventory & Sales"
        subtitle={`In Stock: ${summary.total_in_stock_qty} Units • Net Sold: ${summary.total_sold_qty} Units`}
        badge={`${summary.unique_sizes} Sizes`}
        headerActions={headerControls}
        height={275}
        expandedChildren={renderContent(true)}
      >
        {renderContent(false)}
      </ExpandableChartCard>
    </Box>
  );
}
