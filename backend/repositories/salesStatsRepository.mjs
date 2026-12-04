import db from "../db/db.mjs";
import { getDateFilter } from "../utils/dateFilter.mjs";
import { convertToStockQuantity } from "../services/unitService.mjs";

/**
 * Helper to resolve unit cost for an item using variant -> batch -> product average -> latest purchase rate.
 */
function resolveItemUnitCost(item) {
  if (item.variant_purchase_rate && Number(item.variant_purchase_rate) > 0) {
    return Number(item.variant_purchase_rate);
  }
  if (item.variant_cost_price && Number(item.variant_cost_price) > 0) {
    return Number(item.variant_cost_price);
  }
  if (item.batch_purchase_rate && Number(item.batch_purchase_rate) > 0) {
    return Number(item.batch_purchase_rate);
  }
  if (item.average_purchase_price && Number(item.average_purchase_price) > 0) {
    return Number(item.average_purchase_price);
  }
  if (item.latest_purchase_rate && Number(item.latest_purchase_rate) > 0) {
    return Number(item.latest_purchase_rate);
  }
  return 0;
}

// 🔹 Sales Trend (Gross vs Returns vs Net Sales)
export function getSalesTrend(filters = {}) {
  const { where: sWhere, params: sParams } = getDateFilter({
    ...filters,
    alias: "s",
    dateColumn: "created_at",
  });

  const { where: tWhere, params: tParams } = getDateFilter({
    ...filters,
    alias: "t",
    dateColumn: "transaction_date",
  });

  const isDaily = filters.filter === "month" || filters.filter === "today";
  const periodExprSales = isDaily
    ? "date(s.created_at)"
    : "strftime('%Y-%m', s.created_at)";
  const periodExprTrans = isDaily
    ? "date(t.transaction_date)"
    : "strftime('%Y-%m', t.transaction_date)";

  const totalStmt = db.prepare(`
    SELECT
      COALESCE(SUM(s.total_amount), 0) AS gross_amount,
      COALESCE(SUM(s.paid_amount), 0) AS paid_amount
    FROM sales s
    WHERE ${sWhere} AND s.is_quote = 0 AND s.status != 'cancelled'
  `);

  const returnStmt = db.prepare(`
    SELECT
      COALESCE(SUM(t.amount), 0) AS cn_amount
    FROM transactions t
    WHERE ${tWhere} AND t.type = 'credit_note' AND t.status != 'deleted'
  `);

  const itemReturnStmt = db.prepare(`
    SELECT
      COALESCE(SUM((si.price / NULLIF(si.quantity, 0)) * COALESCE(si.return_quantity, 0) * (1 - COALESCE(s.discount, 0) / 100.0)), 0) AS item_ret_amount
    FROM sales_items si
    JOIN sales s ON si.sale_id = s.id
    WHERE ${sWhere} AND s.is_quote = 0 AND s.status != 'cancelled' AND COALESCE(si.return_quantity, 0) > 0
  `);

  const salesByPeriod = db
    .prepare(
      `
    SELECT
      ${periodExprSales} AS period,
      COALESCE(SUM(s.total_amount), 0) AS gross_total,
      COALESCE(SUM(
        (SELECT COALESCE(SUM((si.price / NULLIF(si.quantity, 0)) * COALESCE(si.return_quantity, 0)), 0)
         FROM sales_items si WHERE si.sale_id = s.id) * (1 - COALESCE(s.discount, 0) / 100.0)
      ), 0) AS item_return_total
    FROM sales s
    WHERE ${sWhere} AND s.is_quote = 0 AND s.status != 'cancelled'
    GROUP BY period
    ORDER BY period
  `,
    )
    .all(...sParams);

  const cnByPeriod = db
    .prepare(
      `
    SELECT
      ${periodExprTrans} AS period,
      COALESCE(SUM(t.amount), 0) AS cn_total
    FROM transactions t
    WHERE ${tWhere} AND t.type = 'credit_note' AND t.status != 'deleted'
    GROUP BY period
    ORDER BY period
  `,
    )
    .all(...tParams);

  const periodMap = new Map();
  for (const row of salesByPeriod) {
    if (!row.period) continue;
    periodMap.set(row.period, {
      period: row.period,
      gross_total: Number(row.gross_total || 0),
      item_return_total: Number(row.item_return_total || 0),
      cn_total: 0,
    });
  }
  for (const row of cnByPeriod) {
    if (!row.period) continue;
    const existing = periodMap.get(row.period) || {
      period: row.period,
      gross_total: 0,
      item_return_total: 0,
      cn_total: 0,
    };
    existing.cn_total = Number(row.cn_total || 0);
    periodMap.set(row.period, existing);
  }

  const monthly = Array.from(periodMap.values())
    .sort((a, b) => a.period.localeCompare(b.period))
    .map((entry) => {
      const returnTotal = Math.max(entry.cn_total, entry.item_return_total);
      const netTotal = Math.max(0, entry.gross_total - returnTotal);
      return {
        period: entry.period,
        gross_total: parseFloat(entry.gross_total.toFixed(2)),
        return_total: parseFloat(returnTotal.toFixed(2)),
        total: parseFloat(netTotal.toFixed(2)),
      };
    });

  const totals = totalStmt.get(...sParams) || { gross_amount: 0, paid_amount: 0 };
  const cnTotals = returnStmt.get(...tParams) || { cn_amount: 0 };
  const itemRetTotals = itemReturnStmt.get(...sParams) || { item_ret_amount: 0 };

  const grossAmount = Number(totals.gross_amount || 0);
  const returnAmount = Math.max(
    Number(cnTotals.cn_amount || 0),
    Number(itemRetTotals.item_ret_amount || 0),
  );
  const netAmount = Math.max(0, grossAmount - returnAmount);
  const paidAmount = Number(totals.paid_amount || 0);

  return {
    gross_amount: parseFloat(grossAmount.toFixed(2)),
    return_amount: parseFloat(returnAmount.toFixed(2)),
    total_amount: parseFloat(netAmount.toFixed(2)),
    paid_amount: parseFloat(paidAmount.toFixed(2)),
    unpaid_amount: parseFloat(Math.max(0, netAmount - paidAmount).toFixed(2)),
    monthly,
  };
}

