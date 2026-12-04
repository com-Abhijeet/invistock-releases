"use client";
import { useEffect, useState } from "react";
import { Box, CircularProgress, Button, Collapse, Stack } from "@mui/material";
import { DataCard } from "../../components/DataCard";
import {
  BarChart3,
  Users,
  ShoppingBag,
  AlertCircle,
  RotateCcw,
  Receipt,
  TrendingUp,
  Percent,
  Wallet,
  FileText,
  PackageCheck,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import theme from "../../../theme";
import {
  fetchFinancialMetrics,
  fetchOrderMetrics,
} from "../../lib/api/salesStatsService";
import type {
  ApiFilterParams,
  DashboardFilter,
} from "../../lib/types/inventoryDashboardTypes";
import type {
  FinancialMetrics,
  OrderMetrics,
} from "../../lib/types/salesStatsTypes";

interface SalesStatisticsProps {
  filters: DashboardFilter;
}

const SalesStatistics = ({ filters }: SalesStatisticsProps) => {
  const [financial, setFinancial] = useState<FinancialMetrics | null>(null);
  const [order, setOrder] = useState<OrderMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [showMore, setShowMore] = useState(false);

  const loadData = async () => {
    setLoading(true);

    const apiParams: ApiFilterParams = {
      filter: filters.filter!,
      from: filters.from,
      to: filters.to,
      startDate: filters.from,
      endDate: filters.to,
      query: filters.query,
    };

    try {
      const [fm, om] = await Promise.all([
        fetchFinancialMetrics(apiParams),
        fetchOrderMetrics(apiParams),
      ]);
      setFinancial(fm);
      setOrder(om);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [filters]);

  const currency = (val: number | null | undefined) =>
    val !== undefined && val !== null
      ? `₹${Number(val).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
      : "₹0";

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" p={2}>
        <CircularProgress size={26} />
      </Box>
    );
  }

  const repeatRate = order?.uniqueCustomers
    ? Math.round((order.repeatCustomers / order.uniqueCustomers) * 100)
    : 0;

  // Primary Uncluttered Row (6 core cards)
  const primaryStats = [
    {
      title: "Net Sales",
      value: currency(financial?.netSales ?? financial?.totalSales),
      subtext: `Gross: ${currency(financial?.grossSales)} • ${order?.salesCount ?? 0} Bills`,
      icon: <BarChart3 size={20} />,
      color: theme.palette.primary.main,
    },
    {
      title: "Sales Returns (CN)",
      value: currency(financial?.totalReturns),
      subtext: `${financial?.returnCount ?? 0} CN • ${financial?.returnedUnits ?? 0} Units (${financial?.returnRate ?? 0}%)`,
      icon: <RotateCcw size={20} />,
      color: theme.palette.error.main,
    },
    {
      title: "Actual Profit & Margin",
      value: `${financial?.grossProfitMargin ?? 0}%`,
      subtext: `Profit: ${currency(financial?.grossProfit)} • COGS: ${currency(financial?.totalCOGS)}`,
      icon: <TrendingUp size={20} />,
      color:
        (financial?.grossProfit ?? 0) >= 0
          ? theme.palette.success.main
          : theme.palette.error.main,
    },
    {
      title: "Net Output GST",
      value: currency(financial?.netOutputGst),
      subtext: `Taxable: ${currency(financial?.netTaxableSales)}`,
      icon: <Percent size={20} />,
      color: "#7e57c2",
    },
    {
      title: "Money Received (In)",
      value: currency(financial?.totalPaid),
      subtext: `Cash/Bank In: ${currency(financial?.moneyIn)}`,
      icon: <Wallet size={20} />,
      color: theme.palette.success.dark,
    },
    {
      title: "Period Outstanding",
      value: currency(financial?.outstanding),
      subtext: `${order?.pendingCount ?? 0} Pending • All-Time: ${currency(financial?.allTimeReceivables)}`,
      icon: <AlertCircle size={20} />,
      color: theme.palette.warning.main,
    },
  ];

  // Secondary Expandable Row (6 detailed operational cards)
  const secondaryStats = [
    {
      title: "Gross Billed",
      value: currency(financial?.grossSales),
      subtext: `Avg Bill: ${currency(financial?.avgSale)}`,
      icon: <Receipt size={20} />,
      color: theme.palette.primary.light,
    },
    {
      title: "Total Discounts",
      value: currency(financial?.totalDiscount),
      subtext: `Item + Bill Discounts`,
      icon: <ShoppingBag size={20} />,
      color: theme.palette.secondary.dark,
    },
    {
      title: "All-Time Receivables",
      value: currency(financial?.allTimeReceivables),
      subtext: `Total Customer Market Dues`,
      icon: <AlertCircle size={20} />,
      color: "#ed6c02",
    },
    {
      title: "Net Units Sold",
      value: financial?.netUnitsSold ?? 0,
      subtext: `Sold: ${financial?.soldUnits ?? 0} • Ret: ${financial?.returnedUnits ?? 0}`,
      icon: <PackageCheck size={20} />,
      color: theme.palette.info.main,
    },
    {
      title: "Unique Customers",
      value: order?.uniqueCustomers ?? 0,
      subtext: `Repeat Rate: ${repeatRate}% (${order?.repeatCustomers ?? 0})`,
      icon: <Users size={20} />,
      color: theme.palette.info.dark,
    },
    {
      title: "Quotes / Estimates",
      value: order?.quotesCount ?? 0,
      subtext: `Val: ${currency(order?.quotesValue)} • Settled: ${order?.paidPercentage ?? 0}%`,
      icon: <FileText size={20} />,
      color: theme.palette.text.secondary,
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
            key={`pri-${index}`}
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
              key={`sec-${index}`}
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
            : "Show More Metrics (Discounts, Units, Customers, Quotes)"}
        </Button>
      </Stack>
    </Box>
  );
};

export default SalesStatistics;
