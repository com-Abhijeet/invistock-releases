"use client";

import { useEffect, useState } from "react";
import {
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  CircularProgress,
} from "@mui/material";
import Grid from "@mui/material/GridLegacy";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import theme from "../../../theme";
import {
  fetchTopSuppliers,
  fetchTopPurchasedProducts,
  fetchPurchasePaymentModeBreakdown,
} from "../../lib/api/purchaseStatsService";
import type { DashboardFilter } from "../../lib/types/inventoryDashboardTypes";
import type {
  TopSupplierStat,
  TopPurchasedProduct,
  PurchasePaymentModeBreakdown,
} from "../../lib/types/purchaseStatsTypes";
import ExpandableChartCard from "../common/ExpandableChartCard";

interface Props {
  filters: DashboardFilter;
}

const currency = (val: number | undefined) =>
  val ? `₹${Number(val).toLocaleString("en-IN", { maximumFractionDigits: 0 })}` : "₹0";

export default function PurchaseTopPerformersGrid({ filters }: Props) {
  const [suppliers, setSuppliers] = useState<TopSupplierStat[]>([]);
  const [products, setProducts] = useState<TopPurchasedProduct[]>([]);
  const [payments, setPayments] = useState<PurchasePaymentModeBreakdown[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      const apiParams: any = {
        filter: filters.filter,
        from: filters.from,
        to: filters.to,
        startDate: filters.from,
        endDate: filters.to,
        start_date: filters.from,
        end_date: filters.to,
      };

      try {
        const [supp, prod, pay] = await Promise.all([
          fetchTopSuppliers(apiParams),
          fetchTopPurchasedProducts(apiParams),
          fetchPurchasePaymentModeBreakdown(apiParams),
        ]);
        setSuppliers(supp?.topByAmount || []);
        setProducts(prod);
        setPayments(pay);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [filters]);

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" p={3}>
        <CircularProgress size={26} />
      </Box>
    );
  }

  return (
    <Box mt={2.5}>
      <Grid container spacing={2.5}>
        {/* Top 5 Purchased Products */}
        <Grid item xs={12} md={4}>
          <ExpandableChartCard
            title="Top 5 Products (Net Purchased)"
            subtitle="Click to expand bar graph & returns"
            height={230}
            expandedChildren={
              <Grid container spacing={3} sx={{ height: "100%" }}>
                <Grid item xs={12} md={7} sx={{ height: "100%" }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={products}
                      margin={{ left: 20, right: 20, top: 10, bottom: 10 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" />
                      <YAxis
                        dataKey="name"
                        type="category"
                        width={140}
                        tick={{ fontSize: 12 }}
                      />
                      <Tooltip formatter={(val: number) => currency(val)} />
                      <Bar
                        dataKey="revenue"
                        name="Net Spend"
                        fill={theme.palette.primary.main}
                        radius={[0, 6, 6, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </Grid>
                <Grid item xs={12} md={5}>
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ fontWeight: 700 }}>Product</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>
                            Net Qty
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>
                            Ret
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>
                            Net Spend
                          </TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {products.map((p, i) => (
                          <TableRow key={i} hover>
                            <TableCell sx={{ fontWeight: 500 }}>
                              {p.name}
                            </TableCell>
                            <TableCell align="right">{p.qty}</TableCell>
                            <TableCell align="right">
                              {p.return_qty || 0}
                            </TableCell>
                            <TableCell align="right" sx={{ fontWeight: 700 }}>
                              {currency(p.revenue)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Grid>
              </Grid>
            }
          >
            <TableContainer sx={{ maxHeight: 225 }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Product</TableCell>
                    <TableCell align="right">Net Qty</TableCell>
                    <TableCell align="right">Ret</TableCell>
                    <TableCell align="right">Net Spend</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {products.map((p, i) => (
                    <TableRow key={i} hover>
                      <TableCell sx={{ fontWeight: 500 }}>{p.name}</TableCell>
                      <TableCell align="right">{p.qty}</TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          color:
                            (p.return_qty ?? 0) > 0
                              ? theme.palette.warning.main
                              : "text.disabled",
                        }}
                      >
                        {p.return_qty || 0}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          color: theme.palette.error.main,
                          fontWeight: 700,
                        }}
                      >
                        {currency(p.revenue)}
                      </TableCell>
                    </TableRow>
                  ))}
                  {products.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} align="center">
                        No data
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </ExpandableChartCard>
        </Grid>

        {/* Top 5 Suppliers */}
        <Grid item xs={12} md={4}>
          <ExpandableChartCard
            title="Top 5 Suppliers (Net Spend)"
            subtitle="Click to expand supplier graph & payables"
            height={230}
            expandedChildren={
              <Grid container spacing={3} sx={{ height: "100%" }}>
                <Grid item xs={12} md={7} sx={{ height: "100%" }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={suppliers}
                      margin={{ left: 20, right: 20, top: 10, bottom: 10 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" />
                      <YAxis
                        dataKey="supplier_name"
                        type="category"
                        width={140}
                        tick={{ fontSize: 12 }}
                      />
                      <Tooltip formatter={(val: number) => currency(val)} />
                      <Bar
                        dataKey="total"
                        name="Net Spend"
                        fill={theme.palette.primary.main}
                        radius={[0, 6, 6, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </Grid>
                <Grid item xs={12} md={5}>
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ fontWeight: 700 }}>
                            Supplier
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>
                            Returns
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>
                            Net Spend
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>
                            Payable
                          </TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {suppliers.map((s, i) => (
                          <TableRow key={i} hover>
                            <TableCell sx={{ fontWeight: 500 }}>
                              {s.supplier_name}
                            </TableCell>
                            <TableCell align="right">
                              {currency(s.returns)}
                            </TableCell>
                            <TableCell align="right" sx={{ fontWeight: 700 }}>
                              {currency(s.total)}
                            </TableCell>
                            <TableCell align="right">
                              {currency(s.balance_payable)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Grid>
              </Grid>
            }
          >
            <TableContainer sx={{ maxHeight: 225 }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Supplier</TableCell>
                    <TableCell align="right">Returns</TableCell>
                    <TableCell align="right">Net Spend</TableCell>
                    <TableCell align="right">Payable</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {suppliers.map((s, i) => (
                    <TableRow key={i} hover>
                      <TableCell sx={{ fontWeight: 500 }}>
                        {s.supplier_name}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          color:
                            (s.returns ?? 0) > 0
                              ? theme.palette.warning.main
                              : "text.disabled",
                        }}
                      >
                        {currency(s.returns)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          color: theme.palette.primary.main,
                          fontWeight: 700,
                        }}
                      >
                        {currency(s.total)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          color:
                            (s.balance_payable ?? 0) > 0
                              ? theme.palette.error.main
                              : "text.secondary",
                        }}
                      >
                        {currency(s.balance_payable)}
                      </TableCell>
                    </TableRow>
                  ))}
                  {suppliers.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} align="center">
                        No data
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </ExpandableChartCard>
        </Grid>

        {/* Payment Modes (Payouts) */}
        <Grid item xs={12} md={4}>
          <ExpandableChartCard
            title="Payment Modes (Paid Out)"
            subtitle="Click to expand payment mode graph"
            height={230}
            expandedChildren={
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={payments}
                  margin={{ left: 10, right: 20, top: 20, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="mode" />
                  <YAxis />
                  <Tooltip formatter={(val: number) => currency(val)} />
                  <Bar
                    dataKey="amount"
                    name="Amount Paid"
                    fill={theme.palette.primary.main}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={60}
                  />
                </BarChart>
              </ResponsiveContainer>
            }
          >
            <TableContainer sx={{ maxHeight: 225 }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Mode</TableCell>
                    <TableCell align="right">Paid Out</TableCell>
                    <TableCell align="right">Share</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {payments.map((p, i) => (
                    <TableRow key={i} hover>
                      <TableCell
                        sx={{ textTransform: "capitalize", fontWeight: 500 }}
                      >
                        {p.mode}
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 600 }}>
                        {currency(p.amount)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ color: theme.palette.text.secondary }}
                      >
                        {p.percentage}%
                      </TableCell>
                    </TableRow>
                  ))}
                  {payments.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={3} align="center">
                        No data
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </ExpandableChartCard>
        </Grid>
      </Grid>
    </Box>
  );
}
