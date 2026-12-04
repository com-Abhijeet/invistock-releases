import db from "../db/db.mjs";
import { getDateFilter } from "../utils/dateFilter.mjs";
import { convertToStockQuantity } from "../services/unitService.mjs";

/**
 * The Mega-Query function for the Executive Dashboard.
 * Uses (quantity - return_quantity), accounts for both item & bill-level discounts,
 * reconciles Credit Notes & Debit Notes, calculates Output GST vs Input ITC,
 * and uses unit conversion & variant/batch cost hierarchy for COGS and stock valuation.
 */
export function getDashboardStats(filters = {}) {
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
  const { where: tWhere, params: tParams } = getDateFilter({
    ...filters,
    alias: "t",
    dateColumn: "transaction_date",
  });
  const { where: eWhere, params: eParams } = getDateFilter({
    ...filters,
    alias: "e",
    dateColumn: "date",
  });
  const { where: saWhere, params: saParams } = getDateFilter({
    ...filters,
    alias: "sa",
    dateColumn: "created_at",
  });

  // --------------------------------------------------------------------------
  // 1. SALES FINANCIALS: Gross Sales, Returns (CN), Net Revenue (Excl. Tax), Output GST, COGS, Gross Profit
  // --------------------------------------------------------------------------
  const shopRow = db
    .prepare("SELECT inclusive_tax_pricing FROM shop WHERE id = 1")
    .get();
  const isInclusive = shopRow?.inclusive_tax_pricing !== 0;

  const grossSalesRow = db
    .prepare(
      `
    SELECT
      COUNT(s.id) AS invoiceCount,
      COALESCE(SUM(s.total_amount), 0) AS grossSales
    FROM sales s
    WHERE s.is_quote = 0 AND s.status != 'cancelled' AND ${sWhere}
  `,
    )
    .get(...sParams);

  const salesItemsForProfit = db
    .prepare(
      `
    SELECT 
      si.rate,
      si.quantity,
      COALESCE(si.return_quantity, 0) as return_quantity,
      COALESCE(si.discount, 0) as discount,
      COALESCE(s.discount, 0) as bill_discount,
      si.price,
      COALESCE(si.gst_rate, pr.gst_rate, 0) as gst_rate,
      si.unit,
      pr.base_unit,
      pr.secondary_unit,
      pr.conversion_factor,
      pr.average_purchase_price,
      bv.purchase_rate as variant_purchase_rate,
      bv.cost_price as variant_cost_price,
      (SELECT pi.rate FROM purchase_items pi WHERE pi.purchase_id = pb.purchase_id AND pi.product_id = si.product_id LIMIT 1) as batch_purchase_rate,
      (SELECT pi.rate FROM purchase_items pi WHERE pi.product_id = pr.id ORDER BY pi.created_at DESC LIMIT 1) as latest_purchase_rate
    FROM sales_items si
    JOIN sales s ON si.sale_id = s.id
    JOIN products pr ON si.product_id = pr.id
    LEFT JOIN batch_variants bv ON si.variant_id = bv.id
    LEFT JOIN product_batches pb ON si.batch_id = pb.id
    WHERE s.is_quote = 0 AND s.status != 'cancelled' AND ${sWhere}
  `,
    )
    .all(...sParams);

  let totalRevenue = 0;
  let totalCOGS = 0;
  let netOutputGst = 0;
  let itemReturnValue = 0;

  for (const item of salesItemsForProfit) {
    const grossQty = Number(item.quantity) || 0;
    const retQty = Math.min(grossQty, Math.max(0, Number(item.return_quantity) || 0));
    const netQty = Math.max(0, grossQty - retQty);

    const rate = Number(item.rate) || 0;
    const itemDiscPct = Number(item.discount) || 0;
    const billDiscPct = Number(item.bill_discount) || 0;
    const gstPct = Number(item.gst_rate) || 0;

    const afterAllDisc = rate * (1 - itemDiscPct / 100) * (1 - billDiscPct / 100);
    const unitTaxable = isInclusive
      ? afterAllDisc / (1 + gstPct / 100)
      : afterAllDisc;
    const unitGst = isInclusive
      ? afterAllDisc - unitTaxable
      : unitTaxable * (gstPct / 100);

    const storedUnitPrice =
      grossQty > 0 && item.price > 0
        ? (Number(item.price) / grossQty) * (1 - billDiscPct / 100)
        : unitTaxable + unitGst;

    itemReturnValue += storedUnitPrice * retQty;

    if (netQty <= 0) continue;

    totalRevenue += unitTaxable * netQty;
    netOutputGst += unitGst * netQty;

    const stockQty = convertToStockQuantity(netQty, item.unit, {
      base_unit: item.base_unit,
      secondary_unit: item.secondary_unit,
      conversion_factor: item.conversion_factor,
    });

    const unitCost =
      item.variant_purchase_rate && item.variant_purchase_rate > 0
        ? item.variant_purchase_rate
        : item.variant_cost_price && item.variant_cost_price > 0
        ? item.variant_cost_price
        : item.batch_purchase_rate && item.batch_purchase_rate > 0
        ? item.batch_purchase_rate
        : item.average_purchase_price && item.average_purchase_price > 0
        ? item.average_purchase_price
        : item.latest_purchase_rate && item.latest_purchase_rate > 0
        ? item.latest_purchase_rate
        : 0;

    totalCOGS += stockQty * unitCost;
  }

  // --------------------------------------------------------------------------
  // 2. PURCHASES & INPUT GST (ITC) IN PERIOD
  // --------------------------------------------------------------------------
  const purchaseSummaryRow = db
    .prepare(
      `
    SELECT
      COUNT(p.id) AS purchaseCount,
      COALESCE(SUM(p.total_amount), 0) AS grossPurchases
    FROM purchases p
    WHERE p.status != 'cancelled' AND ${pWhere}
  `,
    )
    .get(...pParams);

  const purchaseItemsForGst = db
    .prepare(
      `
    SELECT
      pi.quantity,
      COALESCE(pi.return_quantity, 0) AS return_quantity,
      pi.rate,
      COALESCE(pi.discount, 0) AS discount,
      COALESCE(pi.gst_rate, pr.gst_rate, 0) AS gst_rate,
      pi.price,
      p.is_inclusive_tax
    FROM purchase_items pi
    JOIN purchases p ON pi.purchase_id = p.id
    JOIN products pr ON pi.product_id = pr.id
    WHERE p.status != 'cancelled' AND ${pWhere}
  `,
    )
    .all(...pParams);

  let netInputGst = 0;
  let purchaseItemReturnValue = 0;
  for (const pi of purchaseItemsForGst) {
    const grossQty = Number(pi.quantity) || 0;
    const retQty = Math.min(grossQty, Math.max(0, Number(pi.return_quantity) || 0));
    const netQty = Math.max(0, grossQty - retQty);
    const rate = Number(pi.rate) || 0;
    const discPct = Number(pi.discount) || 0;
    const gstPct = Number(pi.gst_rate) || 0;
    const isInc = pi.is_inclusive_tax === 1;

    const unitAfterDisc = rate * (1 - discPct / 100);
    const unitTaxable = isInc ? unitAfterDisc / (1 + gstPct / 100) : unitAfterDisc;
    const unitGst = isInc ? unitAfterDisc - unitTaxable : unitTaxable * (gstPct / 100);
    const unitGross =
      grossQty > 0 && pi.price > 0 ? Number(pi.price) / grossQty : unitTaxable + unitGst;

    purchaseItemReturnValue += unitGross * retQty;
    netInputGst += unitGst * netQty;
  }

  // --------------------------------------------------------------------------
  // 3. EXTRAORDINARY GAINS & LOSSES (Stock adjustments EXCLUDING returns)
  // --------------------------------------------------------------------------
  const adjData = db
    .prepare(
      `
    SELECT 
      SUM(CASE WHEN (sa.new_quantity - sa.old_quantity) > 0 
               THEN (sa.new_quantity - sa.old_quantity) * COALESCE(NULLIF(p.average_purchase_price, 0), (SELECT pi.rate FROM purchase_items pi WHERE pi.product_id = p.id ORDER BY pi.created_at DESC LIMIT 1), 0) 
               ELSE 0 END) as gains,
      SUM(CASE WHEN (sa.new_quantity - sa.old_quantity) < 0 
               THEN ABS(sa.new_quantity - sa.old_quantity) * COALESCE(NULLIF(p.average_purchase_price, 0), (SELECT pi.rate FROM purchase_items pi WHERE pi.product_id = p.id ORDER BY pi.created_at DESC LIMIT 1), 0) 
               ELSE 0 END) as losses
    FROM stock_adjustments sa
    JOIN products p ON sa.product_id = p.id
    WHERE ${saWhere} AND sa.category NOT IN ('Sales Return', 'Purchase Return')
  `,
    )
    .get(...saParams);

  const totalStockGains = adjData?.gains || 0;
  const totalStockLosses = adjData?.losses || 0;

  // --------------------------------------------------------------------------
  // 4. OPERATIONAL COSTS (Expenses) & NET PROFIT
  // --------------------------------------------------------------------------
  const expenses = db
    .prepare(
      `
    SELECT SUM(amount) as total 
    FROM expenses e
    WHERE ${eWhere}
  `,
    )
    .get(...eParams);

  const totalOperationalExpenses = expenses?.total || 0;

  // --------------------------------------------------------------------------
  // 5. CASH FLOW & RETURNS (Actual Money In/Out, Credit Notes, Debit Notes)
  // --------------------------------------------------------------------------
  const transactionsFlow = db
    .prepare(
      `
    SELECT 
      COALESCE(SUM(CASE WHEN type = 'payment_in' THEN amount ELSE 0 END), 0) as money_in,
      COALESCE(SUM(CASE WHEN type = 'payment_out' THEN amount ELSE 0 END), 0) as money_out,
      COALESCE(SUM(CASE WHEN type = 'credit_note' THEN amount ELSE 0 END), 0) as credit_notes,
      COALESCE(SUM(CASE WHEN type = 'debit_note' THEN ABS(amount) ELSE 0 END), 0) as debit_notes
    FROM transactions t
    WHERE ${tWhere} AND status != 'deleted'
  `,
    )
    .get(...tParams);

  const grossSales = Number(grossSalesRow?.grossSales || 0);
  const salesReturns = Math.max(
    Number(transactionsFlow?.credit_notes || 0),
    itemReturnValue,
  );
  const netSales = Math.max(0, grossSales - salesReturns);

  const grossPurchases = Number(purchaseSummaryRow?.grossPurchases || 0);
  const purchaseReturns = Math.max(
    Number(transactionsFlow?.debit_notes || 0),
    purchaseItemReturnValue,
  );
  const netPurchases = Math.max(0, grossPurchases - purchaseReturns);

  // Adjust totalRevenue if custom credit notes exceeded item-level returns
  const customCnDiff = Math.max(0, salesReturns - itemReturnValue);
  const adjustedRevenue = Math.max(0, totalRevenue - customCnDiff);
  const grossProfit = adjustedRevenue - totalCOGS;
  const netProfit =
    grossProfit + totalStockGains - totalStockLosses - totalOperationalExpenses;

  const moneyIn = Number(transactionsFlow?.money_in || 0);
  const moneyOut =
    Number(transactionsFlow?.money_out || 0) + totalOperationalExpenses;

  // --------------------------------------------------------------------------
  // 6. OUTSTANDING (Reconciled Debts)
  // --------------------------------------------------------------------------
  const receivables =
    db
      .prepare(
        `
    SELECT (
      (SELECT COALESCE(SUM(total_amount), 0) FROM sales WHERE status != 'cancelled' AND is_quote = 0)
      +
      (SELECT COALESCE(SUM(amount), 0) FROM transactions WHERE type = 'payment_out' AND status != 'deleted' AND entity_type = 'customer')
      -
      (SELECT COALESCE(SUM(amount), 0) FROM transactions WHERE type IN ('payment_in', 'credit_note') AND status != 'deleted' AND entity_type = 'customer')
    ) as pending
  `,
      )
      .get().pending || 0;

  const payables =
    db
      .prepare(
        `
    SELECT (
      (SELECT COALESCE(SUM(total_amount), 0) FROM purchases WHERE status != 'cancelled')
      +
      (SELECT COALESCE(SUM(ABS(amount)), 0) FROM transactions WHERE type = 'payment_in' AND status != 'deleted' AND entity_type = 'supplier')
      -
      (SELECT COALESCE(SUM(ABS(amount)), 0) FROM transactions WHERE type IN ('payment_out', 'debit_note') AND status != 'deleted' AND entity_type = 'supplier')
    ) as pending
  `,
      )
      .get().pending || 0;

  // --------------------------------------------------------------------------
  // 7. INVENTORY HEALTH (Variant/Batch aware Cost & MRP Valuation)
  // --------------------------------------------------------------------------
  const effectiveUnitMrpExpr = `
    COALESCE(
      NULLIF(products.mrp, 0),
      (SELECT AVG(NULLIF(bv.mrp, 0)) FROM batch_variants bv WHERE bv.product_id = products.id AND bv.quantity > 0),
      (SELECT AVG(NULLIF(pb.mrp, 0)) FROM product_batches pb WHERE pb.product_id = products.id AND pb.quantity > 0),
      (SELECT pi.mrp FROM purchase_items pi WHERE pi.product_id = products.id AND pi.mrp > 0 ORDER BY pi.created_at DESC LIMIT 1),
      0
    )
  `;
  const effectiveUnitCostExpr = `
    COALESCE(
      NULLIF(products.average_purchase_price, 0),
      (SELECT AVG(COALESCE(NULLIF(bv.purchase_rate, 0), NULLIF(bv.cost_price, 0))) FROM batch_variants bv WHERE bv.product_id = products.id AND bv.quantity > 0),
      (SELECT pi.rate FROM purchase_items pi WHERE pi.product_id = products.id AND pi.rate > 0 ORDER BY pi.created_at DESC LIMIT 1),
      0
    )
  `;

  const inventory = db
    .prepare(
      `
    SELECT 
      COUNT(*) as total_products,
      COALESCE(SUM(MAX(0, quantity)), 0) as total_units,
      COALESCE(SUM(MAX(0, quantity) * (${effectiveUnitCostExpr})), 0) as stock_value_cost,
      COALESCE(SUM(MAX(0, quantity) * (${effectiveUnitMrpExpr})), 0) as stock_value_mrp,
      SUM(CASE WHEN quantity > 0 AND quantity <= COALESCE(NULLIF(low_stock_threshold, 0), 5) THEN 1 ELSE 0 END) as low_stock_count,
      SUM(CASE WHEN quantity <= 0 THEN 1 ELSE 0 END) as out_of_stock_count
    FROM products WHERE is_active = 1
  `,
    )
    .get();

  const invoiceCount = Number(grossSalesRow?.invoiceCount || 0);
  const totalCustomers = db
    .prepare(`SELECT COUNT(*) as c FROM customers`)
    .get().c;

  return {
    grossSales: parseFloat(grossSales.toFixed(2)),
    salesReturns: parseFloat(salesReturns.toFixed(2)),
    netSales: parseFloat(netSales.toFixed(2)),
    revenue: parseFloat(adjustedRevenue.toFixed(2)),
    cogs: parseFloat(totalCOGS.toFixed(2)),
    grossProfit: parseFloat(grossProfit.toFixed(2)),
    expenses: parseFloat(totalOperationalExpenses.toFixed(2)),
    netProfit: parseFloat(netProfit.toFixed(2)),
    margin:
      adjustedRevenue > 0
        ? parseFloat(((netProfit / adjustedRevenue) * 100).toFixed(1))
        : 0,
    grossMargin:
      adjustedRevenue > 0
        ? parseFloat(((grossProfit / adjustedRevenue) * 100).toFixed(1))
        : 0,

    grossPurchases: parseFloat(grossPurchases.toFixed(2)),
    purchaseReturns: parseFloat(purchaseReturns.toFixed(2)),
    netPurchases: parseFloat(netPurchases.toFixed(2)),
    purchaseCount: Number(purchaseSummaryRow?.purchaseCount || 0),

    outputGst: parseFloat(netOutputGst.toFixed(2)),
    inputGst: parseFloat(netInputGst.toFixed(2)),
    netGstPayable: parseFloat((netOutputGst - netInputGst).toFixed(2)),

    moneyIn: parseFloat(moneyIn.toFixed(2)),
    moneyOut: parseFloat(moneyOut.toFixed(2)),
    netCashFlow: parseFloat((moneyIn - moneyOut).toFixed(2)),

    receivables: parseFloat(Math.max(0, receivables || 0).toFixed(2)),
    payables: parseFloat(Math.max(0, payables || 0).toFixed(2)),

    stockCost: parseFloat((inventory.stock_value_cost || 0).toFixed(2)),
    stockMrp: parseFloat((inventory.stock_value_mrp || 0).toFixed(2)),
    potentialProfit: parseFloat(
      Math.max(
        0,
        (inventory.stock_value_mrp || 0) - (inventory.stock_value_cost || 0),
      ).toFixed(2),
    ),
    lowStock: inventory.low_stock_count || 0,
    outOfStock: inventory.out_of_stock_count || 0,
    totalProducts: inventory.total_products || 0,

    invoiceCount,
    avgOrderValue: invoiceCount > 0 ? Math.round(netSales / invoiceCount) : 0,
    totalCustomers,
  };
}

