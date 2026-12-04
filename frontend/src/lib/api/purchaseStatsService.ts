import { api } from "./api";
import type {
  PurchaseSummary,
  TopSupplierStat,
  CategorySpend,
  PurchaseKPI,
  MonthlyStat,
  PurchaseOrderMetrics,
  TopPurchasedProduct,
  PurchasePaymentModeBreakdown,
} from "../types/purchaseStatsTypes";
import toast from "react-hot-toast";

const BASE_URL = "/api/purchases/stats";

export async function fetchPurchaseSummary(params?: {
  filter?: string;
  year?: string;
  start_date?: string;
  end_date?: string;
}): Promise<PurchaseSummary | null> {
  try {
    const res = await api.get(`${BASE_URL}/summary`, { params });
    return res.data.data;
  } catch (err: any) {
    console.error("Error fetching summary:", err);
    toast.error("Failed to load purchase summary");
    return null;
  }
}

export async function fetchTopSuppliers(params?: {
  filter?: string;
  year?: string;
  start_date?: string;
  end_date?: string;
}): Promise<{
  topByAmount: TopSupplierStat[];
  topByQuantity: TopSupplierStat[];
} | null> {
  try {
    const res = await api.get(`${BASE_URL}/top-suppliers`, { params });
    return res.data.data;
  } catch (err) {
    console.error("Error fetching top suppliers:", err);
    toast.error("Failed to load top supplier data");
    return null;
  }
}

export async function fetchCategorySpend(params?: {
  filter?: string;
  year?: string;
  start_date?: string;
  end_date?: string;
}): Promise<CategorySpend[] | null> {
  try {
    const res = await api.get(`${BASE_URL}/category-spend`, { params });
    return res.data.data;
  } catch (err) {
    console.error("Error fetching category spend:", err);
    toast.error("Failed to load category-wise spend");
    return null;
  }
}

export async function fetchPurchaseTrend(params?: {
  filter?: string;
  year?: string;
  start_date?: string;
  end_date?: string;
}): Promise<MonthlyStat[] | null> {
  try {
    const res = await api.get(`${BASE_URL}/daily-vs-monthly`, { params });
    return res.data.data.monthly;
  } catch (err) {
    console.error("Error fetching purchase trend:", err);
    toast.error("Failed to load trend data");
    return null;
  }
}

export async function fetchPurchaseStats(params?: {
  filter?: string;
  year?: string;
  from?: string;
  to?: string;
  start_date?: string;
  end_date?: string;
}): Promise<PurchaseKPI | null> {
  try {
    const res = await api.get(`${BASE_URL}/stats`, { params });
    return res.data.data;
  } catch (err) {
    console.error("Error fetching KPI stats:", err);
    toast.error("Failed to load purchase KPIs");
    return null;
  }
}

export async function fetchPurchaseOrderMetrics(params?: any): Promise<PurchaseOrderMetrics | null> {
  try {
    const res = await api.get(`${BASE_URL}/order-metrics`, { params });
    return res.data.data;
  } catch (err) {
    console.error("Error fetching order metrics:", err);
    toast.error("Failed to load purchase order metrics");
    return null;
  }
}

export async function fetchTopPurchasedProducts(params?: any): Promise<TopPurchasedProduct[]> {
  try {
    const res = await api.get(`${BASE_URL}/top-products`, { params });
    return res.data.data ?? [];
  } catch (err) {
    console.error("Error fetching top products:", err);
    return [];
  }
}

export async function fetchPurchasePaymentModeBreakdown(params?: any): Promise<PurchasePaymentModeBreakdown[]> {
  try {
    const res = await api.get(`${BASE_URL}/payment-mode-breakdown`, { params });
    return res.data.data ?? [];
  } catch (err) {
    console.error("Error fetching payment mode breakdown:", err);
    return [];
  }
}
