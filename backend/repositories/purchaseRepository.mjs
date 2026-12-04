import db from "../db/db.mjs";
import { getDateFilter } from "../utils/dateFilter.mjs";
import {
  getProductById,
  updateProductAveragePurchasePrice,
  updateProductQuantity,
} from "./productRepository.mjs";
import { normalizeBooleans } from "../utils/normalizeBooleans.mjs";
import { calculateAveragePurchaseCost } from "../utils/updateAveragePurchaseCostForProduct.mjs";
import { convertToStockQuantity } from "../services/unitService.mjs";
import { generateReference } from "./referenceRepository.mjs";
import * as AdjustmentRepo from "./stockAdjustmentRepository.mjs";

function normalizeItemUnit(unit, fallback = "pcs") {
  const normalized = unit ? unit.toString().trim() : "";
  return normalized || fallback;
}

export function createPurchase(purchaseData, items) {
  try {
    const insertPurchaseStmt = db.prepare(
      `INSERT INTO purchases (supplier_id, reference_no, internal_ref_no, date, status, note, total_amount, paid_amount, payment_mode, is_reverse_charge, is_inclusive_tax)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const purchase = normalizeBooleans(purchaseData);
    const insertPurchaseStmtResponse = insertPurchaseStmt.run(
      purchase.supplier_id,
      purchase.reference_no,
      purchase.internal_ref_no,
      purchase.date,
      purchase.status,
      purchase.note || "",
      purchase.total_amount,
      purchase.paid_amount,
      purchase.payment_mode,
      purchase.is_reverse_charge ? 1 : 0,
      purchase.is_inclusive_tax ? 1 : 0,
    );

    const purchase_id = insertPurchaseStmtResponse.lastInsertRowid;

    // UPDATED: Included 'barcode' and 'margin' in columns
    const insertItemStmt = db.prepare(
      `INSERT INTO purchase_items (
         purchase_id, product_id, quantity, rate, gst_rate, discount, price, unit,
         batch_uid, batch_number, barcode, serial_numbers, expiry_date, mfg_date,
         mrp, margin, mop, mfw_price
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    for (const item of items) {
      const {
        product_id,
        quantity,
        rate,
        gst_rate,
        discount,
        price,
        unit, // Extract unit
        batch_uid,
        batch_number,
        barcode,
        serial_numbers,
        expiry_date,
        mfg_date,
        mrp,
        margin,
        mop,
        mfw_price,
      } = item;

      const product = getProductById(product_id);
      if (!product) {
        throw new Error(`Product with id ${product_id} not found`);
      }
      const itemUnit = normalizeItemUnit(unit, product.base_unit || "pcs");

      // Convert serial array to JSON string for storage in purchase_items
      const serialsString = Array.isArray(serial_numbers)
        ? JSON.stringify(serial_numbers)
        : serial_numbers || null;

      insertItemStmt.run(
        purchase_id,
        product_id,
        quantity,
        rate,
        gst_rate,
        discount,
        price,
        itemUnit,
        batch_uid || null,
        batch_number || null,
        barcode || null,
        serialsString,
        expiry_date || null,
        mfg_date || null,
        mrp || null,
        margin || 0,
        mop || null,
        mfw_price || null,
      );

      // --- UNIT CONVERSION LOGIC ---
      const stockQty = convertToStockQuantity(quantity, itemUnit, product);
      let effectiveRate = rate;
      if (stockQty !== quantity && stockQty > 0) {
        effectiveRate = (quantity * rate) / stockQty;
      }

      const { newAverageCost, newTotalQuantity } = calculateAveragePurchaseCost(
        item.product_id,
        stockQty,
        effectiveRate,
      );

      updateProductAveragePurchasePrice(item.product_id, newAverageCost);
      updateProductQuantity(item.product_id, newTotalQuantity);
    }

    return purchase_id;
  } catch (err) {
    console.error("Repo Transaction failed:", err.message);
    throw err;
  }
}

/**
 * @description Retrieves a single purchase record with its items and a real-time financial summary.
 */
export function getPurchaseById(id) {
  try {
    const purchaseStmt = db.prepare(`
      SELECT 
        p.id, p.reference_no, p.date, p.supplier_id, s.name AS supplier_name,
        p.note, p.total_amount, p.paid_amount, p.status, p.is_inclusive_tax, p.is_reverse_charge
      FROM purchases p
      JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.id = ?
    `);
    const purchase = purchaseStmt.get(id);

    if (!purchase) return null;

    const itemsStmt = db.prepare(`
      SELECT 
        pi.id, pi.product_id, pr.name AS product_name, pr.hsn AS hsn_code,
        pr.tracking_type,
        pi.rate, pi.quantity, COALESCE(pi.return_quantity, 0) AS return_quantity, pi.unit, pi.gst_rate, pi.discount, pi.price,
        COALESCE(pi.batch_uid, pb.batch_uid) AS batch_uid,
        COALESCE(pi.batch_number, pb.batch_number) AS batch_number,
        COALESCE(pi.barcode, pb.barcode) AS barcode,
        pb.id AS batch_id,
        pi.expiry_date, pi.mfg_date, pi.serial_numbers,
        pi.mrp, pi.margin, pi.mop, pi.mfw_price
      FROM purchase_items pi
      JOIN products pr ON pi.product_id = pr.id
      LEFT JOIN product_batches pb ON pb.id = (
        SELECT id FROM product_batches 
        WHERE purchase_id = pi.purchase_id 
          AND product_id = pi.product_id
          AND (
            (pi.batch_uid IS NOT NULL AND batch_uid = pi.batch_uid)
            OR (pi.batch_number IS NOT NULL AND batch_number = pi.batch_number)
            OR (pi.barcode IS NOT NULL AND barcode = pi.barcode)
          )
        ORDER BY id ASC LIMIT 1
      )
      WHERE pi.purchase_id = ?
      ORDER BY pi.id ASC
    `);
    const items = itemsStmt.all(id);

    const itemsWithSerials = items.map((item) => {
      const returnQty = item.return_quantity || 0;
      const netQty = Math.max(0, item.quantity - returnQty);
      const storedPrice =
        item.price !== undefined && item.price !== null && item.price > 0
          ? item.price
          : parseFloat(((item.rate || 0) * (item.quantity || 0)).toFixed(2));
      const unitPrice =
        item.quantity > 0 ? storedPrice / item.quantity : item.rate;
      const netPrice = parseFloat((unitPrice * netQty).toFixed(2));

      // Fetch linked batch variants if any
      let variants = [];
      try {
        const batchId = item.batch_id;
        if (batchId) {
          variants = db
            .prepare(
              `SELECT article_no, dim1_value, dim2_value, quantity, mrp, mop, cost_price, barcode, sku FROM batch_variants WHERE batch_id = ?`,
            )
            .all(batchId);
        }
      } catch (e) {
        variants = [];
      }

      return {
        ...item,
        price: storedPrice,
        return_quantity: returnQty,
        net_quantity: netQty,
        net_price: netPrice,
        serial_numbers: item.serial_numbers
          ? JSON.parse(item.serial_numbers)
          : [],
        variants,
      };
    });

    const summaryStmt = db.prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN t.type IN ('payment_out', 'purchase') THEN ABS(t.amount) ELSE 0 END), 0) AS total_paid,
        COALESCE(SUM(CASE WHEN t.type = 'debit_note' THEN ABS(t.amount) ELSE 0 END), 0) AS total_debit_notes
      FROM transactions t
      WHERE t.bill_id = ? AND t.bill_type = 'purchase' AND t.status != 'deleted'
    `);
    const summary = summaryStmt.get(id);

    const totalPaid = summary.total_paid || 0;
    const debitNotes = summary.total_debit_notes || 0;
    const adjustedTotal = Math.max(
      0,
      (purchase.total_amount || 0) - debitNotes,
    );
    const balance = adjustedTotal - totalPaid;

    let paymentStatus = "pending";
    if (balance <= 0.9) paymentStatus = "paid";
    else if (totalPaid > 0) paymentStatus = "partial";

    return {
      ...purchase,
      original_total_amount: purchase.total_amount,
      total_amount: adjustedTotal,
      items: itemsWithSerials,
      payment_summary: {
        total_paid: totalPaid,
        total_debit_notes: debitNotes,
        original_total: purchase.total_amount,
        adjusted_total: adjustedTotal,
        balance: balance > 0 ? balance : 0,
        status: paymentStatus,
      },
      paid_amount: totalPaid,
      status: paymentStatus,
      adjusted_total_amount: adjustedTotal,
      net_paid_amount: totalPaid,
    };
  } catch (error) {
    console.error("Error in getPurchaseById:", error.message);
    throw new Error(
      "Failed to fetch purchase with financial summary: " + error.message,
    );
  }
}

export function getPurchaseItemsForLabels(purchaseId) {
  const items = db
    .prepare(
      `
    SELECT 
      pi.id as purchase_item_id,
      p.id as product_id, 
      p.name, 
      p.product_code, 
      p.is_variant_product,
      COALESCE(NULLIF(pi.barcode, ''), NULLIF(p.barcode, ''), p.product_code) as barcode,
      COALESCE(pb.mrp, pi.mrp, p.mrp) as mrp, 
      pi.mop, 
      pi.mfw_price, 
      p.size, 
      p.weight,
      p.tracking_type,
      pi.quantity as purchase_quantity,
      pi.unit as purchase_unit,
      COALESCE(pb.batch_uid, pi.batch_uid) as batch_uid,
      COALESCE(pb.batch_number, pi.batch_number) as batch_number,
      pb.id as batch_id,
      pb.barcode as batch_barcode, 
      pi.serial_numbers,
      pi.margin
    FROM purchase_items pi
    JOIN products p ON pi.product_id = p.id
    LEFT JOIN product_batches pb ON pb.id = (
      SELECT id FROM product_batches 
      WHERE purchase_id = pi.purchase_id 
        AND product_id = pi.product_id
        AND (
          (pi.batch_uid IS NOT NULL AND batch_uid = pi.batch_uid)
          OR (pi.batch_number IS NOT NULL AND batch_number = pi.batch_number)
          OR (pi.batch_uid IS NULL AND pi.batch_number IS NULL)
        )
      ORDER BY id ASC
      LIMIT 1
    )
    WHERE pi.purchase_id = ?
  `,
    )
    .all(purchaseId);

  return items.map((item) => {
    let variants = [];
    if (item.batch_id) {
      variants = db
        .prepare(
          `
        SELECT id, article_no, dim1_value, dim2_value, barcode, sku, mrp, mop, cost_price, quantity
        FROM batch_variants
        WHERE batch_id = ?
      `,
        )
        .all(item.batch_id);
    }
    return {
      ...item,
      variants,
    };
  });
}

// export async function deletePurchase(id) {
//   await db.run("BEGIN");
//   const items = await db.all(
//     `SELECT product_id, quantity, unit FROM purchase_items WHERE purchase_id = ?`,
//     [id],
//   );

//   const getProductStmt = db.prepare(
//     "SELECT base_unit, secondary_unit, conversion_factor FROM products WHERE id = ?",
//   );

//   for (const item of items) {
//     const product = getProductStmt.get(item.product_id);
//     let qtyToDeduct = item.quantity;
//     if (product) {
//       qtyToDeduct = convertToStockQuantity(item.quantity, item.unit, product);
//     }

//     await db.run(`UPDATE products SET quantity = quantity - ? WHERE id = ?`, [
//       qtyToDeduct,
//       item.product_id,
//     ]);
//   }
//   await db.run(`DELETE FROM purchase_items WHERE purchase_id = ?`, [id]);
//   await db.run(`DELETE FROM purchases WHERE id = ?`, [id]);
//   await db.run("COMMIT");
//   return true;
// }

export function updatePurchase(id, data, newItems) {
  const executeUpdate = db.transaction(() => {
    db.prepare(`DELETE FROM purchase_items WHERE purchase_id = ?`).run(id);

    const insertItemStmt = db.prepare(`
      INSERT INTO purchase_items (
        purchase_id, product_id, quantity, rate, gst_rate, discount, price, unit,
        batch_uid, batch_number, barcode, serial_numbers, expiry_date, mfg_date,
        mrp, margin, mop, mfw_price
      ) VALUES (
        @purchase_id, @product_id, @quantity, @rate, @gst_rate, @discount, @price, @unit,
        @batch_uid, @batch_number, @barcode, @serial_numbers, @expiry_date, @mfg_date,
        @mrp, @margin, @mop, @mfw_price
      )
    `);

    for (const item of newItems) {
      insertItemStmt.run({
        purchase_id: id,
        product_id: item.product_id,
        quantity: item.quantity || 0,
        rate: item.rate || 0,
        gst_rate: item.gst_rate || 0,
        discount: item.discount || 0,
        price: item.price || 0,
        unit: normalizeItemUnit(item.unit),
        batch_uid: item.batch_uid || null,
        batch_number: item.batch_number || null,
        barcode: item.barcode || null,
        serial_numbers: item.serial_numbers
          ? JSON.stringify(item.serial_numbers)
          : null,
        expiry_date: item.expiry_date || null,
        mfg_date: item.mfg_date || null,
        mrp: item.mrp || null,
        margin: item.margin || 0,
        mop: item.mop || null,
        mfw_price: item.mfw_price || null,
      });
    }

    db.prepare(
      `
      UPDATE purchases 
      SET supplier_id = @supplier_id, 
          reference_no = @reference_no, 
          date = @date, 
          status = @status, 
          note = @note, 
          total_amount = @total_amount, 
          paid_amount = @paid_amount,
          is_reverse_charge = @is_reverse_charge,
          is_inclusive_tax = @is_inclusive_tax
      WHERE id = @id
    `,
    ).run({
      supplier_id: data.supplier_id,
      reference_no: data.reference_no,
      date: data.date,
      status: data.status,
      note: data.note || "",
      total_amount: data.total_amount,
      paid_amount: data.paid_amount,
      is_reverse_charge: data.is_reverse_charge ? 1 : 0,
      is_inclusive_tax: data.is_inclusive_tax ? 1 : 0,
      id: id,
    });
  });

  return executeUpdate();
}

export function getAllPurchases({
  page = 1,
  limit = 10,
  search = "",
  filter,
  from,
  to,
  startDate,
  endDate,
  start_date,
  end_date,
  status,
}) {
  try {
    const fromDate = from || startDate || start_date;
    const toDate = to || endDate || end_date;
    const offset = (page - 1) * limit;
    const { where: dateWhere, params: dateParams } = getDateFilter({
      filter,
      from: fromDate,
      to: toDate,
      alias: "p",
    });

    const conditions = [];
    const params = [...dateParams];

    if (search && search.trim() !== "") {
      const term = `%${search.trim()}%`;
      conditions.push(
        `(p.reference_no LIKE ? COLLATE NOCASE OR p.internal_ref_no LIKE ? COLLATE NOCASE OR s.name LIKE ? COLLATE NOCASE OR s.phone LIKE ? OR s.gst_number LIKE ? COLLATE NOCASE)`,
      );
      params.push(term, term, term, term, term);
    }

    if (status && status !== "all" && status.toLowerCase() !== "all") {
      conditions.push(`p.status = ?`);
      params.push(status);
    }

    let whereSql = `${dateWhere} AND p.status NOT IN ('cancelled')`;
    if (conditions.length > 0) {
      whereSql += " AND " + conditions.join(" AND ");
    }

    const fromAndJoin = `
      FROM purchases p
      LEFT JOIN suppliers s ON p.supplier_id = s.id
    `;

    const finalQuery = `
      SELECT
        p.id, p.internal_ref_no, p.reference_no, p.date, p.status, p.supplier_id, s.name AS supplier_name,
        p.total_amount AS original_total, p.paid_amount AS original_paid,
        COALESCE(SUM(CASE WHEN t.type IN ('debit_note') THEN ABS(t.amount) ELSE 0 END), 0) AS total_adjustments,
        COALESCE(SUM(CASE WHEN t.type = 'payment_out' THEN ABS(t.amount) ELSE 0 END), 0) AS net_paid_amount
      ${fromAndJoin}
      LEFT JOIN transactions t ON t.bill_id = p.id AND t.bill_type = 'purchase'
      WHERE ${whereSql}
      GROUP BY p.id
      ORDER BY p.date DESC
      LIMIT ? OFFSET ?
    `;

    const countQuery = `
      SELECT COUNT(DISTINCT p.id) as count
      ${fromAndJoin}
      WHERE ${whereSql}
    `;

    const dataStmt = db.prepare(finalQuery);
    const countStmt = db.prepare(countQuery);
    const data = dataStmt.all(...params, limit, offset);
    const countResult = countStmt.get(...params);
    const count = countResult ? countResult.count : 0;

    return {
      data,
      total: count,
      totalPages: Math.ceil(count / limit),
      currentPage: page,
    };
  } catch (error) {
    console.error("Error in getAllPurchases:", error.message);
    throw new Error("Failed to fetch all purchases: " + error.message);
  }
}

export function getPurchasesBySupplierId(supplierId, filters = {}) {
  const { page = 1, limit = 10, filter, startDate, endDate, all } = filters;
  const offset = (page - 1) * limit;
  const { where: dateWhere, params: dateParams } = getDateFilter({
    from: startDate,
    to: endDate,
    filter: filter,
    alias: "p",
  });
  const whereClauses = ["p.supplier_id = ?"];
  const queryParams = [supplierId];

  if (!all && dateWhere !== "1=1") {
    whereClauses.push(dateWhere);
    queryParams.push(...dateParams);
  }
  const finalWhereClause = whereClauses.join(" AND ");

  const countQuery = `SELECT COUNT(p.id) as totalRecords FROM purchases p WHERE ${finalWhereClause}`;
  const { totalRecords } = db.prepare(countQuery).get(...queryParams);

  const dataQuery = `
      SELECT
        p.id, p.supplier_id, p.reference_no, p.date, p.status, p.total_amount AS original_total_amount,
        COALESCE(SUM(CASE WHEN t.type IN ('debit_note') THEN ABS(t.amount) ELSE 0 END), 0) AS total_adjustments,
        COALESCE(SUM(CASE WHEN t.type = 'payment_out' THEN ABS(t.amount) ELSE 0 END), 0) AS total_paid_amount,
        p.total_amount - COALESCE(SUM(CASE WHEN t.type = 'debit_note' THEN ABS(t.amount) ELSE 0 END), 0) AS adjusted_total_amount
      FROM purchases p
      LEFT JOIN transactions t ON t.bill_id = p.id AND t.bill_type = 'purchase'
      WHERE ${finalWhereClause}
      GROUP BY p.id
      ORDER BY p.date DESC
      LIMIT ? OFFSET ?
    `;
  const records = db.prepare(dataQuery).all(...queryParams, limit, offset);
  return {
    records: records.map((p) => ({
      ...p,
      outstanding_amount: p.adjusted_total_amount - p.total_paid_amount,
    })),
    totalRecords,
  };
}

export function getPurchaseSummary(filters = {}) {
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

  // 1. Bill-level reconciliation for period bills
  const bills = db
    .prepare(
      `
    SELECT
      p.id,
      p.date,
      p.total_amount,
      p.paid_amount,
      p.is_inclusive_tax,
      p.is_reverse_charge,
      COALESCE((
        SELECT SUM(CASE
          WHEN t.type IN ('payment_out', 'purchase') THEN ABS(t.amount)
          WHEN t.type = 'payment_in' THEN -ABS(t.amount)
          ELSE 0 END)
        FROM transactions t
        WHERE t.bill_id = p.id AND t.bill_type = 'purchase' AND t.status != 'deleted'
      ), p.paid_amount, 0) AS reconciled_paid,
      COALESCE((
        SELECT SUM(ABS(t.amount))
        FROM transactions t
        WHERE t.bill_id = p.id AND t.bill_type = 'purchase' AND t.type = 'debit_note' AND t.status != 'deleted'
      ), 0) AS bill_dn_amount
    FROM purchases p
    WHERE ${pWhere} AND p.status != 'cancelled'
  `,
    )
    .all(...pParams);

  let grossAmount = 0;
  let dnOnPeriodBills = 0;
  let paidOnPeriodBills = 0;
  let periodUnpaid = 0;

  for (const b of bills) {
    const total = Number(b.total_amount) || 0;
    const dn = Math.max(0, Number(b.bill_dn_amount) || 0);
    const paid = Math.max(0, Number(b.reconciled_paid) || 0);
    const adjustedTotal = Math.max(0, total - dn);
    const balance = Math.max(0, adjustedTotal - paid);

    grossAmount += total;
    dnOnPeriodBills += dn;
    paidOnPeriodBills += paid;
    periodUnpaid += balance;
  }

  // 2. Period Supplier Transactions (Actual Cash Out, Supplier Refunds In, Debit Notes in Period)
  const transSummary = db
    .prepare(
      `
    SELECT
      COALESCE(SUM(CASE WHEN t.type = 'payment_out' THEN ABS(t.amount) ELSE 0 END), 0) AS paymentOut,
      COALESCE(SUM(CASE WHEN t.type = 'payment_in' THEN ABS(t.amount) ELSE 0 END), 0) AS paymentIn,
      COALESCE(SUM(CASE WHEN t.type = 'debit_note' THEN ABS(t.amount) ELSE 0 END), 0) AS debitNoteAmount,
      COALESCE(SUM(CASE WHEN t.type = 'debit_note' THEN ABS(COALESCE(t.gst_amount, 0)) ELSE 0 END), 0) AS debitNoteGst,
      SUM(CASE WHEN t.type = 'debit_note' THEN 1 ELSE 0 END) AS debitNoteCount
    FROM transactions t
    WHERE ${tWhere} AND t.entity_type = 'supplier' AND t.status != 'deleted'
  `,
    )
    .get(...tParams);

  // 3. Item-level calculations for Input GST (ITC), Units, Discounts, and Item Returns
  const items = db
    .prepare(
      `
    SELECT
      pi.purchase_id,
      pi.quantity,
      COALESCE(pi.return_quantity, 0) AS return_quantity,
      pi.rate,
      COALESCE(pi.discount, 0) AS discount,
      COALESCE(pi.gst_rate, pr.gst_rate, 0) AS gst_rate,
      pi.price,
      p.is_inclusive_tax,
      p.is_reverse_charge
    FROM purchase_items pi
    JOIN purchases p ON pi.purchase_id = p.id
    JOIN products pr ON pi.product_id = pr.id
    WHERE ${pWhere} AND p.status != 'cancelled'
  `,
    )
    .all(...pParams);

  let purchasedUnits = 0;
  let returnedUnits = 0;
  let grossTaxable = 0;
  let grossInputGst = 0;
  let itemReturnGst = 0;
  let netTaxable = 0;
  let netInputGst = 0;
  let itemReturnValue = 0;
  let totalDiscount = 0;
  const returnedPurchaseIds = new Set();

  for (const item of items) {
    const grossQty = Number(item.quantity) || 0;
    const retQty = Math.min(grossQty, Math.max(0, Number(item.return_quantity) || 0));
    const netQty = Math.max(0, grossQty - retQty);

    purchasedUnits += grossQty;
    if (retQty > 0) {
      returnedUnits += retQty;
      returnedPurchaseIds.add(item.purchase_id);
    }

    const rate = Number(item.rate) || 0;
    const discPct = Number(item.discount) || 0;
    const gstPct = Number(item.gst_rate) || 0;
    const isInclusive = item.is_inclusive_tax === 1;

    const unitAfterDisc = rate * (1 - discPct / 100);
    totalDiscount += Math.max(0, rate - unitAfterDisc) * netQty;

    const unitTaxable = isInclusive
      ? unitAfterDisc / (1 + gstPct / 100)
      : unitAfterDisc;
    const unitGst = isInclusive
      ? unitAfterDisc - unitTaxable
      : unitTaxable * (gstPct / 100);
    const unitGrossPrice =
      grossQty > 0 && item.price > 0
        ? Number(item.price) / grossQty
        : unitTaxable + unitGst;

    itemReturnValue += unitGrossPrice * retQty;
    grossTaxable += unitTaxable * grossQty;
    grossInputGst += unitGst * grossQty;
    itemReturnGst += unitGst * retQty;
    netTaxable += unitTaxable * netQty;
    netInputGst += unitGst * netQty;
  }

  // 4. All-time Supplier Payables across the business
  const allTimePayablesRow = db
    .prepare(
      `
    SELECT (
      (SELECT COALESCE(SUM(total_amount), 0) FROM purchases WHERE status != 'cancelled')
      +
      (SELECT COALESCE(SUM(ABS(amount)), 0) FROM transactions WHERE type = 'payment_in' AND status != 'deleted' AND entity_type = 'supplier')
      -
      (SELECT COALESCE(SUM(ABS(amount)), 0) FROM transactions WHERE type IN ('payment_out', 'debit_note') AND status != 'deleted' AND entity_type = 'supplier')
    ) AS pending
  `,
    )
    .get();

  // 5. Trend Data (Gross vs Returns vs Net Purchase by Period)
  const isDaily = filters.filter === "month" || filters.filter === "today";
  const periodExprPurchase = isDaily
    ? "date(p.date)"
    : "strftime('%Y-%m', p.date)";
  const periodExprTrans = isDaily
    ? "date(t.transaction_date)"
    : "strftime('%Y-%m', t.transaction_date)";

  const purchaseByPeriod = db
    .prepare(
      `
    SELECT
      ${periodExprPurchase} AS period,
      COALESCE(SUM(p.total_amount), 0) AS gross_total,
      COALESCE(SUM(
        (SELECT COALESCE(SUM((COALESCE(NULLIF(pi.price, 0), pi.rate * pi.quantity) / NULLIF(pi.quantity, 0)) * COALESCE(pi.return_quantity, 0)), 0)
         FROM purchase_items pi WHERE pi.purchase_id = p.id)
      ), 0) AS item_return_total
    FROM purchases p
    WHERE ${pWhere} AND p.status != 'cancelled'
    GROUP BY period
    ORDER BY period
  `,
    )
    .all(...pParams);

  const dnByPeriod = db
    .prepare(
      `
    SELECT
      ${periodExprTrans} AS period,
      COALESCE(SUM(ABS(t.amount)), 0) AS dn_total
    FROM transactions t
    WHERE ${tWhere} AND t.type = 'debit_note' AND t.status != 'deleted'
    GROUP BY period
    ORDER BY period
  `,
    )
    .all(...tParams);

  const periodMap = new Map();
  for (const row of purchaseByPeriod) {
    if (!row.period) continue;
    periodMap.set(row.period, {
      period: row.period,
      gross_total: Number(row.gross_total || 0),
      item_return_total: Number(row.item_return_total || 0),
      dn_total: 0,
    });
  }
  for (const row of dnByPeriod) {
    if (!row.period) continue;
    const existing = periodMap.get(row.period) || {
      period: row.period,
      gross_total: 0,
      item_return_total: 0,
      dn_total: 0,
    };
    existing.dn_total = Number(row.dn_total || 0);
    periodMap.set(row.period, existing);
  }

  const monthly = Array.from(periodMap.values())
    .sort((a, b) => a.period.localeCompare(b.period))
    .map((entry) => {
      const returnTotal = Math.max(entry.dn_total, entry.item_return_total);
      const netTotal = Math.max(0, entry.gross_total - returnTotal);
      return {
        period: entry.period,
        gross_total: parseFloat(entry.gross_total.toFixed(2)),
        return_total: parseFloat(returnTotal.toFixed(2)),
        total: parseFloat(netTotal.toFixed(2)),
      };
    });

  const returnAmount = Math.max(
    Number(transSummary?.debitNoteAmount || 0),
    dnOnPeriodBills,
    itemReturnValue,
  );
  const netAmount = Math.max(0, grossAmount - returnAmount);
  const returnGst = Math.max(
    Number(transSummary?.debitNoteGst || 0),
    itemReturnGst,
  );
  const effectiveNetInputGst = Math.max(0, grossInputGst - returnGst);
  const netMoneyOut = Math.max(
    0,
    Number(transSummary?.paymentOut || 0) - Number(transSummary?.paymentIn || 0),
  );
  const paidAmount = Math.max(paidOnPeriodBills, netMoneyOut);
  const debitNoteCount = Math.max(
    Number(transSummary?.debitNoteCount || 0),
    returnedPurchaseIds.size,
  );

  return {
    gross_amount: parseFloat(grossAmount.toFixed(2)),
    return_amount: parseFloat(returnAmount.toFixed(2)),
    debit_note_count: debitNoteCount,
    purchased_units: parseFloat(purchasedUnits.toFixed(2)),
    returned_units: parseFloat(returnedUnits.toFixed(2)),
    net_units: parseFloat(Math.max(0, purchasedUnits - returnedUnits).toFixed(2)),

    net_amount: parseFloat(netAmount.toFixed(2)),
    total_amount: parseFloat(netAmount.toFixed(2)),

    gross_taxable: parseFloat(grossTaxable.toFixed(2)),
    net_taxable: parseFloat(netTaxable.toFixed(2)),
    gross_input_gst: parseFloat(grossInputGst.toFixed(2)),
    return_gst: parseFloat(returnGst.toFixed(2)),
    net_input_gst: parseFloat(effectiveNetInputGst.toFixed(2)),
    total_discount: parseFloat(totalDiscount.toFixed(2)),

    paid_amount: parseFloat(paidAmount.toFixed(2)),
    money_out: parseFloat(Number(transSummary?.paymentOut || 0).toFixed(2)),
    unpaid_amount: parseFloat(periodUnpaid.toFixed(2)),
    all_time_payables: parseFloat(
      Math.max(0, Number(allTimePayablesRow?.pending || 0)).toFixed(2),
    ),
    monthly,
  };
}

export function getTopSuppliers(filters = {}) {
  const { where, params } = getDateFilter({
    ...filters,
    alias: "p",
    dateColumn: "date",
  });
  const byAmount = db
    .prepare(
      `
    SELECT
      s.name AS supplier_name,
      COUNT(p.id) AS bill_count,
      COALESCE(SUM(p.total_amount), 0) AS gross_total,
      COALESCE(SUM(
        COALESCE((SELECT SUM(ABS(t.amount)) FROM transactions t WHERE t.bill_id = p.id AND t.bill_type = 'purchase' AND t.type = 'debit_note' AND t.status != 'deleted'), 0)
      ), 0) AS returns,
      COALESCE(SUM(
        MAX(0, p.total_amount - COALESCE((SELECT SUM(ABS(t.amount)) FROM transactions t WHERE t.bill_id = p.id AND t.bill_type = 'purchase' AND t.type = 'debit_note' AND t.status != 'deleted'), 0))
      ), 0) AS total,
      COALESCE(SUM(
        MAX(0, p.total_amount
          - COALESCE((SELECT SUM(ABS(t.amount)) FROM transactions t WHERE t.bill_id = p.id AND t.bill_type = 'purchase' AND t.type = 'debit_note' AND t.status != 'deleted'), 0)
          - COALESCE((SELECT SUM(CASE WHEN t.type IN ('payment_out', 'purchase') THEN ABS(t.amount) WHEN t.type = 'payment_in' THEN -ABS(t.amount) ELSE 0 END) FROM transactions t WHERE t.bill_id = p.id AND t.bill_type = 'purchase' AND t.status != 'deleted'), p.paid_amount, 0)
        )
      ), 0) AS balance_payable
    FROM purchases p
    JOIN suppliers s ON p.supplier_id = s.id
    WHERE ${where} AND p.status != 'cancelled'
    GROUP BY s.id
    ORDER BY total DESC
    LIMIT 5
  `,
    )
    .all(...params);

  const byQuantity = db
    .prepare(
      `
    SELECT
      s.name AS supplier_name,
      COALESCE(SUM(pi.quantity - COALESCE(pi.return_quantity, 0)), 0) AS total_qty
    FROM purchases p
    JOIN suppliers s ON p.supplier_id = s.id
    JOIN purchase_items pi ON pi.purchase_id = p.id
    WHERE ${where} AND p.status != 'cancelled'
    GROUP BY s.id
    HAVING total_qty > 0
    ORDER BY total_qty DESC
    LIMIT 5
  `,
    )
    .all(...params);

  return { topByAmount: byAmount, topByQuantity: byQuantity };
}

export function getCategoryWiseSpend(filters = {}) {
  const { where, params } = getDateFilter({
    ...filters,
    alias: "p",
    dateColumn: "date",
  });
  return db
    .prepare(
      `
    SELECT
      COALESCE(c.name, 'Uncategorized') AS category_name,
      SUM(
        (COALESCE(NULLIF(pi.price, 0), pi.quantity * pi.rate * (1 - COALESCE(pi.discount, 0) / 100.0)) / NULLIF(pi.quantity, 0))
        * (pi.quantity - COALESCE(pi.return_quantity, 0))
      ) AS total_spend,
      SUM(pi.quantity - COALESCE(pi.return_quantity, 0)) AS net_qty
    FROM purchases p
    JOIN purchase_items pi ON pi.purchase_id = p.id
    JOIN products pr ON pi.product_id = pr.id
    LEFT JOIN categories c ON pr.category = c.id
    WHERE ${where}
      AND p.status != 'cancelled'
      AND (pi.quantity - COALESCE(pi.return_quantity, 0)) > 0
    GROUP BY c.id
    HAVING total_spend > 0
    ORDER BY total_spend DESC
  `,
    )
    .all(...params)
    .map((r) => ({
      ...r,
      total_spend: parseFloat(Number(r.total_spend || 0).toFixed(2)),
      net_qty: parseFloat(Number(r.net_qty || 0).toFixed(2)),
    }));
}

export function getPurchaseStats(filters = {}) {
  const { where, params } = getDateFilter({
    ...filters,
    alias: "p",
    dateColumn: "date",
  });

  const bills = db
    .prepare(
      `
    SELECT
      p.id,
      p.supplier_id,
      p.total_amount,
      p.paid_amount,
      COALESCE((
        SELECT SUM(ABS(t.amount))
        FROM transactions t
        WHERE t.bill_id = p.id AND t.bill_type = 'purchase' AND t.type = 'debit_note' AND t.status != 'deleted'
      ), 0) AS dn_amount,
      COALESCE((
        SELECT SUM(CASE
          WHEN t.type IN ('payment_out', 'purchase') THEN ABS(t.amount)
          WHEN t.type = 'payment_in' THEN -ABS(t.amount)
          ELSE 0 END)
        FROM transactions t
        WHERE t.bill_id = p.id AND t.bill_type = 'purchase' AND t.status != 'deleted'
      ), p.paid_amount, 0) AS paid_amt,
      COALESCE((
        SELECT SUM(COALESCE(pi.return_quantity, 0))
        FROM purchase_items pi
        WHERE pi.purchase_id = p.id
      ), 0) AS returned_qty
    FROM purchases p
    WHERE ${where} AND p.status != 'cancelled'
  `,
    )
    .all(...params);

  let totalPurchases = bills.length;
  let pendingPurchases = 0;
  let returnedPurchases = 0;
  let sumNetAmount = 0;
  let maxPurchase = 0;
  const supplierSet = new Set();

  for (const b of bills) {
    if (b.supplier_id) supplierSet.add(b.supplier_id);
    const netBill = Math.max(0, (Number(b.total_amount) || 0) - (Number(b.dn_amount) || 0));
    const paid = Math.max(0, Number(b.paid_amt) || 0);
    sumNetAmount += netBill;
    if (netBill > maxPurchase) maxPurchase = netBill;
    if (netBill - paid > 0.9) pendingPurchases++;
    if (b.dn_amount > 0 || b.returned_qty > 0) returnedPurchases++;
  }

  const avgPurchaseValue = totalPurchases > 0 ? sumNetAmount / totalPurchases : 0;

  const topSupplier = db
    .prepare(
      `
    SELECT
      s.id,
      s.name AS supplier_name,
      COUNT(p.id) AS count,
      COALESCE(SUM(
        MAX(0, p.total_amount - COALESCE((SELECT SUM(ABS(t.amount)) FROM transactions t WHERE t.bill_id = p.id AND t.bill_type = 'purchase' AND t.type = 'debit_note' AND t.status != 'deleted'), 0))
      ), 0) AS net_spend
    FROM purchases p
    JOIN suppliers s ON p.supplier_id = s.id
    WHERE ${where} AND p.status != 'cancelled'
    GROUP BY s.id
    ORDER BY net_spend DESC, count DESC
    LIMIT 1
  `,
    )
    .get(...params);

  const recent = db
    .prepare(
      `
    SELECT id, reference_no, date, total_amount
    FROM purchases p
    WHERE ${where} AND p.status != 'cancelled'
    ORDER BY p.date DESC, p.id DESC
    LIMIT 5
  `,
    )
    .all(...params);

  return {
    total_purchases: totalPurchases,
    pending_purchases: pendingPurchases,
    returned_purchases: returnedPurchases,
    unique_suppliers: supplierSet.size,
    avg_purchase_value: parseFloat(avgPurchaseValue.toFixed(2)),
    max_purchase: parseFloat(maxPurchase.toFixed(2)),
    top_supplier: topSupplier || null,
    recent,
  };
}

export function getPurchaseOrderMetrics(filters = {}) {
  const { where, params } = getDateFilter({
    ...filters,
    alias: "p",
    dateColumn: "date",
  });
  const row = db
    .prepare(
      `
    SELECT
      COUNT(*) AS purchaseCount,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pendingCount,
      SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paidCount,
      COUNT(DISTINCT supplier_id) AS uniqueSuppliers
    FROM purchases p
    WHERE ${where} AND p.status != 'cancelled'
  `,
    )
    .get(...params);

  return {
    purchaseCount: row.purchaseCount || 0,
    pendingCount: row.pendingCount || 0,
    paidPercentage: row.purchaseCount
      ? Math.round((row.paidCount / row.purchaseCount) * 100)
      : 0,
    uniqueSuppliers: row.uniqueSuppliers || 0,
  };
}

export function getTopPurchasedProducts({ limit = 5, ...filters } = {}) {
  const { where, params } = getDateFilter({
    ...filters,
    alias: "p",
    dateColumn: "date",
  });
  const stmt = db.prepare(`
    SELECT
      pr.name,
      SUM(pi.quantity) AS gross_qty,
      SUM(COALESCE(pi.return_quantity, 0)) AS return_qty,
      SUM(pi.quantity - COALESCE(pi.return_quantity, 0)) AS qty,
      SUM(
        (COALESCE(NULLIF(pi.price, 0), pi.quantity * pi.rate * (1 - COALESCE(pi.discount, 0) / 100.0)) / NULLIF(pi.quantity, 0))
        * (pi.quantity - COALESCE(pi.return_quantity, 0))
      ) AS revenue
    FROM purchase_items pi
    JOIN purchases p ON pi.purchase_id = p.id
    JOIN products pr ON pi.product_id = pr.id
    WHERE ${where} AND p.status != 'cancelled'
    GROUP BY pr.id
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

export function getPurchasePaymentModeBreakdown(filters = {}) {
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
      SUM(ABS(t.amount)) AS amount,
      COUNT(t.id) AS count
    FROM transactions t
    WHERE ${tWhere}
      AND t.type = 'payment_out'
      AND t.entity_type = 'supplier'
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

  const { where: pWhere, params: pParams } = getDateFilter({
    ...filters,
    alias: "p",
    dateColumn: "date",
  });
  const fallbackRows = db
    .prepare(
      `
    SELECT
      COALESCE(NULLIF(TRIM(p.payment_mode), ''), 'Cash') AS mode,
      SUM(p.paid_amount) AS amount
    FROM purchases p
    WHERE ${pWhere} AND p.status != 'cancelled' AND p.paid_amount > 0
    GROUP BY LOWER(COALESCE(NULLIF(TRIM(p.payment_mode), ''), 'Cash'))
    ORDER BY amount DESC
  `,
    )
    .all(...pParams);

  const total = fallbackRows.reduce((acc, r) => acc + Number(r.amount || 0), 0);
  return fallbackRows.map((row) => ({
    mode: row.mode,
    amount: parseFloat(Number(row.amount || 0).toFixed(2)),
    percentage: total ? Math.round((Number(row.amount || 0) / total) * 100) : 0,
  }));
}

/**
 * Processes a purchase return, updates stock/batches/serials, logs adjustment,
 * and creates a Debit Note transaction that reduces the purchase bill balance.
 */
export function processPurchaseReturn(payload) {
  const { purchaseId, returnItems, note, customTotalAmount, gstAmount } =
    payload;

  const transaction = db.transaction(() => {
    // 1. Get original purchase & supplier info
    const purchase = db
      .prepare(
        `
      SELECT p.*, s.name as supplier_name, s.gst_number as supplier_gstin
      FROM purchases p
      JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.id = ?
    `,
      )
      .get(purchaseId);

    if (!purchase) throw new Error("Purchase bill not found");

    let totalRefundAmount = 0;
    const dnRef = generateReference("DN");

    // 2. Process each returned purchase item
    for (const item of returnItems) {
      const {
        purchase_item_id,
        quantity,
        returnToStock = true,
        price,
        selectedSerials,
      } = item;
      totalRefundAmount += Number(price) || 0;

      const purchaseItem = db
        .prepare(
          `
        SELECT pi.*, p.name as product_name, p.tracking_type
        FROM purchase_items pi
        JOIN products p ON pi.product_id = p.id
        WHERE pi.id = ?
      `,
        )
        .get(purchase_item_id);

      if (!purchaseItem) continue;

      // Increment return_quantity on purchase_items table
      db.prepare(
        `
        UPDATE purchase_items
        SET return_quantity = COALESCE(return_quantity, 0) + ?
        WHERE id = ?
      `,
      ).run(quantity, purchase_item_id);

      const currentProduct = getProductById(purchaseItem.product_id);
      if (!currentProduct) continue;

      const stockQty = convertToStockQuantity(
        quantity,
        purchaseItem.unit,
        currentProduct,
      );

      if (returnToStock) {
        // Deduct stock from master product
        const newQty = Math.max(0, currentProduct.quantity - stockQty);
        updateProductQuantity(purchaseItem.product_id, newQty);

        // Find linked batch if any
        let batchId = null;
        if (
          currentProduct.tracking_type === "batch" ||
          currentProduct.tracking_type === "serial"
        ) {
          const batch = db
            .prepare(
              `
            SELECT id, quantity FROM product_batches
            WHERE purchase_id = ? AND product_id = ?
          `,
            )
            .get(purchaseId, purchaseItem.product_id);

          if (batch) {
            batchId = batch.id;
            const newBatchQty = Math.max(0, batch.quantity - stockQty);
            db.prepare(
              "UPDATE product_batches SET quantity = ? WHERE id = ?",
            ).run(newBatchQty, batch.id);
          }
        }

        // Handle Serials status update if serial tracked
        if (
          currentProduct.tracking_type === "serial" &&
          Array.isArray(selectedSerials) &&
          selectedSerials.length > 0
        ) {
          const updateSerialStmt = db.prepare(
            `UPDATE product_serials SET status = 'returned' WHERE product_id = ? AND serial_number = ? AND status = 'available'`,
          );
          for (const sn of selectedSerials) {
            updateSerialStmt.run(purchaseItem.product_id, sn);
          }
        }

        // Log in stock_adjustments history
        AdjustmentRepo.createAdjustmentLog({
          product_id: purchaseItem.product_id,
          category: "Purchase Return",
          old_quantity: currentProduct.quantity,
          new_quantity: newQty,
          adjustment: -stockQty,
          reason: `Returned to Supplier via Debit Note ${dnRef} (Bill #${purchase.reference_no})`,
          batch_id: batchId,
          serial_id: null,
          adjusted_by: "System-PurchaseReturn",
        });
      }
    }

    // 3. Financial Debit Note Transaction (-finalDebitAmount to reduce purchase total balance)
    const finalDebitAmount =
      customTotalAmount !== undefined
        ? Number(customTotalAmount)
        : totalRefundAmount;

    const returnGstVal = Number(gstAmount) || 0;
    const todayDate = new Date().toISOString().split("T")[0];

    const result = db
      .prepare(
        `
      INSERT INTO transactions (
        reference_no, type, bill_id, bill_type, entity_id, entity_type,
        transaction_date, amount, gst_amount, payment_mode, status, note
      ) VALUES (?, 'debit_note', ?, 'purchase', ?, 'supplier', ?, ?, ?, 'Cash', 'completed', ?)
    `,
      )
      .run(
        dnRef,
        purchaseId,
        purchase.supplier_id,
        todayDate,
        Math.abs(finalDebitAmount),
        returnGstVal,
        note || `Debit Note against Purchase Bill #${purchase.reference_no}`,
      );

    const transactionId = result.lastInsertRowid;

    return {
      success: true,
      dnId: transactionId,
      debitNoteRef: dnRef,
      refundAmount: finalDebitAmount,
      gstAmount: returnGstVal,
      purchaseId: purchaseId,
    };
  });

  return transaction();
}

export function deletePurchase(id) {
  const purchaseId = Number(id);
  const purchase = db
    .prepare("SELECT * FROM purchases WHERE id = ?")
    .get(purchaseId);
  if (!purchase) {
    throw new Error("Purchase not found");
  }

  // 1. Find all batches created for this purchase
  const batches = db
    .prepare(
      "SELECT id, batch_number, product_id, quantity FROM product_batches WHERE purchase_id = ?",
    )
    .all(purchaseId);
  const batchIds = batches.map((b) => b.id);

  // 2. Check if any items from these batches have been sold in sales_items or serials
  if (batchIds.length > 0) {
    const placeholders = batchIds.map(() => "?").join(",");

    // Check sales_items by batch_id
    const soldBatchCount =
      db
        .prepare(
          `SELECT COUNT(*) as count FROM sales_items WHERE batch_id IN (${placeholders})`,
        )
        .get(...batchIds)?.count || 0;

    if (soldBatchCount > 0) {
      throw new Error(
        `Cannot delete Purchase #${purchase.reference_no}: 1 or more items from this purchase have already been sold in Sales invoices.`,
      );
    }

    // Check sales_items by variant_id
    const variantIds = db
      .prepare(
        `SELECT id FROM batch_variants WHERE batch_id IN (${placeholders})`,
      )
      .all(...batchIds)
      .map((v) => v.id);

    if (variantIds.length > 0) {
      const vPlaceholders = variantIds.map(() => "?").join(",");
      const soldVariantCount =
        db
          .prepare(
            `SELECT COUNT(*) as count FROM sales_items WHERE variant_id IN (${vPlaceholders})`,
          )
          .get(...variantIds)?.count || 0;

      if (soldVariantCount > 0) {
        throw new Error(
          `Cannot delete Purchase #${purchase.reference_no}: Variant items from this purchase have already been sold.`,
        );
      }
    }

    // Check serials
    const soldSerialCount =
      db
        .prepare(
          `SELECT COUNT(*) as count FROM product_serials WHERE batch_id IN (${placeholders}) AND status IN ('sold', 'returned', 'defective', 'in_repair')`,
        )
        .get(...batchIds)?.count || 0;

    if (soldSerialCount > 0) {
      throw new Error(
        `Cannot delete Purchase #${purchase.reference_no}: Serial tracked items from this purchase have already been sold or modified.`,
      );
    }
  }

  // 3. Everything is clean! Perform atomic deletion
  const executeDelete = db.transaction(() => {
    // A. Revert stock quantity on products
    const items = db
      .prepare("SELECT * FROM purchase_items WHERE purchase_id = ?")
      .all(purchaseId);
    for (const item of items) {
      const product = getProductById(item.product_id);
      if (product) {
        const baseQty = convertToStockQuantity(
          item.quantity,
          item.unit,
          product,
        );
        updateProductQuantity(item.product_id, -baseQty);
        calculateAveragePurchaseCost(item.product_id);
      }
    }

    // B. Delete batch_variants & product_serials
    if (batchIds.length > 0) {
      const placeholders = batchIds.map(() => "?").join(",");
      db.prepare(
        `DELETE FROM product_serials WHERE batch_id IN (${placeholders})`,
      ).run(...batchIds);
      db.prepare(
        `DELETE FROM batch_variants WHERE batch_id IN (${placeholders})`,
      ).run(...batchIds);
    }

    // C. Delete product_batches
    db.prepare("DELETE FROM product_batches WHERE purchase_id = ?").run(
      purchaseId,
    );

    // D. Delete transactions (financial ledger)
    db.prepare(
      "DELETE FROM transactions WHERE bill_id = ? AND bill_type = 'purchase'",
    ).run(purchaseId);

    // E. Delete purchase_items
    db.prepare("DELETE FROM purchase_items WHERE purchase_id = ?").run(
      purchaseId,
    );

    // F. Delete purchases header
    db.prepare("DELETE FROM purchases WHERE id = ?").run(purchaseId);
  });

  executeDelete();
  return {
    success: true,
    message: `Purchase #${purchase.reference_no} deleted successfully.`,
  };
}
