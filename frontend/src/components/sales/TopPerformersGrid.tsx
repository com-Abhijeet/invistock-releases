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
  fetchTopCustomers,
  fetchTopProducts,
  fetchPaymentModeBreakdown,
  fetchCreditSales,
} from "../../lib/api/salesStatsService";
import type {
  DashboardFilter,
  ApiFilterParams,
} from "../../lib/types/inventoryDashboardTypes";
import type {
  TopCustomer,
  TopProduct,
  PaymentModeBreakdown,
} from "../../lib/types/salesStatsTypes";
import ExpandableChartCard from "../common/ExpandableChartCard";

interface Props {
  filters: DashboardFilter;
}

const currency = (val: number | undefined) =>
  val
    ? `₹${Number(val).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
    : "₹0";

export default function TopPerformersGrid({ filters }: Props) {
  const [customers, setCustomers] = useState<TopCustomer[]>([]);
  const [products, setProducts] = useState<TopProduct[]>([]);
  const [payments, setPayments] = useState<PaymentModeBreakdown[]>([]);
  const [creditSales, setCreditSales] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      const apiParams: ApiFilterParams = {
        filter: filters.filter!,
        from: filters.from,
        to: filters.to,
        startDate: filters.from,
        endDate: filters.to,
        query: filters.query,
      };

      try {
        const [cust, prod, pay, credit] = await Promise.all([
          fetchTopCustomers(apiParams),
          fetchTopProducts(apiParams),
          fetchPaymentModeBreakdown(apiParams),
          fetchCreditSales(apiParams),
        ]);
        setCustomers(cust);
        setProducts(prod);
        setPayments(pay);
        setCreditSales(credit);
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
        {/* Top 5 Products */}
        <Grid item xs={12} md={4}>
          <ExpandableChartCard
            title="Top 5 Products (Net Sold)"
            subtitle="Click to view chart & return breakdown"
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
                        name="Net Revenue"
                        fill={theme.palette.success.main}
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
                            Product
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>
                            Net Qty
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>
                            Ret
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>
                            Net Revenue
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
                            <TableCell
                              align="right"
                              sx={{
                                color: theme.palette.success.main,
                                fontWeight: 700,
                              }}
                            >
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
                    <TableCell align="right">Revenue</TableCell>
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
                              ? theme.palette.error.main
                              : "text.disabled",
                        }}
                      >
                        {p.return_qty || 0}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          color: theme.palette.success.main,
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

        {/* Top 5 Customers */}
        <Grid item xs={12} md={4}>
          <ExpandableChartCard
            title="Top 5 Customers (Net Sales)"
            subtitle="Click to expand customer graph & dues"
            height={230}
            expandedChildren={
              <Grid container spacing={3} sx={{ height: "100%" }}>
                <Grid item xs={12} md={7} sx={{ height: "100%" }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={customers}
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
                        dataKey="sales"
                        name="Net Sales"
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
                            Customer
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>
                            Returns
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>
                            Net Sales
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>
                            Due
                          </TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {customers.map((c, i) => (
                          <TableRow key={i} hover>
                            <TableCell sx={{ fontWeight: 500 }}>
                              {c.name}
                            </TableCell>
                            <TableCell align="right">
                              {currency(c.returns)}
                            </TableCell>
                            <TableCell align="right" sx={{ fontWeight: 700 }}>
                              {currency(c.sales)}
                            </TableCell>
                            <TableCell align="right">
                              {currency(c.balance_due)}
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
                    <TableCell>Customer</TableCell>
                    <TableCell align="right">Returns</TableCell>
                    <TableCell align="right">Net Sales</TableCell>
                    <TableCell align="right">Due</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {customers.map((c, i) => (
                    <TableRow key={i} hover>
                      <TableCell sx={{ fontWeight: 500 }}>{c.name}</TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          color:
                            (c.returns ?? 0) > 0
                              ? theme.palette.error.main
                              : "text.disabled",
                        }}
                      >
                        {currency(c.returns)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          color: theme.palette.primary.main,
                          fontWeight: 700,
                        }}
                      >
                        {currency(c.sales)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          color:
                            (c.balance_due ?? 0) > 0
                              ? theme.palette.warning.main
                              : "text.secondary",
                        }}
                      >
                        {currency(c.balance_due)}
                      </TableCell>
                    </TableRow>
                  ))}
                  {customers.length === 0 && (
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

        {/* Payment Modes & Reconciled Credit */}
        <Grid item xs={12} md={4}>
          <ExpandableChartCard
            title="Payment Modes (Received)"
            subtitle={`Credit Outstanding: ${currency(creditSales)}`}
            badge={`Due: ${currency(creditSales)}`}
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
                    name="Amount Received"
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
                    <TableCell align="right">Received</TableCell>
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