// 🔹 Financial Metrics (Comprehensive: Gross, Returns/CN, Net Sales, Output GST, Real COGS & Margin, Cash Flow, Receivables)
export function getFinancialMetrics(filters = {}) {
  const { where: sWhere, params: sParams } = getDateFilter({
    ...filters,
    alias: "s",
    dateColumn: "created_at",
  });
  const { where: tWhere, params: tParams } = getDateFilter({
    ...filters,
    alias: "t",
    dateColumn: "transaction_date",
  });

  const shopRow = db
    .prepare("SELECT inclusive_tax_pricing FROM shop WHERE id = 1")
    .get();
  const isInclusive = shopRow?.inclusive_tax_pricing !== 0;

  // 1. Bill-level aggregation (includes paid, pending, partial, partially_returned, returned)
  const billsSummary = db
    .prepare(
      `
    SELECT
      COUNT(s.id) AS saleCount,
      COALESCE(SUM(s.total_amount), 0) AS grossSales,
      COALESCE(SUM(s.paid_amount), 0) AS initialPaid,
      COALESCE(SUM(s.round_off), 0) AS totalRoundOff
    FROM sales s
    WHERE ${sWhere} AND s.is_quote = 0 AND s.status != 'cancelled'
  `,
    )
    .get(...sParams);

  // 2. Reconcile per-bill payments & credit notes for bills in the period
  const billReconciliation = db
    .prepare(
      `
    SELECT
      s.id,
      s.total_amount,
      s.paid_amount,
      s.discount AS bill_discount,
      COALESCE((
        SELECT SUM(CASE
          WHEN t.type IN ('payment_in', 'sale') THEN t.amount
          WHEN t.type = 'payment_out' THEN -t.amount
          ELSE 0 END)
        FROM transactions t
        WHERE t.bill_id = s.id AND t.bill_type = 'sale' AND t.status != 'deleted'
      ), s.paid_amount, 0) AS reconciled_paid,
      COALESCE((
        SELECT SUM(t.amount)
        FROM transactions t
        WHERE t.bill_id = s.id AND t.bill_type = 'sale' AND t.type = 'credit_note' AND t.status != 'deleted'
      ), 0) AS bill_cn_amount
    FROM sales s
    WHERE ${sWhere} AND s.is_quote = 0 AND s.status != 'cancelled'
  `,
    )
    .all(...sParams);

  let reconciledPaidOnPeriodBills = 0;
  let cnOnPeriodBills = 0;
  let periodOutstanding = 0;

  for (const b of billReconciliation) {
    const billTotal = Number(b.total_amount) || 0;
    const paid = Math.max(0, Number(b.reconciled_paid) || 0);
    const cn = Math.max(0, Number(b.bill_cn_amount) || 0);
    const netPayable = Math.max(0, billTotal - cn);
    const balance = Math.max(0, netPayable - paid);

    reconciledPaidOnPeriodBills += paid;
    cnOnPeriodBills += cn;
    periodOutstanding += balance;
  }

  // 3. Period Transactions (Actual Cash In, Refunds Out, Credit Notes Issued in Period)
  const transSummary = db
    .prepare(
      `
    SELECT
      COALESCE(SUM(CASE WHEN t.type = 'payment_in' THEN t.amount ELSE 0 END), 0) AS paymentIn,
      COALESCE(SUM(CASE WHEN t.type = 'payment_out' THEN t.amount ELSE 0 END), 0) AS paymentOut,
      COALESCE(SUM(CASE WHEN t.type = 'credit_note' THEN t.amount ELSE 0 END), 0) AS creditNoteAmount,
      SUM(CASE WHEN t.type = 'credit_note' THEN 1 ELSE 0 END) AS creditNoteCount
    FROM transactions t
    WHERE ${tWhere} AND t.entity_type = 'customer' AND t.status != 'deleted'
  `,
    )
    .get(...tParams);

  // 4. Item-level calculations for Taxable Value, Output GST, Discounts, Returns, and Real COGS
  const saleItems = db
    .prepare(
      `
    SELECT
      si.sale_id,
      si.rate,
      si.quantity,
      COALESCE(si.return_quantity, 0) AS return_quantity,
      COALESCE(si.discount, 0) AS item_discount,
      COALESCE(s.discount, 0) AS bill_discount,
      si.price,
      COALESCE(si.gst_rate, pr.gst_rate, 0) AS gst_rate,
      si.unit,
      pr.base_unit,
      pr.secondary_unit,
      pr.conversion_factor,
      pr.average_purchase_price,
      bv.purchase_rate AS variant_purchase_rate,
      bv.cost_price AS variant_cost_price,
      (SELECT pi.rate FROM purchase_items pi WHERE pi.purchase_id = pb.purchase_id AND pi.product_id = si.product_id LIMIT 1) AS batch_purchase_rate,
      (SELECT pi.rate FROM purchase_items pi WHERE pi.product_id = pr.id ORDER BY pi.created_at DESC LIMIT 1) AS latest_purchase_rate
    FROM sales_items si
    JOIN sales s ON si.sale_id = s.id
    JOIN products pr ON si.product_id = pr.id
    LEFT JOIN batch_variants bv ON si.variant_id = bv.id
    LEFT JOIN product_batches pb ON si.batch_id = pb.id
    WHERE ${sWhere} AND s.is_quote = 0 AND s.status != 'cancelled'
  `,
    )
    .all(...sParams);

  let grossTaxableSales = 0;
  let grossOutputGst = 0;
  let returnGst = 0;
  let netTaxableSales = 0;
  let netOutputGst = 0;
  let totalCOGS = 0;
  let grossCOGS = 0;
  let totalDiscount = 0;
  let itemReturnValue = 0;
  let totalSoldUnits = 0;
  let totalReturnedUnits = 0;
  const returnedSaleIds = new Set();

  for (const item of saleItems) {
    const grossQty = Number(item.quantity) || 0;
    const retQty = Math.min(grossQty, Math.max(0, Number(item.return_quantity) || 0));
    const netQty = Math.max(0, grossQty - retQty);

    totalSoldUnits += grossQty;
    if (retQty > 0) {
      totalReturnedUnits += retQty;
      returnedSaleIds.add(item.sale_id);
    }

    const rate = Number(item.rate) || 0;
    const itemDiscPct = Number(item.item_discount) || 0;
    const billDiscPct = Number(item.bill_discount) || 0;
    const gstPct = Number(item.gst_rate) || 0;

    // Discount per unit (item discount + bill discount on post-item-discount price)
    const afterItemDisc = rate * (1 - itemDiscPct / 100);
    const afterAllDisc = afterItemDisc * (1 - billDiscPct / 100);
    const unitDiscount = Math.max(0, rate - afterAllDisc);
    totalDiscount += unitDiscount * netQty;

    // Stored item price per unit (or computed fallback) for return value
    const storedUnitPrice =
      grossQty > 0 && item.price > 0
        ? (Number(item.price) / grossQty) * (1 - billDiscPct / 100)
        : isInclusive
        ? afterAllDisc
        : afterAllDisc * (1 + gstPct / 100);

    itemReturnValue += storedUnitPrice * retQty;

    // Tax & Taxable split per unit
    const unitTaxable = isInclusive
      ? afterAllDisc / (1 + gstPct / 100)
      : afterAllDisc;
    const unitGst = isInclusive
      ? afterAllDisc - unitTaxable
      : unitTaxable * (gstPct / 100);

    grossTaxableSales += unitTaxable * grossQty;
    grossOutputGst += unitGst * grossQty;
    returnGst += unitGst * retQty;
    netTaxableSales += unitTaxable * netQty;
    netOutputGst += unitGst * netQty;

    // COGS calculation (converted to stock base units)
    const unitCost = resolveItemUnitCost(item);
    if (unitCost > 0) {
      const grossStockQty = convertToStockQuantity(grossQty, item.unit, {
        base_unit: item.base_unit,
        secondary_unit: item.secondary_unit,
        conversion_factor: item.conversion_factor,
      });
      const netStockQty = convertToStockQuantity(netQty, item.unit, {
        base_unit: item.base_unit,
        secondary_unit: item.secondary_unit,
        conversion_factor: item.conversion_factor,
      });
      grossCOGS += grossStockQty * unitCost;
      totalCOGS += netStockQty * unitCost;
    }
  }

  // 5. All-time customer receivables across the business
  const allTimeReceivablesRow = db
    .prepare(
      `
    SELECT (
      (SELECT COALESCE(SUM(total_amount), 0) FROM sales WHERE status != 'cancelled' AND is_quote = 0)
      +
      (SELECT COALESCE(SUM(amount), 0) FROM transactions WHERE type = 'payment_out' AND status != 'deleted' AND entity_type = 'customer')
      -
      (SELECT COALESCE(SUM(amount), 0) FROM transactions WHERE type IN ('payment_in', 'credit_note') AND status != 'deleted' AND entity_type = 'customer')
    ) AS pending
  `,
    )
    .get();

  const grossSales = Number(billsSummary?.grossSales || 0);
  const totalReturns = Math.max(
    Number(transSummary?.creditNoteAmount || 0),
    cnOnPeriodBills,
    itemReturnValue,
  );
  const netSales = Math.max(0, grossSales - totalReturns);

  // If custom credit notes exceeded item-level returns, adjust netTaxableSales proportionally
  const customCnDiff = Math.max(0, totalReturns - itemReturnValue);
  const adjustedNetTaxableSales = Math.max(0, netTaxableSales - customCnDiff);

  const grossProfit = adjustedNetTaxableSales - totalCOGS;
  const grossProfitMargin =
    adjustedNetTaxableSales > 0
      ? parseFloat(((grossProfit / adjustedNetTaxableSales) * 100).toFixed(1))
      : 0;

  const saleCount = Number(billsSummary?.saleCount || 0);
  const returnCount = Math.max(
    Number(transSummary?.creditNoteCount || 0),
    returnedSaleIds.size,
  );
  const netMoneyIn = Math.max(
    0,
    Number(transSummary?.paymentIn || 0) - Number(transSummary?.paymentOut || 0),
  );
  const totalPaid = Math.max(reconciledPaidOnPeriodBills, netMoneyIn);

  return {
    grossSales: parseFloat(grossSales.toFixed(2)),
    totalReturns: parseFloat(totalReturns.toFixed(2)),
    returnCount,
    returnedUnits: parseFloat(totalReturnedUnits.toFixed(2)),
    soldUnits: parseFloat(totalSoldUnits.toFixed(2)),
    netUnitsSold: parseFloat(Math.max(0, totalSoldUnits - totalReturnedUnits).toFixed(2)),
    returnRate:
      grossSales > 0
        ? parseFloat(((totalReturns / grossSales) * 100).toFixed(1))
        : 0,

    netSales: parseFloat(netSales.toFixed(2)),
    totalSales: parseFloat(netSales.toFixed(2)), // Net Effective Sales

    grossTaxableSales: parseFloat(grossTaxableSales.toFixed(2)),
    netTaxableSales: parseFloat(adjustedNetTaxableSales.toFixed(2)),
    grossOutputGst: parseFloat(grossOutputGst.toFixed(2)),
    returnGst: parseFloat(returnGst.toFixed(2)),
    netOutputGst: parseFloat(netOutputGst.toFixed(2)),

    totalCOGS: parseFloat(totalCOGS.toFixed(2)),
    grossCOGS: parseFloat(grossCOGS.toFixed(2)),
    grossProfit: parseFloat(grossProfit.toFixed(2)),
    grossProfitMargin,

    totalPaid: parseFloat(totalPaid.toFixed(2)),
    moneyIn: parseFloat(Number(transSummary?.paymentIn || 0).toFixed(2)),
    refundsOut: parseFloat(Number(transSummary?.paymentOut || 0).toFixed(2)),
    outstanding: parseFloat(periodOutstanding.toFixed(2)),
    allTimeReceivables: parseFloat(
      Math.max(0, Number(allTimeReceivablesRow?.pending || 0)).toFixed(2),
    ),

    avgSale: saleCount > 0 ? parseFloat((netSales / saleCount).toFixed(2)) : 0,
    grossAvgSale:
      saleCount > 0 ? parseFloat((grossSales / saleCount).toFixed(2)) : 0,
    totalDiscount: parseFloat(totalDiscount.toFixed(2)),
    saleCount,
  };
}

