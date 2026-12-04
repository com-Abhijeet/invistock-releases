"use client";

import { useEffect, useState, useCallback } from "react";
import { Box } from "@mui/material";
import Grid from "@mui/material/GridLegacy";
import PurchaseStatistics from "../components/purchase/PurchaseStatisticsSection";
import PurchaseTrendChart from "../components/purchase/PurchaseTrendChart";
import PurchaseCategoryPieChart from "../components/purchase/PurchaseCategoryPieChart";
import PurchaseTopPerformersGrid from "../components/purchase/PurchaseTopPerformersGrid";
import DashboardHeader from "../components/DashboardHeader";
import type { DashboardFilter } from "../lib/types/inventoryDashboardTypes";
import {
  fetchPurchaseStats,
  fetchPurchaseSummary,
  fetchPurchaseTrend,
} from "../lib/api/purchaseStatsService";
import type {
  PurchaseKPI,
  PurchaseSummary,
  MonthlyStat,
} from "../lib/types/purchaseStatsTypes";
import theme from "../../theme";

const getInitialFilters = (): DashboardFilter => {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 1);
  const end = new Date(now.getFullYear(), 11, 31);

  const formatDate = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  return {
    from: formatDate(start),
    to: formatDate(end),
    filter: "year",
  };
};

const PurchaseDashboard = () => {
  const [activeFilters, setActiveFilters] =
    useState<DashboardFilter>(getInitialFilters);

  const [summary, setSummary] = useState<PurchaseSummary | null>(null);
  const [trend, setTrend] = useState<MonthlyStat[] | null>(null);
  const [kpi, setKpi] = useState<PurchaseKPI | null>(null);

  const handleFilterChange = useCallback((newFilters: DashboardFilter) => {
    setActiveFilters((prev) => {
      if (
        prev.filter === newFilters.filter &&
        prev.from === newFilters.from &&
        prev.to === newFilters.to
      ) {
        return prev;
      }
      return newFilters;
    });
  }, []);

  const fetchAll = useCallback(async () => {
    const queryParams = {
      filter: activeFilters.filter,
      from: activeFilters.from,
      to: activeFilters.to,
      start_date: activeFilters.from,
      end_date: activeFilters.to,
    };
    const [summaryData, trendData, kpiData] = await Promise.all([
      fetchPurchaseSummary(queryParams),
      fetchPurchaseTrend(queryParams),
      fetchPurchaseStats(queryParams),
    ]);
    setSummary(summaryData);
    setTrend(trendData);
    setKpi(kpiData);
  }, [activeFilters]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  return (
    <Box
      p={2.5}
      sx={{
        backgroundColor: theme.palette.background.default,
        minHeight: "100vh",
      }}
    >
      <DashboardHeader
        title="Purchase Analytics"
        showSearch={false}
        showDateFilters={true}
        onFilterChange={handleFilterChange}
        onRefresh={fetchAll}
        initialFilter="year"
      />

      <PurchaseStatistics summary={summary} kpi={kpi} />

      <Grid container spacing={2.5}>
        <Grid item xs={12} lg={8}>
          <PurchaseTrendChart trend={trend} filters={activeFilters} />
        </Grid>

        <Grid item xs={12} lg={4}>
          <PurchaseCategoryPieChart filters={activeFilters} />
        </Grid>
      </Grid>

      <PurchaseTopPerformersGrid
        filters={activeFilters}
        key={`top-supp-${activeFilters.filter}-${activeFilters.from}-${activeFilters.to}`}
      />
    </Box>
  );
};

export default PurchaseDashboard;
