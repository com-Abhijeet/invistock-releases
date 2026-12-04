// types/inventoryDashboardTypes.ts

export interface TopProduct {
  name: string;
  gross_qty?: number;
  return_qty?: number;
  qty: number;
  revenue: number;
}

export interface CategorySales {
  category: string;
  category_sales: number;
  subcategories: {
    subcategory: string;
    subcategory_sales: number;
  }[];
}

export interface MovingProduct {
  id?: number;
  name: string;
  current_stock?: number;
  qty_sold: number;
  return_qty?: number;
  revenue: number;
  stock_value_cost?: number;
  movement_type?: "fast" | "slow";
}

export interface InventoryDashboardResponse<T> {
  status: "success" | "error";
  message: string;
  data: T;
}

export type DashboardFilterType = "today" | "month" | "year" | "custom";

export interface DashboardFilter {
  from?: string;      // ISO date
  to?: string;        // ISO date
  limit?: number;     // Optional result limit
  query?: string;
  filter?: DashboardFilterType;
}

// The parameter object expected BY the API service functions.
export interface ApiFilterParams {
  filter: DashboardFilterType;
  from?: string;
  to?: string;
  startDate?: string;
  endDate?: string;
  query?: string;
  page?: number;
  limit?: number;
  all?: boolean;
}

// 🔹 Overall stock summary
export interface StockOverall {
  total_quantity: number;
  total_value: number;
  total_cost_value?: number;
  potential_profit?: number;
  total_skus?: number;
  active_batches?: number;
  active_variants?: number;
  out_of_stock?: number;
  low_stock?: number;
}

// 🔹 Inventory Health & Stock Movement Metrics
export interface InventoryHealthMetrics {
  expiredCount: number;
  expiredValue?: number;
  expiringSoonCount: number;
  expiringSoonValue?: number;
  monthlySalesVolume: number;

  // Period Stock Movements
  purchasedQty?: number;
  purchaseReturnQty?: number;
  netPurchasedQty?: number;
  netPurchaseValue?: number;
  purchaseBillsCount?: number;

  soldQty?: number;
  salesReturnQty?: number;
  netSoldQty?: number;
  netSalesValue?: number;
  salesBillsCount?: number;

  adjustmentGainQty?: number;
  adjustmentLossQty?: number;
  adjustmentGainValue?: number;
  adjustmentLossValue?: number;
}

// 🔹 Stock aggregated by category
export interface StockByCategory {
  category: string | null;
  sku_count?: number;
  total_quantity: number;
  total_value: number;
  total_cost_value?: number;
}

// 🔹 Stock aggregated by subcategory
export interface StockBySubcategory {
  subcategory: string | null;
  sku_count?: number;
  total_quantity: number;
  total_value: number;
  total_cost_value?: number;
}

// 🔹 Final API response structure
export interface TotalStockSummaryResponse {
  overall: StockOverall;
  byCategory: StockByCategory[];
  bySubcategory: StockBySubcategory[];
}

// 🔹 Size-wise Stock & Sales Breakdown
export interface SizeStockItem {
  size: string;
  category_name: string;
  in_stock_qty: number;
  initial_qty: number;
  sold_qty: number;
  return_qty: number;
  sold_revenue: number;
  stock_value_mrp: number;
  stock_value_cost: number;
  variant_count: number;
  product_count: number;
}

export interface StockBySizeResponse {
  sizes: SizeStockItem[];
  categories: string[];
  summary: {
    unique_sizes: number;
    total_in_stock_qty: number;
    total_sold_qty: number;
  };
}