// 🔹 Order Metrics (Includes Returns, Quotes, Partial & Reconciled Statuses)
export function getOrderMetrics(filters = {}) {
  const { where, params } = getDateFilter({
    ...filters,
    alias: "s",
    dateColumn: "created_at",
  });

  const bills = db
    .prepare(
      `
    SELECT
      s.id,
      s.customer_id,
      s.customer_phone,
      s.customer_name,
      s.total_amount,
      s.paid_amount,
      s.status,
      COALESCE((
        SELECT SUM(CASE
          WHEN t.type IN ('payment_in', 'sale') THEN t.amount
          WHEN t.type = 'payment_out' THEN -t.amount
          ELSE 0 END)
        FROM transactions t
        WHERE t.bill_id = s.id AND t.bill_type = 'sale' AND t.status != 'deleted'
      ), s.paid_amount, 0) AS reconciled_paid,
      COALESCE((
        SELECT SUM(t.amount)
        FROM transactions t
        WHERE t.bill_id = s.id AND t.bill_type = 'sale' AND t.type = 'credit_note' AND t.status != 'deleted'
      ), 0) AS cn_amount,
      COALESCE((
        SELECT SUM(COALESCE(si.return_quantity, 0))
        FROM sales_items si
        WHERE si.sale_id = s.id
      ), 0) AS returned_qty
    FROM sales s
    WHERE ${where} AND s.is_quote = 0 AND s.status != 'cancelled'
  `,
    )
    .all(...params);

  let salesCount = bills.length;
  let pendingCount = 0;
  let paidCount = 0;
  let partialCount = 0;
  let returnedInvoicesCount = 0;
  const customerCounts = new Map();

  for (const b of bills) {
    const netPayable = Math.max(0, (Number(b.total_amount) || 0) - (Number(b.cn_amount) || 0));
    const paid = Math.max(0, Number(b.reconciled_paid) || 0);
    const balance = netPayable - paid;

    if (
      b.returned_qty > 0 ||
      b.cn_amount > 0 ||
      b.status === "returned" ||
      b.status === "partially_returned"
    ) {
      returnedInvoicesCount++;
    }

    if (balance <= 0.9) {
      paidCount++;
    } else if (paid > 0) {
      partialCount++;
      pendingCount++;
    } else {
      pendingCount++;
    }

    const custKey = b.customer_id
      ? `id:${b.customer_id}`
      : b.customer_phone && b.customer_phone.trim()
      ? `ph:${b.customer_phone.trim()}`
      : b.customer_name && b.customer_name.trim()
      ? `nm:${b.customer_name.trim().toLowerCase()}`
      : null;

    if (custKey) {
      customerCounts.set(custKey, (customerCounts.get(custKey) || 0) + 1);
    }
  }

  const uniqueCustomers = customerCounts.size;
  let repeatCustomers = 0;
  customerCounts.forEach((cnt) => {
    if (cnt > 1) repeatCustomers++;
  });

  // Quotes in period
  const quotesRow = db
    .prepare(
      `
    SELECT COUNT(*) AS quotesCount, COALESCE(SUM(s.total_amount), 0) AS quotesValue
    FROM sales s
    WHERE ${where} AND s.is_quote = 1 AND s.status != 'cancelled'
  `,
    )
    .get(...params);

  return {
    salesCount,
    pendingCount,
    partialCount,
    paidCount,
    returnedInvoicesCount,
    quotesCount: Number(quotesRow?.quotesCount || 0),
    quotesValue: parseFloat(Number(quotesRow?.quotesValue || 0).toFixed(2)),
    paidPercentage: salesCount ? Math.round((paidCount / salesCount) * 100) : 0,
    repeatCustomers,
    uniqueCustomers,
  };
}

// 🔹 Top Customers (Net of Returns + Balance Due)
export function getTopCustomers({ limit = 5, ...filters } = {}) {
  const { where, params } = getDateFilter({
    ...filters,
    alias: "s",
    dateColumn: "created_at",
  });

  const stmt = db.prepare(`
    SELECT
      COALESCE(c.name, NULLIF(s.customer_name, ''), 'Walk-in Customer') AS name,
      COUNT(s.id) AS invoice_count,
      COALESCE(SUM(s.total_amount), 0) AS gross_sales,
      COALESCE(SUM(
        COALESCE((
          SELECT SUM(t.amount)
          FROM transactions t
          WHERE t.bill_id = s.id AND t.bill_type = 'sale' AND t.type = 'credit_note' AND t.status != 'deleted'
        ), 0)
      ), 0) AS returns,
      COALESCE(SUM(
        MAX(0, s.total_amount - COALESCE((
          SELECT SUM(t.amount)
          FROM transactions t
          WHERE t.bill_id = s.id AND t.bill_type = 'sale' AND t.type = 'credit_note' AND t.status != 'deleted'
        ), 0))
      ), 0) AS sales,
      COALESCE(SUM(
        MAX(0, s.total_amount
          - COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.bill_id = s.id AND t.bill_type = 'sale' AND t.type = 'credit_note' AND t.status != 'deleted'), 0)
          - COALESCE((SELECT SUM(CASE WHEN t.type IN ('payment_in', 'sale') THEN t.amount WHEN t.type = 'payment_out' THEN -t.amount ELSE 0 END) FROM transactions t WHERE t.bill_id = s.id AND t.bill_type = 'sale' AND t.status != 'deleted'), s.paid_amount, 0)
        )
      ), 0) AS balance_due
    FROM sales s
    LEFT JOIN customers c ON s.customer_id = c.id
    WHERE ${where} AND s.is_quote = 0 AND s.status != 'cancelled'
    GROUP BY COALESCE(CAST(c.id AS TEXT), NULLIF(s.customer_phone, ''), NULLIF(s.customer_name, ''), 'walkin')
    ORDER BY sales DESC
    LIMIT ?
  `);
  return stmt.all(...params, Number(limit) || 5);
}

