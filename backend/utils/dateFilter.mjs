/**
 * Generates SQL date filter clauses and parameters from frontend filters.
 * Normalizes `from`/`startDate`/`start_date` and `to`/`endDate`/`end_date`,
 * and supports custom date columns (`created_at`, `date`, `transaction_date`).
 *
 * @param {object} options - The filter options from the frontend.
 * @param {string} [options.filter] - The filter type ('today', 'month', 'year', 'custom', 'all').
 * @param {string} [options.from] - Start date (ISO YYYY-MM-DD).
 * @param {string} [options.to] - End date (ISO YYYY-MM-DD).
 * @param {string} [options.startDate] - Alias for start date.
 * @param {string} [options.endDate] - Alias for end date.
 * @param {string} [options.start_date] - Alias for start date.
 * @param {string} [options.end_date] - Alias for end date.
 * @param {string|number} [options.year] - Optional year for year filter.
 * @param {string} [options.alias=""] - Optional SQL table alias.
 * @param {string} [options.dateColumn="created_at"] - Column to filter on.
 * @returns {{where: string, params: Array<any>, fromDate: string|null, toDate: string|null}}
 */
export function getDateFilter(options = {}) {
  const {
    filter,
    from,
    to,
    startDate,
    endDate,
    start_date,
    end_date,
    year,
    alias = "",
    dateColumn = "created_at",
  } = options;

  const prefix = alias ? `${alias}.` : "";
  const col = `${prefix}${dateColumn}`;
  const resolvedFrom = (from || startDate || start_date || "").toString().trim() || null;
  const resolvedTo = (to || endDate || end_date || "").toString().trim() || null;

  let where = "1=1";
  const params = [];

  if (filter === "all") {
    return { where: "1=1", params: [], fromDate: null, toDate: null };
  }

  if (filter === "today") {
    where = `date(${col}) = date('now', 'localtime')`;
  } else if (resolvedFrom && resolvedTo) {
    where = `date(${col}) BETWEEN date(?) AND date(?)`;
    params.push(resolvedFrom, resolvedTo);
  } else if (filter === "month") {
    where = `strftime('%Y-%m', ${col}) = strftime('%Y-%m', 'now', 'localtime')`;
  } else if (filter === "year") {
    if (year) {
      where = `strftime('%Y', ${col}) = ?`;
      params.push(String(year));
    } else {
      where = `strftime('%Y', ${col}) = strftime('%Y', 'now', 'localtime')`;
    }
  }

  return { where, params, fromDate: resolvedFrom, toDate: resolvedTo };
}
