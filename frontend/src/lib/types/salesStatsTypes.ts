import type { DashboardFilterType as FilterType } from "./inventoryDashboardTypes";

export interface SalesFilter {
  filter: FilterType;
  from?: string;
  to?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
  limitTop?: number; // for top-customers/products
  is_quote?: boolean | number;
  query?: string;
}

// Responses
export interface TrendPoint {
  period: string; // e.g., "2025-07" or "2025-07-31"
  gross_total?: number;
  return_total?: number;
  total: number; // Net Sales
}

export interface TrendData {
  gross_amount?: number;
  return_amount?: number;
  total_amount: number;
  paid_amount: number;
  unpaid_amount: number;
  monthly: TrendPoint[];
}

export interface FinancialMetrics {
  grossSales?: number;
  totalReturns?: number;
  returnCount?: number;
  returnedUnits?: number;
  soldUnits?: number;
  netUnitsSold?: number;
  returnRate?: number;

  netSales?: number;
  totalSales: number; // Net Effective Sales

  grossTaxableSales?: number;
  netTaxableSales?: number;
  grossOutputGst?: number;
  returnGst?: number;
  netOutputGst?: number;

  totalCOGS?: number;
  grossCOGS?: number;
  grossProfit?: number;
  grossProfitMargin: number;

  totalPaid: number;
  moneyIn?: number;
  refundsOut?: number;
  outstanding: number;
  allTimeReceivables?: number;

  avgSale: number;
  grossAvgSale?: number;
  totalDiscount: number;
  saleCount?: number;
}

export interface OrderMetrics {
  salesCount: number;
  pendingCount: number;
  partialCount?: number;
  paidCount?: number;
  returnedInvoicesCount?: number;
  quotesCount?: number;
  quotesValue?: number;
  paidPercentage: number;
  repeatCustomers: number;
  uniqueCustomers: number;
}

export interface TopCustomer {
  name: string;
  invoice_count?: number;
  gross_sales?: number;
  returns?: number;
  sales: number;
  balance_due?: number;
}

export interface TopProduct {
  name: string;
  gross_qty?: number;
  return_qty?: number;
  qty: number;
  revenue: number;
}

export interface CategoryRevenue {
  category_name: string;
  total_revenue: number;
  net_qty?: number;
}

export interface PaymentModeBreakdown {
  mode: string;
  amount: number;
  count?: number;
  percentage: number;
}

export interface BestSalesDay {
  date: string;
  revenue: number;
}

export interface SalesTable {
  id: number;
  customer_id?: number;
  customer: string;
  customer_phone?: string;
  total: number;
  paid_amount: number;
  payment_mode: string;
  status: string;
  created_at: string;
}

export interface SalesTableResponse {
  records: SalesTable[];
  totalRecords: number;
}