// 🔹 Top Products (Net of Returns)
export function getTopProducts({ limit = 5, ...filters } = {}) {
  const { where, params } = getDateFilter({
    ...filters,
    alias: "s",
    dateColumn: "created_at",
  });
  const stmt = db.prepare(`
    SELECT
      p.name,
      SUM(si.quantity) AS gross_qty,
      SUM(COALESCE(si.return_quantity, 0)) AS return_qty,
      SUM(si.quantity - COALESCE(si.return_quantity, 0)) AS qty,
      SUM(
        (si.price / NULLIF(si.quantity, 0)) * (si.quantity - COALESCE(si.return_quantity, 0)) * (1 - COALESCE(s.discount, 0) / 100.0)
      ) AS revenue
    FROM sales_items si
    JOIN sales s ON si.sale_id = s.id
    JOIN products p ON si.product_id = p.id
    WHERE ${where} AND s.is_quote = 0 AND s.status != 'cancelled'
    GROUP BY p.id
    HAVING qty > 0
    ORDER BY revenue DESC
    LIMIT ?
  `);
  return stmt.all(...params, Number(limit) || 5).map((r) => ({
    ...r,
    qty: parseFloat(Number(r.qty || 0).toFixed(2)),
    return_qty: parseFloat(Number(r.return_qty || 0).toFixed(2)),
    revenue: parseFloat(Number(r.revenue || 0).toFixed(2)),
  }));
}

// 🔹 Category Revenue (Net of Returns)
export function getCategoryRevenue(filters = {}) {
  const { where, params } = getDateFilter({
    ...filters,
    alias: "s",
    dateColumn: "created_at",
  });

  const stmt = db.prepare(`
    SELECT
      COALESCE(cat.name, 'Uncategorized') AS category_name,
      SUM(
        (si.price / NULLIF(si.quantity, 0)) * (si.quantity - COALESCE(si.return_quantity, 0)) * (1 - COALESCE(s.discount, 0) / 100.0)
      ) AS total_revenue,
      SUM(si.quantity - COALESCE(si.return_quantity, 0)) AS net_qty
    FROM sales_items si
    JOIN sales s ON si.sale_id = s.id
    JOIN products p ON si.product_id = p.id
    LEFT JOIN categories cat ON p.category = cat.id
    WHERE ${where}
      AND s.is_quote = 0
      AND s.status != 'cancelled'
      AND (si.quantity - COALESCE(si.return_quantity, 0)) > 0
    GROUP BY cat.id
    HAVING total_revenue > 0
    ORDER BY total_revenue DESC
  `);

  return stmt.all(...params).map((r) => ({
    ...r,
    total_revenue: parseFloat(Number(r.total_revenue || 0).toFixed(2)),
    net_qty: parseFloat(Number(r.net_qty || 0).toFixed(2)),
  }));
}

// 🔹 Payment Mode Breakdown (Reconciled from customer payment_in transactions)
export function getPaymentModeBreakdown(filters = {}) {
  const { where: tWhere, params: tParams } = getDateFilter({
    ...filters,
    alias: "t",
    dateColumn: "transaction_date",
  });

  const rows = db
    .prepare(
      `
    SELECT
      COALESCE(NULLIF(TRIM(t.payment_mode), ''), 'Cash') AS mode,
      SUM(t.amount) AS amount,
      COUNT(t.id) AS count
    FROM transactions t
    WHERE ${tWhere}
      AND t.type = 'payment_in'
      AND t.entity_type = 'customer'
      AND t.status != 'deleted'
    GROUP BY LOWER(COALESCE(NULLIF(TRIM(t.payment_mode), ''), 'Cash'))
    ORDER BY amount DESC
  `,
    )
    .all(...tParams);

  if (rows.length > 0) {
    const total = rows.reduce((acc, r) => acc + Number(r.amount || 0), 0);
    return rows.map((row) => ({
      mode: row.mode,
      amount: parseFloat(Number(row.amount || 0).toFixed(2)),
      count: row.count,
      percentage: total ? Math.round((Number(row.amount || 0) / total) * 100) : 0,
    }));
  }

  // Fallback to sales table if no transactions found for period
  const { where: sWhere, params: sParams } = getDateFilter({
    ...filters,
    alias: "s",
    dateColumn: "created_at",
  });
  const fallbackRows = db
    .prepare(
      `
    SELECT
      COALESCE(NULLIF(TRIM(s.payment_mode), ''), 'Cash') AS mode,
      SUM(s.paid_amount) AS amount
    FROM sales s
    WHERE ${sWhere} AND s.is_quote = 0 AND s.status != 'cancelled' AND s.paid_amount > 0
    GROUP BY LOWER(COALESCE(NULLIF(TRIM(s.payment_mode), ''), 'Cash'))
    ORDER BY amount DESC
  `,
    )
    .all(...sParams);

  const total = fallbackRows.reduce((acc, r) => acc + Number(r.amount || 0), 0);
  return fallbackRows.map((row) => ({
    mode: row.mode,
    amount: parseFloat(Number(row.amount || 0).toFixed(2)),
    percentage: total ? Math.round((Number(row.amount || 0) / total) * 100) : 0,
  }));
}

// 🔹 Credit Sales (Reconciled Outstanding on Period Sales)
export function getCreditSales(filters = {}) {
  const { where, params } = getDateFilter({
    ...filters,
    alias: "s",
    dateColumn: "created_at",
  });
  const stmt = db.prepare(`
    SELECT COALESCE(SUM(
      MAX(0, s.total_amount
        - COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.bill_id = s.id AND t.bill_type = 'sale' AND t.type = 'credit_note' AND t.status != 'deleted'), 0)
        - COALESCE((SELECT SUM(CASE WHEN t.type IN ('payment_in', 'sale') THEN t.amount WHEN t.type = 'payment_out' THEN -t.amount ELSE 0 END) FROM transactions t WHERE t.bill_id = s.id AND t.bill_type = 'sale' AND t.status != 'deleted'), s.paid_amount, 0)
      )
    ), 0) AS creditOutstanding
    FROM sales s
    WHERE ${where} AND s.is_quote = 0 AND s.status != 'cancelled'
  `);
  return parseFloat(Number(stmt.get(...params)?.creditOutstanding || 0).toFixed(2));
}

// 🔹 Best Sales Day (Net of Returns)
export function getBestSalesDay(filters = {}) {
  const { where, params } = getDateFilter({
    ...filters,
    alias: "s",
    dateColumn: "created_at",
  });
  const stmt = db.prepare(`
    SELECT
      date(s.created_at) AS date,
      SUM(
        MAX(0, s.total_amount - COALESCE((
          SELECT SUM(t.amount) FROM transactions t WHERE t.bill_id = s.id AND t.bill_type = 'sale' AND t.type = 'credit_note' AND t.status != 'deleted'
        ), 0))
      ) AS revenue
    FROM sales s
    WHERE ${where} AND s.is_quote = 0 AND s.status != 'cancelled'
    GROUP BY date
    ORDER BY revenue DESC
    LIMIT 1
  `);
  return stmt.get(...params) || {};
}

// 🔹 Sales Table (Paginated with Search - Updated Payment Mode)
export function getSalesTable({ page = 1, limit = 20, ...filters }) {
  const { query, is_quote, ...dateFilters } = filters;

  const { where: dateWhere, params: dateParams } = getDateFilter({
    ...dateFilters,
    alias: "s",
    dateColumn: "created_at",
  });

  const whereClauses = [dateWhere];
  const params = [...dateParams];

  if (is_quote !== undefined && is_quote !== null && is_quote !== "") {
    const quoteVal =
      is_quote === true ||
      is_quote === 1 ||
      is_quote === "1" ||
      is_quote === "true"
        ? 1
        : 0;
    whereClauses.push(`s.is_quote = ?`);
    params.push(quoteVal);
  }

  if (query && query.trim() !== "") {
    whereClauses.push(
      `(s.reference_no LIKE ? OR c.name LIKE ? OR s.customer_name LIKE ? OR s.customer_phone LIKE ? OR c.phone LIKE ?)`,
    );
    const searchQuery = `%${query.trim()}%`;
    params.push(
      searchQuery,
      searchQuery,
      searchQuery,
      searchQuery,
      searchQuery,
    );
  }

  const finalWhere = whereClauses.join(" AND ");
  const offset = (page - 1) * limit;

  const records = db
    .prepare(
      `
    SELECT
      s.id AS id,
      s.reference_no as reference,
      c.id AS customer_id,
      COALESCE(s.customer_name, c.name, 'Walk-in Customer') AS customer,
      COALESCE(s.customer_phone, c.phone) AS customer_phone,
      s.total_amount AS total,
      s.paid_amount AS paid_amount,
      COALESCE(
        (
          SELECT group_concat(DISTINCT t.payment_mode)
          FROM transactions t
          WHERE t.bill_id = s.id 
            AND t.payment_mode IS NOT NULL 
            AND t.payment_mode != ''
        ),
        s.payment_mode
      ) AS payment_mode,
      s.is_quote AS is_quote,
      s.status AS status,
      s.created_at AS created_at
    FROM sales s
    LEFT JOIN customers c ON s.customer_id = c.id
    WHERE ${finalWhere}
    ORDER BY s.created_at DESC
    LIMIT ? OFFSET ?
  `,
    )
    .all(...params, limit, offset);

  const formattedRecords = records.map((record) => ({
    ...record,
    payment_mode: record.payment_mode
      ? record.payment_mode.replace(/,/g, " + ")
      : "Cash",
  }));

  const totalRecords = db
    .prepare(
      `
    SELECT COUNT(*) AS count
    FROM sales s
    LEFT JOIN customers c ON s.customer_id = c.id
    WHERE ${finalWhere}
  `,
    )
    .get(...params).count;

  return { records: formattedRecords, totalRecords };
}

