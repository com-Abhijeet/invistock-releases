"use client";

import { useState, useCallback } from "react";
import { Box } from "@mui/material";
import Grid from "@mui/material/GridLegacy";
import TopSellingProducts from "../components/inventory/TopSellingProducts";
import CategoryWiseSales from "../components/inventory/CategoryWiseSales";
import FastMovingProducts from "../components/inventory/FastMovingProducts";
import SlowMovingProducts from "../components/inventory/SlowMovingProducts";
import StockSummaryRow from "../components/inventory/StockSummaryRow";
import InventoryHealthSection from "../components/inventory/InventoryHealthSection";
import SizeWiseStockSection from "../components/inventory/SizeWiseStockSection";
import DashboardHeader from "../components/DashboardHeader";
import type {
  DashboardFilter,
  DashboardFilterType,
} from "../lib/types/inventoryDashboardTypes";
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
    filter: "month" as DashboardFilterType,
  };
};

export default function InventoryDashboardPage() {
  const [activeFilters, setActiveFilters] =
    useState<DashboardFilter>(getInitialFilters);
  const [searchQuery, setSearchQuery] = useState("");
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

  const finalFilters: DashboardFilter = {
    ...activeFilters,
    query: searchQuery,
    limit: 30,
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
        title="Inventory Dashboard"
        showSearch={false}
        onSearch={setSearchQuery}
        onRefresh={handleRefresh}
        onFilterChange={handleFilterChange}
        showDateFilters={true}
      />

      <Grid container spacing={2} mb={1} key={`stock-row-${refreshKey}`}>
        <Grid item xs={12}>
          <StockSummaryRow />
        </Grid>
      </Grid>

      <InventoryHealthSection
        filters={finalFilters}
        key={`health-${refreshKey}`}
      />

      {/* Expandable Size-wise Quantity & Sales Chart + Table */}
      <SizeWiseStockSection
        filters={finalFilters}
        key={`size-wise-${refreshKey}`}
      />

      <Grid container spacing={2.5} mt={0.5} key={`charts-${refreshKey}`}>
        <Grid item xs={12} md={6}>
          <TopSellingProducts filters={finalFilters} />
        </Grid>
        <Grid item xs={12} md={6}>
          <CategoryWiseSales filters={finalFilters} />
        </Grid>
        <Grid item xs={12} md={6}>
          <FastMovingProducts filters={finalFilters} />
        </Grid>
        <Grid item xs={12} md={6}>
          <SlowMovingProducts filters={finalFilters} />
        </Grid>
      </Grid>
    </Box>
  );
}
