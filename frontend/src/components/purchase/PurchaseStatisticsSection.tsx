"use client";

import { useState } from "react";
import { Box, CircularProgress, Button, Collapse, Stack } from "@mui/material";
import { DataCard } from "../../components/DataCard";
import {
  BarChart3,
  AlertCircle,
  ShoppingBag,
  User,
  CreditCard,
  RotateCcw,
  Receipt,
  Percent,
  Package,
  Store,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import theme from "../../../theme";
import type {
  PurchaseKPI,
  PurchaseSummary,
} from "../../lib/types/purchaseStatsTypes";

interface Props {
  summary: PurchaseSummary | null;
  kpi: PurchaseKPI | null;
}

const currency = (val: number | null | undefined) =>
  val !== undefined && val !== null
    ? `₹${Number(val).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
    : "₹0";

const PurchaseStatistics = ({ summary, kpi }: Props) => {
  const [showMore, setShowMore] = useState(false);

  if (!summary || !kpi) {
    return (
      <Box display="flex" justifyContent="center" p={2}>
        <CircularProgress size={26} />
      </Box>
    );
  }

  // Row 1: Primary Uncluttered Row (6 core cards)
  const primaryStats = [
    {
      title: "Net Purchase",
      value: currency(summary.net_amount ?? summary.total_amount),
      subtext: `Gross: ${currency(summary.gross_amount)} • ${kpi.total_purchases || 0} Bills`,
      icon: <BarChart3 size={20} />,
      color: theme.palette.primary.main,
    },
    {
      title: "Purchase Returns (DN)",
      value: currency(summary.return_amount),
      subtext: `${summary.debit_note_count ?? 0} DN • ${summary.returned_units ?? 0} Units`,
      icon: <RotateCcw size={20} />,
      color: theme.palette.warning.main,
    },
    {
      title: "Net Input GST (ITC)",
      value: currency(summary.net_input_gst),
      subtext: `Taxable: ${currency(summary.net_taxable)}`,
      icon: <Percent size={20} />,
      color: "#7e57c2",
    },
    {
      title: "Money Paid (Out)",
      value: currency(summary.paid_amount),
      subtext: `Ledger Out: ${currency(summary.money_out ?? summary.paid_amount)}`,
      icon: <ShoppingBag size={20} />,
      color: theme.palette.success.main,
    },
    {
      title: "Period Unpaid",
      value: currency(summary.unpaid_amount),
      subtext: `${kpi.pending_purchases ?? 0} Unpaid • All-Time: ${currency(summary.all_time_payables)}`,
      icon: <AlertCircle size={20} />,
      color: theme.palette.error.main,
    },
    {
      title: "Top Supplier",
      value: kpi.top_supplier?.supplier_name || "No Data",
      subtext: `${kpi.unique_suppliers ?? 0} Active Suppliers`,
      icon: <User size={20} />,
      color: theme.palette.info.dark,
    },
  ];

  // Row 2: Secondary Expandable Row (4 cards)
  const secondaryStats = [
    {
      title: "Gross Billed",
      value: currency(summary.gross_amount ?? summary.total_amount),
      subtext: `${summary.purchased_units ?? 0} Gross Units`,
      icon: <Receipt size={20} />,
      color: theme.palette.primary.light,
    },
    {
      title: "All-Time Payables",
      value: currency(summary.all_time_payables),
      subtext: "Total Reconciled Supplier Dues",
      icon: <Store size={20} />,
      color: "#d32f2f",
    },
    {
      title: "Net Units Purchased",
      value: summary.net_units ?? 0,
      subtext: `In: ${summary.purchased_units ?? 0} • Ret: ${summary.returned_units ?? 0}`,
      icon: <Package size={20} />,
      color: theme.palette.info.main,
    },
    {
      title: "Avg. Purchase Value",
      value: currency(kpi.avg_purchase_value),
      subtext: `Max Bill: ${currency(kpi.max_purchase)}`,
      icon: <CreditCard size={20} />,
      color: theme.palette.secondary.dark,
    },
  ];

  return (
    <Box mb={2.5}>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: 2,
        }}
      >
        {primaryStats.map((stat, index) => (
          <DataCard
            key={`r1-${index}`}
            title={stat.title}
            value={stat.value}
            subtext={stat.subtext}
            icon={stat.icon}
            color={stat.color}
            onClick={() => setShowMore((prev) => !prev)}
          />
        ))}
      </Box>

      <Collapse in={showMore} timeout="auto" unmountOnExit>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 2,
            mt: 2,
          }}
        >
          {secondaryStats.map((stat, index) => (
            <DataCard
              key={`r2-${index}`}
              title={stat.title}
              value={stat.value}
              subtext={stat.subtext}
              icon={stat.icon}
              color={stat.color}
            />
          ))}
        </Box>
      </Collapse>

      <Stack direction="row" justifyContent="flex-end" mt={1}>
        <Button
          size="small"
          onClick={() => setShowMore((prev) => !prev)}
          endIcon={
            showMore ? <ChevronUp size={15} /> : <ChevronDown size={15} />
          }
          sx={{
            textTransform: "none",
            fontSize: "0.76rem",
            fontWeight: 600,
            color: "text.secondary",
            py: 0.25,
          }}
        >
          {showMore
            ? "Hide Extended Metrics"
            : "Show More Metrics (Gross Billed, All-Time Payables, Net Units, Avg/Max Bill)"}
        </Button>
      </Stack>
    </Box>
  );
};

export default PurchaseStatistics;