/* --------------------------- INVENTORY DASHBOARD STATS --------------------------- */

/* ---------- CATEGORY AND SUB CATEGORY WISE PRODUCT STATS (Net of Returns) ---------- */
export function getSalesByCategoryAndSubcategory(filters = {}) {
  const { where, params } = getDateFilter({
    ...filters,
    alias: "s",
    dateColumn: "created_at",
  });

  const stmt = db.prepare(`
    SELECT
      COALESCE(cat.name, 'Uncategorized') AS category,
      COALESCE(subcat.name, 'General') AS subcategory,
      SUM(
        (si.price / NULLIF(si.quantity, 0)) * (si.quantity - COALESCE(si.return_quantity, 0)) * (1 - COALESCE(s.discount, 0) / 100.0)
      ) AS subcategory_sales,
      SUM(si.quantity - COALESCE(si.return_quantity, 0)) AS subcategory_qty
    FROM sales_items si
    JOIN sales s ON si.sale_id = s.id
    JOIN products p ON si.product_id = p.id
    LEFT JOIN categories AS cat ON p.category = cat.id
    LEFT JOIN subcategories AS subcat ON p.subcategory = subcat.id
    WHERE ${where}
      AND s.is_quote = 0
      AND s.status != 'cancelled'
      AND (si.quantity - COALESCE(si.return_quantity, 0)) > 0
    GROUP BY cat.id, subcat.id
    ORDER BY category ASC, subcategory_sales DESC
  `);

  const flatData = stmt.all(...params);
  const grouped = {};

  for (const item of flatData) {
    const category = item.category || "Uncategorized";
    const subcategory = item.subcategory || "General";
    const subcategory_sales = parseFloat(Number(item.subcategory_sales || 0).toFixed(2));
    if (subcategory_sales <= 0) continue;

    if (!grouped[category]) {
      grouped[category] = {
        category_sales: 0,
        subcategories: [],
      };
    }

    grouped[category].subcategories.push({
      subcategory,
      subcategory_sales,
    });
    grouped[category].category_sales = parseFloat(
      (grouped[category].category_sales + subcategory_sales).toFixed(2),
    );
  }

  return Object.entries(grouped)
    .map(([category, data]) => ({
      category,
      category_sales: data.category_sales,
      subcategories: data.subcategories,
    }))
    .sort((a, b) => b.category_sales - a.category_sales);
}

/* ---------- FAST MOVING PRODUCTS (Net of Returns) ---------- */
export function getFastMovingProducts({ limit = 10, ...filters } = {}) {
  const { where, params } = getDateFilter({
    ...filters,
    alias: "s",
    dateColumn: "created_at",
  });

  const stmt = db.prepare(`
    SELECT
      p.id,
      p.name,
      p.quantity AS current_stock,
      SUM(si.quantity - COALESCE(si.return_quantity, 0)) AS qty_sold,
      SUM(COALESCE(si.return_quantity, 0)) AS return_qty,
      SUM(
        (si.price / NULLIF(si.quantity, 0)) * (si.quantity - COALESCE(si.return_quantity, 0)) * (1 - COALESCE(s.discount, 0) / 100.0)
      ) AS revenue
    FROM sales_items si
    JOIN sales s ON si.sale_id = s.id
    JOIN products p ON si.product_id = p.id
    WHERE ${where} AND s.is_quote = 0 AND s.status != 'cancelled'
    GROUP BY p.id
    HAVING qty_sold > 0
    ORDER BY qty_sold DESC, revenue DESC
    LIMIT ?
  `);

  return stmt.all(...params, Number(limit) || 10).map((r) => ({
    ...r,
    qty_sold: parseFloat(Number(r.qty_sold || 0).toFixed(2)),
    revenue: parseFloat(Number(r.revenue || 0).toFixed(2)),
  }));
}

/* ---------------------- SLOW MOVING & DEAD STOCK PRODUCTS ---------------------- */
export function getSlowMovingProducts({ limit = 10, ...filters } = {}) {
  const { where, params } = getDateFilter({
    ...filters,
    alias: "s",
    dateColumn: "created_at",
  });

  // Uses LEFT JOIN from active in-stock products so 0-sale dead stock items are included first!
  const stmt = db.prepare(`
    SELECT
      p.id,
      p.name,
      p.quantity AS current_stock,
      COALESCE(sales_agg.qty_sold, 0) AS qty_sold,
      COALESCE(sales_agg.revenue, 0) AS revenue,
      p.quantity * COALESCE(
        NULLIF(p.average_purchase_price, 0),
        (SELECT pi.rate FROM purchase_items pi WHERE pi.product_id = p.id ORDER BY pi.created_at DESC LIMIT 1),
        0
      ) AS stock_value_cost
    FROM products p
    LEFT JOIN (
      SELECT
        si.product_id,
        SUM(si.quantity - COALESCE(si.return_quantity, 0)) AS qty_sold,
        SUM(
          (si.price / NULLIF(si.quantity, 0)) * (si.quantity - COALESCE(si.return_quantity, 0)) * (1 - COALESCE(s.discount, 0) / 100.0)
        ) AS revenue
      FROM sales_items si
      JOIN sales s ON si.sale_id = s.id
      WHERE ${where} AND s.is_quote = 0 AND s.status != 'cancelled'
      GROUP BY si.product_id
    ) sales_agg ON sales_agg.product_id = p.id
    WHERE p.is_active = 1
      AND p.quantity > 0
      AND COALESCE(sales_agg.qty_sold, 0) < 5
    ORDER BY qty_sold ASC, stock_value_cost DESC, current_stock DESC
    LIMIT ?
  `);

  return stmt.all(...params, Number(limit) || 10).map((r) => ({
    ...r,
    current_stock: parseFloat(Number(r.current_stock || 0).toFixed(2)),
    qty_sold: parseFloat(Number(r.qty_sold || 0).toFixed(2)),
    revenue: parseFloat(Number(r.revenue || 0).toFixed(2)),
    stock_value_cost: parseFloat(Number(r.stock_value_cost || 0).toFixed(2)),
  }));
}

