export type MonthlyStat = {
  period: string; // e.g. "2025-07" or "2025-07-21"
  gross_total?: number;
  return_total?: number;
  total: number; // Net Purchase
};

export type PurchaseSummary = {
  gross_amount?: number;
  return_amount?: number;
  debit_note_count?: number;
  purchased_units?: number;
  returned_units?: number;
  net_units?: number;

  net_amount?: number;
  total_amount: number; // Net Purchase

  gross_taxable?: number;
  net_taxable?: number;
  gross_input_gst?: number;
  return_gst?: number;
  net_input_gst?: number;
  total_discount?: number;

  paid_amount: number;
  money_out?: number;
  unpaid_amount: number;
  all_time_payables?: number;
  monthly: MonthlyStat[];
};

export type TopSupplierStat = {
  supplier_name: string;
  bill_count?: number;
  gross_total?: number;
  returns?: number;
  total: number;
  balance_payable?: number;
  total_qty?: number;
};

export type CategorySpend = {
  category_name: string;
  total_spend: number;
  net_qty?: number;
};

export type PurchaseKPI = {
  total_purchases: number;
  pending_purchases?: number;
  returned_purchases?: number;
  unique_suppliers?: number;
  avg_purchase_value: number;
  max_purchase: number;
  top_supplier: {
    id: number;
    supplier_name: string;
    count: number;
    net_spend?: number;
  } | null;
  recent: {
    id: number;
    reference_no: string;
    date: string;
    total_amount: number;
  }[];
};

export type PurchaseOrderMetrics = {
  purchaseCount: number;
  pendingCount: number;
  paidPercentage: number;
  uniqueSuppliers: number;
};

export type TopPurchasedProduct = {
  name: string;
  gross_qty?: number;
  return_qty?: number;
  qty: number;
  revenue: number;
};

export type PurchasePaymentModeBreakdown = {
  mode: string;
  amount: number;
  count?: number;
  percentage: number;
};
