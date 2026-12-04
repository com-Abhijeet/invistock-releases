"use client";

import { useState, useCallback } from "react";
import { Box } from "@mui/material";
import Grid from "@mui/material/GridLegacy";
import DashboardHeader from "../components/DashboardHeader";
import type { DashboardFilter } from "../lib/types/inventoryDashboardTypes";
import SalesCategoryPieChart from "../components/sales/SalesCategoryPieChart";
import SalesStatistics from "../components/sales/SalesStatistics";
import SalesTrendChart from "../components/sales/SalesTrendChart";
import TopPerformersGrid from "../components/sales/TopPerformersGrid";
import theme from "../../theme";

const getInitialFilters = (): DashboardFilter => {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);

  const formatDate = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  return {
    from: formatDate(start),
    to: formatDate(end),
    filter: "month",
  };
};

const SalesDashboard = () => {
  const [activeFilters, setActiveFilters] =
    useState<DashboardFilter>(getInitialFilters);

  const [refreshKey, setRefreshKey] = useState(0);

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

  const finalFilters = {
    from: activeFilters.from,
    to: activeFilters.to,
    filter: activeFilters.filter || "month",
    query: "",
  };

  const handleRefresh = () => {
    setRefreshKey((prev) => prev + 1);
  };

  return (
    <Box
      p={2.5}
      sx={{
        backgroundColor: theme.palette.background.default,
        minHeight: "100vh",
      }}
    >
      <DashboardHeader
        title="Sales Analytics"
        showSearch={false}
        showDateFilters={true}
        onRefresh={handleRefresh}
        onFilterChange={handleFilterChange}
      />

      <SalesStatistics filters={finalFilters} key={`stats-${refreshKey}`} />

      <Grid container spacing={2.5}>
        <Grid item xs={12} lg={8}>
          <SalesTrendChart filters={finalFilters} key={`trend-${refreshKey}`} />
        </Grid>

        <Grid item xs={12} lg={4}>
          <SalesCategoryPieChart
            filters={finalFilters}
            key={`pie-${refreshKey}`}
          />
        </Grid>
      </Grid>

      <TopPerformersGrid filters={finalFilters} key={`top-${refreshKey}`} />
    </Box>
  );
};

export default SalesDashboard;