/* ---------------------- TOTAL STOCK AGGREGATED BY CATEGORY AND SUBCATEGORY ---------------------- */
export function getTotalStockSummary() {
  // Reusable SQL expressions for effective MRP and Cost per product unit (with batch/variant fallback)
  const effectiveUnitMrpExpr = `
    COALESCE(
      NULLIF(p.mrp, 0),
      (SELECT AVG(NULLIF(bv.mrp, 0)) FROM batch_variants bv WHERE bv.product_id = p.id AND bv.quantity > 0),
      (SELECT AVG(NULLIF(pb.mrp, 0)) FROM product_batches pb WHERE pb.product_id = p.id AND pb.quantity > 0),
      (SELECT pi.mrp FROM purchase_items pi WHERE pi.product_id = p.id AND pi.mrp > 0 ORDER BY pi.created_at DESC LIMIT 1),
      0
    )
  `;

  const effectiveUnitCostExpr = `
    COALESCE(
      NULLIF(p.average_purchase_price, 0),
      (SELECT AVG(COALESCE(NULLIF(bv.purchase_rate, 0), NULLIF(bv.cost_price, 0))) FROM batch_variants bv WHERE bv.product_id = p.id AND bv.quantity > 0),
      (SELECT pi.rate FROM purchase_items pi WHERE pi.product_id = p.id AND pi.rate > 0 ORDER BY pi.created_at DESC LIMIT 1),
      0
    )
  `;

  const overall = db
    .prepare(
      `
    SELECT
      COUNT(p.id) AS total_skus,
      SUM(CASE WHEN p.quantity <= 0 THEN 1 ELSE 0 END) AS out_of_stock,
      SUM(CASE WHEN p.quantity > 0 AND p.quantity <= COALESCE(NULLIF(p.low_stock_threshold, 0), 5) THEN 1 ELSE 0 END) AS low_stock,
      COALESCE(SUM(MAX(0, p.quantity)), 0) AS total_quantity,
      COALESCE(SUM(MAX(0, p.quantity) * (${effectiveUnitMrpExpr})), 0) AS total_value,
      COALESCE(SUM(MAX(0, p.quantity) * (${effectiveUnitCostExpr})), 0) AS total_cost_value,
      (SELECT COUNT(*) FROM product_batches pb JOIN products pr ON pb.product_id = pr.id WHERE pr.is_active = 1 AND pb.is_active = 1 AND pb.quantity > 0) AS active_batches,
      (SELECT COUNT(*) FROM batch_variants bv JOIN products pr ON bv.product_id = pr.id WHERE pr.is_active = 1 AND bv.quantity > 0) AS active_variants
    FROM products p
    WHERE p.is_active = 1
  `,
    )
    .get();

  // By category
  const byCategory = db
    .prepare(
      `
    SELECT
      COALESCE(c.name, 'Uncategorized') AS category,
      COUNT(p.id) AS sku_count,
      COALESCE(SUM(MAX(0, p.quantity)), 0) AS total_quantity,
      COALESCE(SUM(MAX(0, p.quantity) * (${effectiveUnitMrpExpr})), 0) AS total_value,
      COALESCE(SUM(MAX(0, p.quantity) * (${effectiveUnitCostExpr})), 0) AS total_cost_value
    FROM products p
    LEFT JOIN categories c ON p.category = c.id
    WHERE p.is_active = 1
    GROUP BY c.id
    ORDER BY total_value DESC
  `,
    )
    .all();

  // By subcategory (FIXED: joins subcategories instead of categories)
  const bySubcategory = db
    .prepare(
      `
    SELECT
      COALESCE(sc.name, 'General') AS subcategory,
      COUNT(p.id) AS sku_count,
      COALESCE(SUM(MAX(0, p.quantity)), 0) AS total_quantity,
      COALESCE(SUM(MAX(0, p.quantity) * (${effectiveUnitMrpExpr})), 0) AS total_value,
      COALESCE(SUM(MAX(0, p.quantity) * (${effectiveUnitCostExpr})), 0) AS total_cost_value
    FROM products p
    LEFT JOIN subcategories sc ON p.subcategory = sc.id
    WHERE p.is_active = 1
    GROUP BY sc.id
    ORDER BY total_value DESC
  `,
    )
    .all();

  return {
    overall: {
      ...overall,
      total_quantity: parseFloat(Number(overall?.total_quantity || 0).toFixed(2)),
      total_value: parseFloat(Number(overall?.total_value || 0).toFixed(2)),
      total_cost_value: parseFloat(Number(overall?.total_cost_value || 0).toFixed(2)),
      potential_profit: parseFloat(
        Math.max(
          0,
          Number(overall?.total_value || 0) - Number(overall?.total_cost_value || 0),
        ).toFixed(2),
      ),
    },
    byCategory,
    bySubcategory,
  };
}

/* ---------------------- INVENTORY HEALTH & STOCK IN/OUT MOVEMENTS ---------------------- */
export function getInventoryHealthMetrics(filters = {}) {
  const { where: sWhere, params: sParams } = getDateFilter({
    ...filters,
    alias: "s",
    dateColumn: "created_at",
  });
  const { where: pWhere, params: pParams } = getDateFilter({
    ...filters,
    alias: "p",
    dateColumn: "date",
  });
  const { where: saWhere, params: saParams } = getDateFilter({
    ...filters,
    alias: "sa",
    dateColumn: "created_at",
  });

  // 1. Expired & Expiring Batches (Only active batches with remaining stock > 0)
  const expired = db
    .prepare(
      `
    SELECT
      COUNT(*) AS count,
      COALESCE(SUM(pb.quantity * COALESCE(NULLIF(pb.mrp, 0), pr.mrp, 0)), 0) AS value
    FROM product_batches pb
    JOIN products pr ON pb.product_id = pr.id
    WHERE pr.is_active = 1
      AND pb.is_active = 1
      AND pb.quantity > 0
      AND pb.expiry_date IS NOT NULL
      AND TRIM(pb.expiry_date) != ''
      AND date(pb.expiry_date) < date('now', 'localtime')
  `,
    )
    .get();

  const expiringSoon = db
    .prepare(
      `
    SELECT
      COUNT(*) AS count,
      COALESCE(SUM(pb.quantity * COALESCE(NULLIF(pb.mrp, 0), pr.mrp, 0)), 0) AS value
    FROM product_batches pb
    JOIN products pr ON pb.product_id = pr.id
    WHERE pr.is_active = 1
      AND pb.is_active = 1
      AND pb.quantity > 0
      AND pb.expiry_date IS NOT NULL
      AND TRIM(pb.expiry_date) != ''
      AND date(pb.expiry_date) >= date('now', 'localtime')
      AND date(pb.expiry_date) <= date('now', 'localtime', '+30 days')
  `,
    )
    .get();

  // 2. Period Stock IN (Purchases) & Purchase Returns (Out)
  const purchaseMovements = db
    .prepare(
      `
    SELECT
      COUNT(DISTINCT p.id) AS purchase_bills,
      COALESCE(SUM(pi.quantity), 0) AS purchased_qty,
      COALESCE(SUM(COALESCE(pi.return_quantity, 0)), 0) AS purchase_return_qty,
      COALESCE(SUM(pi.quantity - COALESCE(pi.return_quantity, 0)), 0) AS net_purchased_qty,
      COALESCE(SUM(
        (COALESCE(NULLIF(pi.price, 0), pi.rate * pi.quantity) / NULLIF(pi.quantity, 0)) * (pi.quantity - COALESCE(pi.return_quantity, 0))
      ), 0) AS net_purchase_value
    FROM purchase_items pi
    JOIN purchases p ON pi.purchase_id = p.id
    WHERE ${pWhere} AND p.status != 'cancelled'
  `,
    )
    .get(...pParams);

  // 3. Period Stock OUT (Sales) & Sales Returns (In)
  const salesMovements = db
    .prepare(
      `
    SELECT
      COUNT(DISTINCT s.id) AS sales_bills,
      COALESCE(SUM(si.quantity), 0) AS sold_qty,
      COALESCE(SUM(COALESCE(si.return_quantity, 0)), 0) AS sales_return_qty,
      COALESCE(SUM(si.quantity - COALESCE(si.return_quantity, 0)), 0) AS net_sold_qty,
      COALESCE(SUM(
        (si.price / NULLIF(si.quantity, 0)) * (si.quantity - COALESCE(si.return_quantity, 0)) * (1 - COALESCE(s.discount, 0) / 100.0)
      ), 0) AS net_sales_value
    FROM sales_items si
    JOIN sales s ON si.sale_id = s.id
    WHERE ${sWhere} AND s.is_quote = 0 AND s.status != 'cancelled'
  `,
    )
    .get(...sParams);

  // 4. Period Manual Stock Adjustments (Excluding automatic Sales/Purchase Return logs)
  const adjustments = db
    .prepare(
      `
    SELECT
      COALESCE(SUM(CASE WHEN (sa.new_quantity - sa.old_quantity) > 0 THEN (sa.new_quantity - sa.old_quantity) ELSE 0 END), 0) AS gain_qty,
      COALESCE(SUM(CASE WHEN (sa.new_quantity - sa.old_quantity) < 0 THEN ABS(sa.new_quantity - sa.old_quantity) ELSE 0 END), 0) AS loss_qty,
      COALESCE(SUM(CASE WHEN (sa.new_quantity - sa.old_quantity) > 0
        THEN (sa.new_quantity - sa.old_quantity) * COALESCE(NULLIF(p.average_purchase_price, 0), (SELECT pi.rate FROM purchase_items pi WHERE pi.product_id = p.id ORDER BY pi.created_at DESC LIMIT 1), 0)
        ELSE 0 END), 0) AS gain_value,
      COALESCE(SUM(CASE WHEN (sa.new_quantity - sa.old_quantity) < 0
        THEN ABS(sa.new_quantity - sa.old_quantity) * COALESCE(NULLIF(p.average_purchase_price, 0), (SELECT pi.rate FROM purchase_items pi WHERE pi.product_id = p.id ORDER BY pi.created_at DESC LIMIT 1), 0)
        ELSE 0 END), 0) AS loss_value
    FROM stock_adjustments sa
    JOIN products p ON sa.product_id = p.id
    WHERE ${saWhere} AND sa.category NOT IN ('Sales Return', 'Purchase Return')
  `,
    )
    .get(...saParams);

  // 5. 30-Day Net Sales Volume (for baseline turnover)
  const turnover = db
    .prepare(
      `
    SELECT COALESCE(SUM(
      MAX(0, s.total_amount - COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.bill_id = s.id AND t.bill_type = 'sale' AND t.type = 'credit_note' AND t.status != 'deleted'), 0))
    ), 0) AS total_sales
    FROM sales s
    WHERE date(s.created_at) >= date('now', 'localtime', '-30 days')
      AND s.is_quote = 0
      AND s.status != 'cancelled'
  `,
    )
    .get();

  return {
    expiredCount: expired?.count || 0,
    expiredValue: parseFloat(Number(expired?.value || 0).toFixed(2)),
    expiringSoonCount: expiringSoon?.count || 0,
    expiringSoonValue: parseFloat(Number(expiringSoon?.value || 0).toFixed(2)),
    monthlySalesVolume: parseFloat(Number(turnover?.total_sales || 0).toFixed(2)),

    // Period Stock Movements
    purchasedQty: parseFloat(Number(purchaseMovements?.purchased_qty || 0).toFixed(2)),
    purchaseReturnQty: parseFloat(Number(purchaseMovements?.purchase_return_qty || 0).toFixed(2)),
    netPurchasedQty: parseFloat(Number(purchaseMovements?.net_purchased_qty || 0).toFixed(2)),
    netPurchaseValue: parseFloat(Number(purchaseMovements?.net_purchase_value || 0).toFixed(2)),
    purchaseBillsCount: Number(purchaseMovements?.purchase_bills || 0),

    soldQty: parseFloat(Number(salesMovements?.sold_qty || 0).toFixed(2)),
    salesReturnQty: parseFloat(Number(salesMovements?.sales_return_qty || 0).toFixed(2)),
    netSoldQty: parseFloat(Number(salesMovements?.net_sold_qty || 0).toFixed(2)),
    netSalesValue: parseFloat(Number(salesMovements?.net_sales_value || 0).toFixed(2)),
    salesBillsCount: Number(salesMovements?.sales_bills || 0),

    adjustmentGainQty: parseFloat(Number(adjustments?.gain_qty || 0).toFixed(2)),
    adjustmentLossQty: parseFloat(Number(adjustments?.loss_qty || 0).toFixed(2)),
    adjustmentGainValue: parseFloat(Number(adjustments?.gain_value || 0).toFixed(2)),
    adjustmentLossValue: parseFloat(Number(adjustments?.loss_value || 0).toFixed(2)),
  };
}

