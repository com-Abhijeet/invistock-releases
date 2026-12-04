"use client";

import { useEffect, useState } from "react";
import { Box, CircularProgress } from "@mui/material";
import {
  AlertCircle,
  Clock,
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Sliders,
} from "lucide-react";
import theme from "../../../theme";
import { getInventoryHealthMetrics } from "../../lib/api/inventoryDashboardService";
import type {
  DashboardFilter,
  InventoryHealthMetrics,
} from "../../lib/types/inventoryDashboardTypes";
import { DataCard } from "../DataCard";

interface Props {
  filters?: DashboardFilter;
}

export default function InventoryHealthSection({ filters }: Props) {
  const [data, setData] = useState<InventoryHealthMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getInventoryHealthMetrics(filters)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, [filters]);

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" p={3}>
        <CircularProgress />
      </Box>
    );
  }

  const currency = (val: number | undefined) =>
    val
      ? `₹${Number(val).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
      : "₹0";

  const cards = [
    {
      title: "Stock In (Net Purchased)",
      value: `${data?.netPurchasedQty ?? 0} Units`,
      subtext: `In: ${data?.purchasedQty ?? 0} • Pur. Ret: -${
        data?.purchaseReturnQty ?? 0
      } (${currency(data?.netPurchaseValue)})`,
      icon: <ArrowDownLeft size={22} />,
      color: theme.palette.primary.main,
    },
    {
      title: "Stock Out (Net Sold)",
      value: `${data?.netSoldQty ?? 0} Units`,
      subtext: `Sold: ${data?.soldQty ?? 0} • Sales Ret: +${
        data?.salesReturnQty ?? 0
      } (${currency(data?.netSalesValue)})`,
      icon: <ArrowUpRight size={22} />,
      color: theme.palette.success.main,
    },
    {
      title: "Stock Adjustments",
      value: `+${data?.adjustmentGainQty ?? 0} / -${
        data?.adjustmentLossQty ?? 0
      }`,
      subtext: `Gains: ${currency(data?.adjustmentGainValue)} • Loss: ${currency(
        data?.adjustmentLossValue,
      )}`,
      icon: <Sliders size={22} />,
      color: theme.palette.info.main,
    },
    {
      title: "Expired Batches",
      value: data?.expiredCount || 0,
      subtext: `Val: ${currency(data?.expiredValue)} (In-Stock)`,
      icon: <AlertCircle size={22} />,
      color: theme.palette.error.main,
    },
    {
      title: "Expiring in 30 Days",
      value: data?.expiringSoonCount || 0,
      subtext: `Val: ${currency(data?.expiringSoonValue)}`,
      icon: <Clock size={22} />,
      color: theme.palette.warning.main,
    },
    {
      title: "30-Day Net Sales",
      value: currency(data?.monthlySalesVolume),
      subtext: "Rolling 30-Day Revenue Velocity",
      icon: <Activity size={22} />,
      color: "#7e57c2",
    },
  ];

  return (
    <Box mt={1} mb={2}>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: 2,
        }}
      >
        {cards.map((card, index) => (
          <DataCard
            key={index}
            title={card.title}
            value={card.value}
            subtext={card.subtext}
            icon={card.icon}
            color={card.color}
          />
        ))}
      </Box>
    </Box>
  );
}
