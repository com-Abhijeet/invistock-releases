"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Box,
  Typography,
  CircularProgress,
  useTheme,
  Stack,
  Button,
} from "@mui/material";
import Grid from "@mui/material/GridLegacy";
import {
  TrendingUp,
  TrendingDown,
  Users,
  Store,
  Package,
  Wallet,
  CreditCard,
  DollarSign,
  Activity,
  AlertTriangle,
  ShoppingCart,
  BarChart3,
  Calendar,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  BarChart,
  Bar,
  Cell,
  PieChart,
  Pie,
} from "recharts";
import { api } from "../lib/api/api";
import DashboardHeader from "../components/DashboardHeader";
import { DashboardFilter } from "../lib/types/inventoryDashboardTypes";
import { DataCard as StatCard } from "../components/DataCard";
import ExpandableChartCard from "../components/common/ExpandableChartCard";

export default function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>(null);
  const [charts, setCharts] = useState<any>(null);
  const [filters, setFilters] = useState<DashboardFilter>({
    filter: "month",
    from: "",
    to: "",
  });
  const theme = useTheme();

  const handleLifetimeClick = () => {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0",
    )}-${String(now.getDate()).padStart(2, "0")}`;
    const startOfLifetime = "2025-01-01";

    const payload = JSON.stringify({
      filterType: "custom",
      year: now.getFullYear(),
      from: startOfLifetime,
      to: today,
    });
    localStorage.setItem("dashboardFilter_v2", payload);
    sessionStorage.setItem("dashboardFilter_v2", payload);
    window.dispatchEvent(new Event("kosh-dashboard-filter-sync"));

    setFilters({
      filter: "custom",
      from: startOfLifetime,
      to: today,
    });
  };

  const isLifetimeActive =
    filters.from === "2025-01-01" && filters.filter === "custom";

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/api/dashboard/summary", { params: filters });
      setStats(res.data.data.stats);
      setCharts(res.data.data.charts);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const formatCurrency = (val: number) =>
    `₹${(val || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
  const COLORS = ["#1976d2", "#00C49F", "#FFBB28", "#FF8042", "#7e57c2"];

  const renderFinancialTrendChart = () => (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={charts?.financialTrend || []}>
        <defs>
          <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="5%"
              stopColor={theme.palette.primary.main}
              stopOpacity={0.22}
            />
            <stop
              offset="95%"
              stopColor={theme.palette.primary.main}
              stopOpacity={0}
            />
          </linearGradient>
          <linearGradient id="colorProf" x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="5%"
              stopColor={theme.palette.success.main}
              stopOpacity={0.22}
            />
            <stop
              offset="95%"
              stopColor={theme.palette.success.main}
              stopOpacity={0}
            />
          </linearGradient>
        </defs>
        <XAxis
          dataKey="date"
          fontSize={11}
          tickFormatter={(val) => new Date(val).getDate().toString()}
        />
        <YAxis fontSize={11} />
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <Tooltip formatter={(val: number) => formatCurrency(val)} />
        <Legend />
        <Area
          type="monotone"
          dataKey="revenue"
          name="Net Taxable Revenue"
          stroke={theme.palette.primary.main}
          fill="url(#colorRev)"
          strokeWidth={2.5}
        />
        <Area
          type="monotone"
          dataKey="profit"
          name="Gross Profit"
          stroke={theme.palette.success.main}
          fill="url(#colorProf)"
          strokeWidth={2.5}
        />
      </AreaChart>
    </ResponsiveContainer>
  );

  return (
    <Box
      p={2.5}
      sx={{
        bgcolor: theme.palette.background.default,
        minHeight: "100vh",
      }}
    >
      <DashboardHeader
        title="Executive Dashboard"
        showSearch={false}
        onFilterChange={setFilters}
        onRefresh={fetchData}
        initialFilter="month"
        actions={
          <Button
            variant={isLifetimeActive ? "contained" : "outlined"}
            color="primary"
            size="small"
            onClick={handleLifetimeClick}
            startIcon={<Calendar size={16} />}
            sx={{
              borderRadius: 4,
              textTransform: "none",
              borderColor: isLifetimeActive
                ? "primary.main"
                : "rgba(0,0,0,0.12)",
              color: isLifetimeActive ? "white" : "text.secondary",
            }}
          >
            Lifetime (since 2025)
          </Button>
        }
      />
      {loading || !stats ? (
        <Box
          display="flex"
          justifyContent="center"
          alignItems="center"
          height="60vh"
          gap={1.5}
        >
          <CircularProgress size={28} />
          <Typography variant="body2" color="text.secondary">
            Loading Dashboard Data...
          </Typography>
        </Box>
      ) : (
        <>
          {/* --- ROW 1: KEY FINANCIALS (PROFITABILITY, RETURNS & GST) --- */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
              gap: 2,
              mb: 2.5,
            }}
          >
            <StatCard
              title="Net Sales (Inc. Tax)"
              value={formatCurrency(stats.netSales ?? stats.revenue)}
              subtext={`Gross: ${formatCurrency(stats.grossSales)} • CN: -${formatCurrency(stats.salesReturns)}`}
              icon={<ShoppingCart size={20} />}
              color={theme.palette.primary.main}
            />
            <StatCard
              title="Net Revenue (Taxable)"
              value={formatCurrency(stats.revenue)}
              subtext={`${stats.invoiceCount} Invoices Generated`}
              icon={<DollarSign size={20} />}
              color={theme.palette.info.main}
            />
            <StatCard
              title="Cost of Goods (COGS)"
              value={formatCurrency(stats.cogs)}
              subtext={`Gross Profit: ${formatCurrency(stats.grossProfit)} (${stats.grossMargin ?? 0}%)`}
              icon={<Package size={20} />}
              color={theme.palette.warning.main}
            />
            <StatCard
              title="Net GST Liability"
              value={formatCurrency(stats.netGstPayable)}
              subtext={`Out: ${formatCurrency(stats.outputGst)} • ITC: ${formatCurrency(stats.inputGst)}`}
              icon={<BarChart3 size={20} />}
              color="#7e57c2"
            />
            <StatCard
              title="Operational Expenses"
              value={formatCurrency(stats.expenses)}
              subtext="Rent, Bills, Salaries"
              icon={<TrendingDown size={20} />}
              color={theme.palette.error.main}
            />
            <StatCard
              title="Net Profit"
              value={formatCurrency(stats.netProfit)}
              subtext={`Net Margin: ${stats.margin}%`}
              icon={<TrendingUp size={20} />}
              color={
                stats.netProfit >= 0
                  ? theme.palette.success.main
                  : theme.palette.error.main
              }
            />
          </Box>

          <Grid container spacing={2.5} mb={2.5}>
            {/* --- ROW 2: EXPANDABLE CHART (70%) --- */}
            <Grid item xs={12} md={8}>
              <ExpandableChartCard
                title="Revenue vs Profit Trend"
                subtitle="Click chart to expand full-screen trend analysis"
                height={310}
                expandedChildren={renderFinancialTrendChart()}
              >
                {renderFinancialTrendChart()}
              </ExpandableChartCard>
            </Grid>

            {/* --- ROW 2: CASH FLOW (30%) --- */}
            <Grid item xs={12} md={4}>
              <Stack spacing={2} height="100%">
                <StatCard
                  title="Money In (Received)"
                  value={formatCurrency(stats.moneyIn)}
                  subtext="Customer Collections"
                  icon={<Wallet size={20} />}
                  color={theme.palette.success.main}
                />
                <StatCard
                  title="Money Out (Paid)"
                  value={formatCurrency(stats.moneyOut)}
                  subtext="Supplier Payouts + Expenses"
                  icon={<CreditCard size={20} />}
                  color={theme.palette.error.main}
                />
                <StatCard
                  title="Net Cash Flow"
                  value={formatCurrency(stats.netCashFlow)}
                  subtext="Actual Cash Movement"
                  icon={<Activity size={20} />}
                  color={theme.palette.primary.main}
                />
              </Stack>
            </Grid>
          </Grid>

          {/* --- ROW 3: ACCOUNTS & INVENTORY HEALTH --- */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
              gap: 2,
              mb: 2.5,
            }}
          >
            <StatCard
              title="Receivables"
              value={formatCurrency(stats.receivables)}
              subtext="Pending from Customers"
              icon={<Users size={18} />}
              color="#ed6c02"
            />
            <StatCard
              title="Payables"
              value={formatCurrency(stats.payables)}
              subtext="Owed to Suppliers"
              icon={<Store size={18} />}
              color={theme.palette.error.main}
            />
            <StatCard
              title="Stock (Cost)"
              value={formatCurrency(stats.stockCost)}
              subtext="Asset Cost Valuation"
              icon={<Package size={18} />}
              color={theme.palette.primary.main}
            />
            <StatCard
              title="Stock (MRP)"
              value={formatCurrency(stats.stockMrp)}
              subtext="Retail Potential"
              icon={<BarChart3 size={18} />}
              color="#7e57c2"
            />
            <StatCard
              title="Low Stock"
              value={stats.lowStock}
              subtext={`${stats.outOfStock || 0} Out of Stock`}
              icon={<AlertTriangle size={18} />}
              color={theme.palette.error.main}
            />
            <StatCard
              title="Avg Order Val"
              value={formatCurrency(stats.avgOrderValue)}
              subtext="Per Net Invoice"
              icon={<ShoppingCart size={18} />}
              color="#00897b"
            />
          </Box>

          {/* --- ROW 4: EXPANDABLE SECONDARY CHARTS --- */}
          <Grid container spacing={2.5}>
            <Grid item xs={12} md={4}>
              <ExpandableChartCard
                title="Payment Methods"
                subtitle="Click to expand payment mode split"
                height={240}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={charts.paymentModes}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={4}
                    >
                      {charts.paymentModes.map((_entry: any, index: number) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={COLORS[index % COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val: number) => formatCurrency(val)} />
                    <Legend verticalAlign="bottom" height={32} />
                  </PieChart>
                </ResponsiveContainer>
              </ExpandableChartCard>
            </Grid>

            <Grid item xs={12} md={4}>
              <ExpandableChartCard
                title="Top Categories (Net Revenue)"
                subtitle="Click to expand category bar chart"
                height={240}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={charts.categoryPerformance}
                    layout="vertical"
                    margin={{ left: 15, right: 15 }}
                  >
                    <XAxis type="number" hide />
                    <YAxis
                      dataKey="name"
                      type="category"
                      width={100}
                      style={{ fontSize: "11px" }}
                    />
                    <Tooltip formatter={(val: number) => formatCurrency(val)} />
                    <Bar dataKey="value" fill="#8884d8" radius={[0, 5, 5, 0]}>
                      {charts.categoryPerformance.map(
                        (_entry: any, index: number) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={COLORS[index % COLORS.length]}
                          />
                        ),
                      )}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ExpandableChartCard>
            </Grid>

            <Grid item xs={12} md={4}>
              <ExpandableChartCard
                title="Inventory Value by Category"
                subtitle="Click to expand asset distribution"
                height={240}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={charts.stockDistribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      innerRadius={45}
                    >
                      {charts.stockDistribution.map(
                        (_entry: any, index: number) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={COLORS[index % COLORS.length]}
                          />
                        ),
                      )}
                    </Pie>
                    <Tooltip formatter={(val: number) => formatCurrency(val)} />
                    <Legend verticalAlign="bottom" height={32} />
                  </PieChart>
                </ResponsiveContainer>
              </ExpandableChartCard>
            </Grid>
          </Grid>
        </>
      )}
    </Box>
  );
}