/* ---------------------- SIZE-WISE QUANTITY & SALES BREAKDOWN ---------------------- */
const GARMENT_SIZE_ORDER = [
  "XXS",
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "2XL",
  "3XL",
  "4XL",
  "5XL",
  "FREE",
  "FREE SIZE",
  "STANDARD",
];

function compareSizes(a, b) {
  const sa = String(a || "").trim().toUpperCase();
  const sb = String(b || "").trim().toUpperCase();

  // 1. Pure numbers or UK/EU/US numeric sizes (e.g., "1", "2", "28", "UK 6", "UK 10")
  const numMatchA = sa.match(/^(?:UK|US|EU|IND)?\s*(\d+(?:\.\d+)?)$/);
  const numMatchB = sb.match(/^(?:UK|US|EU|IND)?\s*(\d+(?:\.\d+)?)$/);
  if (numMatchA && numMatchB) {
    return parseFloat(numMatchA[1]) - parseFloat(numMatchB[1]);
  }
  if (numMatchA && !numMatchB) return -1;
  if (!numMatchA && numMatchB) return 1;

  // 2. Standard Garment Sizes (XS, S, M, L, XL, 2XL...)
  const idxA = GARMENT_SIZE_ORDER.indexOf(sa);
  const idxB = GARMENT_SIZE_ORDER.indexOf(sb);
  if (idxA !== -1 && idxB !== -1) return idxA - idxB;
  if (idxA !== -1) return -1;
  if (idxB !== -1) return 1;

  return sa.localeCompare(sb, undefined, { numeric: true });
}