/**
 * Fetches complex data series for multiple charts on the Executive Dashboard.
 */
export function getDashboardChartData(filters = {}) {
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

  // Chart 1: Revenue vs Real Profit (Net of Returns & excluding GST, respecting bill-level discounts)
  const financialTrend = db
    .prepare(
      `
    SELECT 
      date(date) as date,
      ROUND(SUM(revenue), 2) as revenue,
      ROUND(SUM(revenue - cogs), 2) as profit 
    FROM (
      SELECT 
        date(s.created_at) as date, 
        ${
          isInclusive
            ? "( (si.rate * (si.quantity - COALESCE(si.return_quantity, 0)) * (1 - COALESCE(si.discount, 0)/100.0) * (1 - COALESCE(s.discount, 0)/100.0)) / (1 + (COALESCE(si.gst_rate, p.gst_rate, 0)/100.0)) )"
            : "( si.rate * (si.quantity - COALESCE(si.return_quantity, 0)) * (1 - COALESCE(si.discount, 0)/100.0) * (1 - COALESCE(s.discount, 0)/100.0) )"
        } as revenue,
        ( (si.quantity - COALESCE(si.return_quantity, 0)) * COALESCE(
            NULLIF(bv.purchase_rate, 0),
            NULLIF(bv.cost_price, 0),
            (SELECT pi.rate FROM purchase_items pi WHERE pi.purchase_id = pb.purchase_id AND pi.product_id = si.product_id LIMIT 1),
            NULLIF(p.average_purchase_price, 0),
            (SELECT pi.rate FROM purchase_items pi WHERE pi.product_id = p.id ORDER BY pi.created_at DESC LIMIT 1),
            0
        ) ) as cogs
      FROM sales_items si
      JOIN sales s ON si.sale_id = s.id
      JOIN products p ON si.product_id = p.id
      LEFT JOIN batch_variants bv ON si.variant_id = bv.id
      LEFT JOIN product_batches pb ON si.batch_id = pb.id
      WHERE ${sWhere} AND s.is_quote = 0 AND s.status != 'cancelled' AND (si.quantity - COALESCE(si.return_quantity, 0)) > 0
    )
    GROUP BY date(date) ORDER BY date(date)
  `,
    )
    .all(...sParams);

  // Chart 2: Payment Modes
  const paymentModes = db
    .prepare(
      `
    SELECT COALESCE(NULLIF(TRIM(t.payment_mode), ''), 'Cash') as name, ROUND(SUM(t.amount), 2) as value
    FROM transactions t
    WHERE t.type = 'payment_in' AND t.status != 'deleted' AND ${tWhere}
    GROUP BY LOWER(COALESCE(NULLIF(TRIM(t.payment_mode), ''), 'Cash'))
  `,
    )
    .all(...tParams);

  // Chart 3: Top Categories by Net Revenue (excluding GST)
  const categoryPerformance = db
    .prepare(
      `
    SELECT COALESCE(c.name, 'Uncategorized') as name, ROUND(SUM( ${
      isInclusive
        ? "( (si.rate * (si.quantity - COALESCE(si.return_quantity, 0)) * (1 - COALESCE(si.discount, 0)/100.0) * (1 - COALESCE(s.discount, 0)/100.0)) / (1 + (COALESCE(si.gst_rate, p.gst_rate, 0)/100.0)) )"
        : "( si.rate * (si.quantity - COALESCE(si.return_quantity, 0)) * (1 - COALESCE(si.discount, 0)/100.0) * (1 - COALESCE(s.discount, 0)/100.0) )"
    } ), 2) as value
    FROM sales_items si
    JOIN products p ON si.product_id = p.id
    LEFT JOIN categories c ON p.category = c.id
    JOIN sales s ON si.sale_id = s.id
    WHERE ${sWhere} AND s.is_quote = 0 AND s.status != 'cancelled' AND (si.quantity - COALESCE(si.return_quantity, 0)) > 0
    GROUP BY c.id
    ORDER BY value DESC LIMIT 5
  `,
    )
    .all(...sParams);

  // Chart 4: Stock Value Distribution
  const stockDistribution = db
    .prepare(
      `
    SELECT COALESCE(c.name, 'Uncategorized') as name, ROUND(SUM(MAX(0, p.quantity) * COALESCE(
      NULLIF(p.average_purchase_price, 0),
      (SELECT AVG(COALESCE(NULLIF(bv.purchase_rate, 0), NULLIF(bv.cost_price, 0))) FROM batch_variants bv WHERE bv.product_id = p.id AND bv.quantity > 0),
      (SELECT pi.rate FROM purchase_items pi WHERE pi.product_id = p.id ORDER BY pi.created_at DESC LIMIT 1),
      0
    )), 2) as value
    FROM products p
    LEFT JOIN categories c ON p.category = c.id
    WHERE p.is_active = 1
    GROUP BY c.id
    HAVING value > 0
  `,
    )
    .all();

  return {
    financialTrend,
    paymentModes,
    categoryPerformance,
    stockDistribution,
  };
}
