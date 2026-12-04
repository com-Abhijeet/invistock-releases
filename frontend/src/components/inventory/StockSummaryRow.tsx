"use client";

import {
  Box,
  Typography,
  Divider,
  Card,
  CardContent,
  Tooltip,
} from "@mui/material";
import { useEffect, useState } from "react";
import { getTotalStockSummary } from "../../lib/api/inventoryDashboardService";
import type {
  TotalStockSummaryResponse,
  StockByCategory,
} from "../../lib/types/inventoryDashboardTypes";

const formatFullCurrency = (value: number | undefined): string =>
  `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

export default function StockSummaryRow() {
  const [data, setData] = useState<TotalStockSummaryResponse | null>(null);

  useEffect(() => {
    getTotalStockSummary().then(setData).catch(console.error);
  }, []);

  if (!data) return null;

  const { overall, byCategory } = data;

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "stretch",
        gap: 2,
        py: 1,
        overflowX: "auto",
      }}
    >
      {/* 🔹 Total Stock (MRP Valuation) Card */}
      <Tooltip
        title={`Total Units: ${overall.total_quantity} | Retail (MRP): ${formatFullCurrency(
          overall.total_value,
        )} | Potential Margin: ${formatFullCurrency(overall.potential_profit)}`}
        arrow
      >
        <Card
          elevation={0}
          sx={{
            minWidth: 195,
            flexShrink: 0,
            bgcolor: "#ffffff",
            borderRadius: "14px",
            border: "1px solid rgba(26, 39, 68, 0.08)",
            borderLeft: "4px solid #1976d2",
            cursor: "help",
          }}
        >
          <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
            <Typography
              fontSize="clamp(1.1rem, 1.35vw, 1.35rem)"
              fontWeight={800}
              color="primary"
            >
              {formatFullCurrency(overall.total_value)}
            </Typography>
            <Typography fontSize="0.85rem" fontWeight={700} mt={0.25}>
              Stock (MRP)
            </Typography>
            <Typography fontSize="0.74rem" color="text.secondary">
              {overall.total_quantity || 0} Units in Stock
            </Typography>
          </CardContent>
        </Card>
      </Tooltip>

      {/* 🔹 Total Stock (Cost Valuation) Card */}
      <Tooltip
        title={`Asset Cost Value: ${formatFullCurrency(
          overall.total_cost_value,
        )} | Potential Profit: ${formatFullCurrency(overall.potential_profit)}`}
        arrow
      >
        <Card
          elevation={0}
          sx={{
            minWidth: 195,
            flexShrink: 0,
            bgcolor: "#ffffff",
            borderRadius: "14px",
            border: "1px solid rgba(26, 39, 68, 0.08)",
            borderLeft: "4px solid #2e7d32",
            cursor: "help",
          }}
        >
          <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
            <Typography
              fontSize="clamp(1.1rem, 1.35vw, 1.35rem)"
              fontWeight={800}
              color="success.main"
            >
              {formatFullCurrency(overall.total_cost_value)}
            </Typography>
            <Typography fontSize="0.85rem" fontWeight={700} mt={0.25}>
              Stock (Cost)
            </Typography>
            <Typography fontSize="0.74rem" color="text.secondary">
              Margin: {formatFullCurrency(overall.potential_profit)}
            </Typography>
          </CardContent>
        </Card>
      </Tooltip>

      {/* 🔹 Unique SKUs & Variants */}
      <Tooltip
        title={`Active Products: ${overall.total_skus || 0} | Active Batches: ${
          overall.active_batches || 0
        } | Active Variants: ${overall.active_variants || 0}`}
        arrow
      >
        <Card
          elevation={0}
          sx={{
            minWidth: 175,
            flexShrink: 0,
            bgcolor: "#ffffff",
            borderRadius: "14px",
            border: "1px solid rgba(26, 39, 68, 0.08)",
            borderLeft: "4px solid #9c27b0",
            cursor: "help",
          }}
        >
          <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
            <Typography
              fontSize="clamp(1.1rem, 1.35vw, 1.35rem)"
              fontWeight={800}
              color="secondary"
            >
              {overall.total_skus || 0}
            </Typography>
            <Typography fontSize="0.85rem" fontWeight={700} mt={0.25}>
              Active Products
            </Typography>
            <Typography fontSize="0.74rem" color="text.secondary">
              {overall.active_variants || 0} Variants •{" "}
              {overall.active_batches || 0} Batches
            </Typography>
          </CardContent>
        </Card>
      </Tooltip>

      {/* 🔹 Out of Stock */}
      <Card
        elevation={0}
        sx={{
          minWidth: 145,
          flexShrink: 0,
          bgcolor: "#ffffff",
          borderRadius: "14px",
          border: "1px solid rgba(26, 39, 68, 0.08)",
          borderLeft: "4px solid #d32f2f",
        }}
      >
        <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
          <Typography
            fontSize="clamp(1.1rem, 1.35vw, 1.35rem)"
            fontWeight={800}
            color="error"
          >
            {overall.out_of_stock || 0}
          </Typography>
          <Typography fontSize="0.85rem" fontWeight={700} mt={0.25}>
            Out of Stock
          </Typography>
          <Typography fontSize="0.74rem" color="text.secondary">
            Action Needed
          </Typography>
        </CardContent>
      </Card>

      {/* 🔹 Low Stock */}
      <Card
        elevation={0}
        sx={{
          minWidth: 145,
          flexShrink: 0,
          bgcolor: "#ffffff",
          borderRadius: "14px",
          border: "1px solid rgba(26, 39, 68, 0.08)",
          borderLeft: "4px solid #ed6c02",
        }}
      >
        <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
          <Typography
            fontSize="clamp(1.1rem, 1.35vw, 1.35rem)"
            fontWeight={800}
            color="warning.main"
          >
            {overall.low_stock || 0}
          </Typography>
          <Typography fontSize="0.85rem" fontWeight={700} mt={0.25}>
            Low Stock
          </Typography>
          <Typography fontSize="0.74rem" color="text.secondary">
            Needs Restock
          </Typography>
        </CardContent>
      </Card>

      {/* 🔹 Vertical Divider */}
      <Divider orientation="vertical" flexItem />

      {/* 🔹 Category Cards - Horizontal Scroll */}
      <Box
        sx={{
          display: "flex",
          gap: 1.5,
          overflowX: "auto",
        }}
      >
        {byCategory.map((cat: StockByCategory, index) => (
          <Tooltip
            key={index}
            arrow
            title={`Category: ${cat.category || "Uncategorized"} | Qty: ${
              cat.total_quantity
            } units | MRP Val: ${formatFullCurrency(
              cat.total_value,
            )} | Cost Val: ${formatFullCurrency(cat.total_cost_value)}`}
          >
            <Card
              elevation={0}
              sx={{
                minWidth: 175,
                flexShrink: 0,
                bgcolor: "#ffffff",
                borderRadius: "14px",
                border: "1px solid rgba(26, 39, 68, 0.08)",
                borderLeft: "4px solid #7e57c2",
                cursor: "help",
              }}
            >
              <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
                <Typography
                  fontSize="clamp(1.05rem, 1.25vw, 1.25rem)"
                  fontWeight={800}
                  color="#7e57c2"
                >
                  {formatFullCurrency(cat.total_value)}
                </Typography>
                <Typography fontSize="0.84rem" fontWeight={700} mt={0.25}>
                  {cat.category || "Uncategorized"}
                </Typography>
                <Typography fontSize="0.73rem" color="text.secondary">
                  {cat.total_quantity || 0} Units ({cat.sku_count || 0} SKUs)
                </Typography>
              </CardContent>
            </Card>
          </Tooltip>
        ))}
      </Box>
    </Box>
  );
}