export function getStockBySize(filters = {}) {
  const { category } = filters;
  const { where: sWhere, params: sParams } = getDateFilter({
    ...filters,
    alias: "s",
    dateColumn: "created_at",
  });

  // 1. Variant sizes from batch_variants
  let variantWhere = `p.is_active = 1 AND bv.dim1_value IS NOT NULL AND TRIM(bv.dim1_value) != ''`;
  const variantParams = [];
  if (category && category !== "all") {
    variantWhere += ` AND COALESCE(c.name, 'Uncategorized') = ?`;
    variantParams.push(category);
  }

  const variantRows = db
    .prepare(
      `
    SELECT
      TRIM(bv.dim1_value) AS size,
      COALESCE(c.name, 'Uncategorized') AS category_name,
      COUNT(DISTINCT bv.id) AS variant_count,
      COUNT(DISTINCT p.id) AS product_count,
      COALESCE(SUM(MAX(0, bv.quantity)), 0) AS in_stock_qty,
      COALESCE(SUM(MAX(0, COALESCE(bv.initial_quantity, bv.quantity))), 0) AS initial_qty,
      COALESCE(SUM(MAX(0, bv.quantity) * COALESCE(NULLIF(bv.mrp, 0), NULLIF(pb.mrp, 0), NULLIF(p.mrp, 0), 0)), 0) AS stock_value_mrp,
      COALESCE(SUM(MAX(0, bv.quantity) * COALESCE(NULLIF(bv.purchase_rate, 0), NULLIF(bv.cost_price, 0), NULLIF(p.average_purchase_price, 0), 0)), 0) AS stock_value_cost
    FROM batch_variants bv
    JOIN products p ON bv.product_id = p.id
    LEFT JOIN product_batches pb ON bv.batch_id = pb.id
    LEFT JOIN categories c ON p.category = c.id
    WHERE ${variantWhere}
    GROUP BY UPPER(TRIM(bv.dim1_value)), c.id
  `,
    )
    .all(...variantParams);

  // 2. Non-variant product sizes (from products.size where product has no batch_variants)
  let prodWhere = `
    p.is_active = 1
    AND p.size IS NOT NULL
    AND TRIM(p.size) != ''
    AND NOT EXISTS (SELECT 1 FROM batch_variants bv WHERE bv.product_id = p.id)
  `;
  const prodParams = [];
  if (category && category !== "all") {
    prodWhere += ` AND COALESCE(c.name, 'Uncategorized') = ?`;
    prodParams.push(category);
  }

  const productSizeRows = db
    .prepare(
      `
    SELECT
      TRIM(p.size) AS size,
      COALESCE(c.name, 'Uncategorized') AS category_name,
      COUNT(p.id) AS variant_count,
      COUNT(p.id) AS product_count,
      COALESCE(SUM(MAX(0, p.quantity)), 0) AS in_stock_qty,
      COALESCE(SUM(MAX(0, p.quantity)), 0) AS initial_qty,
      COALESCE(SUM(MAX(0, p.quantity) * COALESCE(NULLIF(p.mrp, 0), 0)), 0) AS stock_value_mrp,
      COALESCE(SUM(MAX(0, p.quantity) * COALESCE(NULLIF(p.average_purchase_price, 0), 0)), 0) AS stock_value_cost
    FROM products p
    LEFT JOIN categories c ON p.category = c.id
    WHERE ${prodWhere}
    GROUP BY UPPER(TRIM(p.size)), c.id
  `,
    )
    .all(...prodParams);

  // 3. Sold quantities by size in the selected period
  let soldWhere = `${sWhere} AND s.is_quote = 0 AND s.status != 'cancelled'`;
  const soldParams = [...sParams];
  if (category && category !== "all") {
    soldWhere += ` AND COALESCE(c.name, 'Uncategorized') = ?`;
    soldParams.push(category);
  }

  const soldBySizeRows = db
    .prepare(
      `
    SELECT
      TRIM(COALESCE(NULLIF(bv.dim1_value, ''), NULLIF(p.size, ''))) AS size,
      COALESCE(SUM(si.quantity - COALESCE(si.return_quantity, 0)), 0) AS sold_qty,
      COALESCE(SUM(COALESCE(si.return_quantity, 0)), 0) AS return_qty,
      COALESCE(SUM(
        (si.price / NULLIF(si.quantity, 0)) * (si.quantity - COALESCE(si.return_quantity, 0)) * (1 - COALESCE(s.discount, 0) / 100.0)
      ), 0) AS sold_revenue
    FROM sales_items si
    JOIN sales s ON si.sale_id = s.id
    JOIN products p ON si.product_id = p.id
    LEFT JOIN batch_variants bv ON si.variant_id = bv.id
    LEFT JOIN categories c ON p.category = c.id
    WHERE ${soldWhere}
      AND COALESCE(NULLIF(TRIM(bv.dim1_value), ''), NULLIF(TRIM(p.size), '')) IS NOT NULL
    GROUP BY UPPER(TRIM(COALESCE(NULLIF(bv.dim1_value, ''), NULLIF(p.size, ''))))
  `,
    )
    .all(...soldParams);

  const sizeMap = new Map();
  const categoriesSet = new Set();

  const mergeRow = (row) => {
    const key = String(row.size || "").trim().toUpperCase();
    if (!key) return;
    if (row.category_name) categoriesSet.add(row.category_name);

    const existing = sizeMap.get(key) || {
      size: String(row.size).trim(),
      categories: new Set(),
      in_stock_qty: 0,
      initial_qty: 0,
      sold_qty: 0,
      return_qty: 0,
      sold_revenue: 0,
      stock_value_mrp: 0,
      stock_value_cost: 0,
      variant_count: 0,
      product_count: 0,
    };

    if (row.category_name) existing.categories.add(row.category_name);
    existing.in_stock_qty += Number(row.in_stock_qty || 0);
    existing.initial_qty += Number(row.initial_qty || 0);
    existing.stock_value_mrp += Number(row.stock_value_mrp || 0);
    existing.stock_value_cost += Number(row.stock_value_cost || 0);
    existing.variant_count += Number(row.variant_count || 0);
    existing.product_count += Number(row.product_count || 0);

    sizeMap.set(key, existing);
  };

  variantRows.forEach(mergeRow);
  productSizeRows.forEach(mergeRow);

  for (const sRow of soldBySizeRows) {
    const key = String(sRow.size || "").trim().toUpperCase();
    if (!key) continue;
    const existing = sizeMap.get(key) || {
      size: String(sRow.size).trim(),
      categories: new Set(),
      in_stock_qty: 0,
      initial_qty: 0,
      sold_qty: 0,
      return_qty: 0,
      sold_revenue: 0,
      stock_value_mrp: 0,
      stock_value_cost: 0,
      variant_count: 0,
      product_count: 0,
    };
    existing.sold_qty += Math.max(0, Number(sRow.sold_qty || 0));
    existing.return_qty += Math.max(0, Number(sRow.return_qty || 0));
    existing.sold_revenue += Math.max(0, Number(sRow.sold_revenue || 0));
    sizeMap.set(key, existing);
  }

  // Also fetch all distinct categories that have sized items (regardless of current category filter)
  const allSizeCategories = db
    .prepare(
      `
    SELECT DISTINCT COALESCE(c.name, 'Uncategorized') AS category_name
    FROM products p
    LEFT JOIN categories c ON p.category = c.id
    WHERE p.is_active = 1
      AND (
        EXISTS (SELECT 1 FROM batch_variants bv WHERE bv.product_id = p.id AND bv.dim1_value IS NOT NULL AND TRIM(bv.dim1_value) != '')
        OR (p.size IS NOT NULL AND TRIM(p.size) != '')
      )
    ORDER BY category_name ASC
  `,
    )
    .all()
    .map((r) => r.category_name);

  const sizes = Array.from(sizeMap.values())
    .sort((a, b) => compareSizes(a.size, b.size))
    .map((item) => ({
      size: item.size,
      category_name: Array.from(item.categories).join(", ") || "General",
      in_stock_qty: parseFloat(item.in_stock_qty.toFixed(2)),
      initial_qty: parseFloat(item.initial_qty.toFixed(2)),
      sold_qty: parseFloat(item.sold_qty.toFixed(2)),
      return_qty: parseFloat(item.return_qty.toFixed(2)),
      sold_revenue: parseFloat(item.sold_revenue.toFixed(2)),
      stock_value_mrp: parseFloat(item.stock_value_mrp.toFixed(2)),
      stock_value_cost: parseFloat(item.stock_value_cost.toFixed(2)),
      variant_count: item.variant_count,
      product_count: item.product_count,
    }));

  const totalSizedStockQty = sizes.reduce((sum, s) => sum + s.in_stock_qty, 0);
  const totalSizedSoldQty = sizes.reduce((sum, s) => sum + s.sold_qty, 0);

  return {
    sizes,
    categories: allSizeCategories,
    summary: {
      unique_sizes: sizes.length,
      total_in_stock_qty: parseFloat(totalSizedStockQty.toFixed(2)),
      total_sold_qty: parseFloat(totalSizedSoldQty.toFixed(2)),
    },
  };
}

/**
 * @description Retrieves key performance indicators (KPIs) for a specific customer's sales.
 */
export function getCustomerSalesKpi(customerId) {
  try {
    const stmt = db.prepare(`
      SELECT
        SUM(
          MAX(0, s.total_amount - COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.bill_id = s.id AND t.bill_type = 'sale' AND t.type = 'credit_note' AND t.status != 'deleted'), 0))
        ) AS total_purchase,
        AVG(
          MAX(0, s.total_amount - COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.bill_id = s.id AND t.bill_type = 'sale' AND t.type = 'credit_note' AND t.status != 'deleted'), 0))
        ) AS avg_purchase_price,
        COUNT(s.id) AS total_times_purchased,
        (
          SELECT p.name
          FROM sales_items si
          JOIN products p ON si.product_id = p.id
          JOIN sales s_inner ON si.sale_id = s_inner.id
          WHERE s_inner.customer_id = ? AND s_inner.is_quote = 0 AND s_inner.status != 'cancelled'
          GROUP BY p.id
          ORDER BY SUM(si.quantity - COALESCE(si.return_quantity, 0)) DESC
          LIMIT 1
        ) AS frequently_purchased_item
      FROM sales s
      WHERE s.customer_id = ? AND s.is_quote = 0 AND s.status != 'cancelled'
    `);

    const result = stmt.get(customerId, customerId);

    if (!result || !result.total_purchase) {
      return {
        total_purchase: 0,
        avg_purchase_price: 0,
        total_times_purchased: 0,
        frequently_purchased_item: "N/A",
      };
    }

    return {
      total_purchase: result.total_purchase,
      avg_purchase_price: result.avg_purchase_price,
      total_times_purchased: result.total_times_purchased,
      frequently_purchased_item: result.frequently_purchased_item || "N/A",
    };
  } catch (error) {
    console.error("Error in getCustomerSalesKpi:", error.message);
    throw new Error("Failed to fetch customer sales KPIs: " + error.message);
  }
}
