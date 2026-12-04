"use client";

import { useEffect, useState } from "react";
import { getSlowMovingProducts } from "../../lib/api/inventoryDashboardService";
import type {
  DashboardFilter,
  MovingProduct,
} from "../../lib/types/inventoryDashboardTypes";
import { Box, Typography, List, ListItem, Divider } from "@mui/material";
import Grid from "@mui/material/GridLegacy";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import ExpandableChartCard from "../common/ExpandableChartCard";
import theme from "../../../theme";

const formatNumber = (num: number | undefined): string => {
  if (num === undefined) return "0";
  if (num >= 10000000) return (num / 10000000).toFixed(2) + " Cr";
  if (num >= 100000) return (num / 100000).toFixed(2) + " L";
  if (num >= 1000) return (num / 1000).toFixed(1) + " K";
  return num.toString();
};

export default function SlowMovingProducts({
  filters,
}: {
  filters: DashboardFilter;
}) {
  const [products, setProducts] = useState<MovingProduct[]>([]);

  useEffect(() => {
    getSlowMovingProducts(filters).then(setProducts);
  }, [filters]);

  const renderList = (maxHeight: number | string = 215) => (
    <List
      dense
      className="no-expand-click"
      sx={{ maxHeight, overflow: "auto", py: 0 }}
    >
      {products.map((p, i) => (
        <Box key={p.id || i}>
          <ListItem disablePadding sx={{ py: 0.65 }}>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                width: "100%",
                gap: 1,
              }}
            >
              <Typography
                variant="body2"
                sx={{ fontWeight: 600, flexShrink: 0, width: 22 }}
              >
                {i + 1}.
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  flexGrow: 1,
                  fontWeight: 500,
                  overflow: "hidden",
                  whiteSpace: "nowrap",
                  textOverflow: "ellipsis",
                }}
              >
                {p.name}
              </Typography>
              <Typography
                variant="caption"
                color="warning.main"
                sx={{
                  flexShrink: 0,
                  minWidth: 72,
                  textAlign: "right",
                  fontWeight: 700,
                }}
              >
                Stock: {p.current_stock ?? 0}
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ flexShrink: 0, minWidth: 60, textAlign: "right" }}
              >
                Sold: {p.qty_sold}
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{
                  flexShrink: 0,
                  minWidth: 78,
                  textAlign: "right",
                  fontWeight: 600,
                }}
              >
                ₹{formatNumber(p.stock_value_cost ?? p.revenue)}
              </Typography>
            </Box>
          </ListItem>
          {i < products.length - 1 && <Divider component="li" />}
        </Box>
      ))}
    </List>
  );

  return (
    <ExpandableChartCard
      title="Slow Moving & Dead Stock"
      subtitle="Click to expand tied-up capital chart"
      badge={`${products.length} Items`}
      height={220}
      expandedChildren={
        <Grid container spacing={3} sx={{ height: "100%" }}>
          <Grid item xs={12} md={7} sx={{ height: "100%" }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                layout="vertical"
                data={products}
                margin={{ left: 20, right: 20, top: 10, bottom: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={150}
                  tick={{ fontSize: 12 }}
                />
                <Tooltip />
                <Bar
                  dataKey="current_stock"
                  name="Idle Stock Units"
                  fill={theme.palette.warning.main}
                  radius={[0, 6, 6, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </Grid>
          <Grid item xs={12} md={5}>
            {renderList("60vh")}
          </Grid>
        </Grid>
      }
    >
      {renderList(215)}
    </ExpandableChartCard>
  );
}
