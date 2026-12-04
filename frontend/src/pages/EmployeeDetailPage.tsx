"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Box,
  Typography,
  Card,
  CardContent,
  Stack,
  Chip,
  Button,
  TextField,
  MenuItem,
  Divider,
  Paper,
  alpha,
  useTheme,
} from "@mui/material";
import {
  Phone,
  Briefcase,
  TrendingUp,
  Percent,
  Filter,
  Receipt,
} from "lucide-react";
import DashboardHeader from "../components/DashboardHeader";
import DataTable from "../components/DataTable";

import { api } from "../lib/api/api";
import toast from "react-hot-toast";

interface Employee {
  id: number;
  name: string;
  phone: string;
  role: string;
  commission_rate: number;
  is_active: number;
}

interface EmployeeSale {
  id: number;
  sale_id: number;
  sale_amount: number;
  commission_amount: number;
  created_at: string;
  sales_reference_no?: string;
}

const getTodayLocalISO = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

export default function EmployeeDetailPage() {
  const theme = useTheme();
  const { id } = useParams();
  const navigate = useNavigate();
  const [employee, setEmployee] = useState<Employee | null>(null);

  const [sales, setSales] = useState<EmployeeSale[]>([]);
  const [loading, setLoading] = useState(true);
  const [salesLoading, setSalesLoading] = useState(false);

  // Filter State — defaults to current Month
  const [filterType, setFilterType] = useState<"month" | "date" | "all">("month");
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [specificDate, setSpecificDate] = useState(getTodayLocalISO);

  // Pagination state
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);

  const years = Array.from(
    { length: 6 },
    (_, i) => new Date().getFullYear() - i,
  );
  const months = [
    { value: 1, label: "January" },
    { value: 2, label: "February" },
    { value: 3, label: "March" },
    { value: 4, label: "April" },
    { value: 5, label: "May" },
    { value: 6, label: "June" },
    { value: 7, label: "July" },
    { value: 8, label: "August" },
    { value: 9, label: "September" },
    { value: 10, label: "October" },
    { value: 11, label: "November" },
    { value: 12, label: "December" },
  ];

  // 1. Initial Load (Employee Details)
  useEffect(() => {
    const fetchEmployee = async () => {
      try {
        const empRes = await api.get(`/api/employees/${id}`);
        if (empRes.data.success) {
          setEmployee(empRes.data.data);
        }
      } catch {
        toast.error("Failed to load employee details");
      } finally {
        setLoading(false);
      }
    };
    if (id) fetchEmployee();
  }, [id]);

  // 2. Fetch Sales Logic (Server-Side Filtering)
  const fetchSales = async () => {
    if (!id) return;
    setSalesLoading(true);

    try {
      const params: any = {};

      if (filterType === "month") {
        const start = new Date(selectedYear, selectedMonth - 1, 1);
        const end = new Date(selectedYear, selectedMonth, 0);

        const formatDate = (d: Date) => {
          const year = d.getFullYear();
          const month = String(d.getMonth() + 1).padStart(2, "0");
          const day = String(d.getDate()).padStart(2, "0");
          return `${year}-${month}-${day}`;
        };

        params.startDate = formatDate(start);
        params.endDate = formatDate(end);
      } else if (filterType === "date" && specificDate) {
        params.startDate = specificDate;
        params.endDate = specificDate;
      }

      const salesRes = await api.get(`/api/employee-sales/employee/${id}`, {
        params,
      });

      if (salesRes.data.success) {
        setSales(salesRes.data.data);
        setPage(0);
      }
    } catch (error) {
      console.error("Error fetching sales:", error);
      toast.error("Failed to load sales history");
    } finally {
      setSalesLoading(false);
    }
  };

  useEffect(() => {
    fetchSales();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, filterType, selectedMonth, selectedYear, specificDate]);

  const columns = [
    {
      key: "created_at",
      label: "Date",
      format: (val: string) => new Date(val).toLocaleDateString("en-IN"),
    },
    {
      key: "sales_reference_no",
      label: "Sale Ref",
      format: (val: string, row: any) => (
        <Chip
          label={val || `#${row.sale_id}`}
          size="small"
          variant="outlined"
          onClick={() => navigate(`/billing/view/${row.sale_id}`)}
          sx={{
            cursor: "pointer",
            fontWeight: 700,
            minWidth: 80,
            borderRadius: "8px",
          }}
        />
      ),
    },
    {
      key: "sale_amount",
      label: "Sale Amount",
      align: "right" as const,
      format: (val: number) => (
        <Typography variant="body2" fontWeight={600}>
          ₹{Number(val || 0).toLocaleString("en-IN")}
        </Typography>
      ),
    },
    {
      key: "commission_amount",
      label: "Commission",
      align: "right" as const,
      format: (val: number) => (
        <Typography variant="body2" fontWeight={700} color="success.main">
          ₹{Number(val || 0).toLocaleString("en-IN")}
        </Typography>
      ),
    },
  ];

  const totalSales = useMemo(
    () => sales.reduce((sum, s) => sum + Number(s.sale_amount || 0), 0),
    [sales],
  );
  const totalCommission = useMemo(
    () => sales.reduce((sum, s) => sum + Number(s.commission_amount || 0), 0),
    [sales],
  );

  const paginatedSales = useMemo(
    () => sales.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
    [sales, page, rowsPerPage],
  );

  const selectedMonthLabel =
    months.find((m) => m.value === selectedMonth)?.label || "";

  if (!employee && !loading) {
    return (
      <Box sx={{ p: 4, textAlign: "center", maxWidth: 1400, margin: "0 auto" }}>
        <Typography color="error" fontWeight={600}>
          Employee not found
        </Typography>
        <Button
          variant="outlined"
          onClick={() => navigate("/employees")}
          sx={{ mt: 2, borderRadius: "10px", textTransform: "none" }}
        >
          Back to Employees
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3, maxWidth: 1400, margin: "0 auto" }}>
      <DashboardHeader
        title={employee?.name || "Employee Commission"}
        showDateFilters={false}
        onRefresh={fetchSales}
        actions={
          <Paper
            elevation={0}
            sx={{
              px: 1.5,
              py: 0.5,
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              borderRadius: "12px",
              border: `1px solid ${theme.palette.divider}`,
              bgcolor: theme.palette.background.paper,
              gap: 1.5,
            }}
          >
            <Stack direction="row" alignItems="center" spacing={0.75}>
              <Filter size={15} color={theme.palette.text.secondary} />
              <Typography
                variant="caption"
                fontWeight={800}
                color="text.secondary"
                sx={{ textTransform: "uppercase", letterSpacing: "0.04em" }}
              >
                Period
              </Typography>
            </Stack>

            <TextField
              select
              variant="standard"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as any)}
              InputProps={{ disableUnderline: true }}
              sx={{
                minWidth: 96,
                "& .MuiSelect-select": { fontWeight: 700, fontSize: "0.85rem" },
              }}
            >
              <MenuItem value="month">Month</MenuItem>
              <MenuItem value="date">Date</MenuItem>
              <MenuItem value="all">All Time</MenuItem>
            </TextField>

            {filterType !== "all" && (
              <Divider orientation="vertical" flexItem sx={{ height: 20, my: "auto" }} />
            )}

            {filterType === "month" && (
              <Stack direction="row" spacing={1}>
                <TextField
                  select
                  variant="standard"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  InputProps={{ disableUnderline: true }}
                  sx={{
                    minWidth: 105,
                    "& .MuiSelect-select": { fontWeight: 600, fontSize: "0.85rem" },
                  }}
                >
                  {months.map((m) => (
                    <MenuItem key={m.value} value={m.value}>
                      {m.label}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  select
                  variant="standard"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  InputProps={{ disableUnderline: true }}
                  sx={{
                    minWidth: 68,
                    "& .MuiSelect-select": { fontWeight: 600, fontSize: "0.85rem" },
                  }}
                >
                  {years.map((y) => (
                    <MenuItem key={y} value={y}>
                      {y}
                    </MenuItem>
                  ))}
                </TextField>
              </Stack>
            )}

            {filterType === "date" && (
              <TextField
                type="date"
                variant="standard"
                value={specificDate}
                onChange={(e) => setSpecificDate(e.target.value)}
                InputProps={{ disableUnderline: true }}
                sx={{
                  minWidth: 132,
                  "& input": { fontWeight: 600, fontSize: "0.85rem" },
                }}
              />
            )}

            <Chip
              label={`${sales.length} bills`}
              size="small"
              sx={{
                borderRadius: "8px",
                fontWeight: 700,
                fontSize: "0.75rem",
                bgcolor: alpha(theme.palette.primary.main, 0.08),
                color: "primary.main",
              }}
            />
          </Paper>
        }
      />

      {/* Profile & Performance Summary Grid */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1fr 1.15fr 1.15fr" },
          gap: 2.5,
          mb: 3,
        }}
      >
        {/* Profile Card */}
        <Card
          elevation={0}
          sx={{
            border: `1px solid ${theme.palette.divider}`,
            borderRadius: 3,
            bgcolor: theme.palette.background.paper,
          }}
        >
          <CardContent sx={{ p: 2.5 }}>
            <Stack spacing={2}>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography
                  variant="caption"
                  color="text.secondary"
                  fontWeight={800}
                  sx={{ textTransform: "uppercase", letterSpacing: "0.06em" }}
                >
                  Employee Profile
                </Typography>
                <Chip
                  label={employee?.is_active ? "Active" : "Inactive"}
                  size="small"
                  color={employee?.is_active ? "success" : "default"}
                  sx={{ fontWeight: 700, height: 22 }}
                />
              </Stack>

              <Stack spacing={1.5}>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Box
                    sx={{
                      p: 1,
                      borderRadius: 2,
                      bgcolor: alpha(theme.palette.primary.main, 0.08),
                      color: theme.palette.primary.main,
                      display: "flex",
                    }}
                  >
                    <Phone size={16} />
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      Phone
                    </Typography>
                    <Typography variant="body2" fontWeight={700}>
                      {employee?.phone || "N/A"}
                    </Typography>
                  </Box>
                </Stack>

                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Box
                    sx={{
                      p: 1,
                      borderRadius: 2,
                      bgcolor: alpha(theme.palette.info.main, 0.08),
                      color: theme.palette.info.main,
                      display: "flex",
                    }}
                  >
                    <Briefcase size={16} />
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      Role
                    </Typography>
                    <Typography
                      variant="body2"
                      fontWeight={700}
                      sx={{ textTransform: "capitalize" }}
                    >
                      {employee?.role || "Staff"}
                    </Typography>
                  </Box>
                </Stack>

                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Box
                    sx={{
                      p: 1,
                      borderRadius: 2,
                      bgcolor: alpha(theme.palette.secondary.main, 0.12),
                      color: theme.palette.warning.dark,
                      display: "flex",
                    }}
                  >
                    <Percent size={16} />
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      Commission Rate
                    </Typography>
                    <Typography variant="body2" fontWeight={700}>
                      {employee?.commission_rate ?? 0}%
                    </Typography>
                  </Box>
                </Stack>
              </Stack>
            </Stack>
          </CardContent>
        </Card>

        {/* Total Sales Generated Card */}
        <Card
          elevation={0}
          sx={{
            bgcolor: alpha(theme.palette.primary.main, 0.04),
            border: `1px solid ${alpha(theme.palette.primary.main, 0.18)}`,
            borderRadius: 3,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <CardContent sx={{ p: 2.5, height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography
                variant="caption"
                color="text.secondary"
                fontWeight={800}
                sx={{ textTransform: "uppercase", letterSpacing: "0.06em" }}
              >
                Total Sales Generated
              </Typography>
              <Box
                sx={{
                  width: 36,
                  height: 36,
                  borderRadius: 2,
                  bgcolor: alpha(theme.palette.primary.main, 0.12),
                  color: theme.palette.primary.main,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <TrendingUp size={18} />
              </Box>
            </Stack>

            <Typography
              fontWeight={800}
              color="text.primary"
              sx={{
                fontSize: "clamp(1.5rem, 2.4vw, 2.25rem)",
                letterSpacing: "-0.5px",
                my: 1.5,
                wordBreak: "break-word",
              }}
            >
              ₹{totalSales.toLocaleString("en-IN")}
            </Typography>

            <Stack direction="row" alignItems="center" spacing={0.75}>
              <Receipt size={14} color={theme.palette.primary.main} />
              <Typography variant="caption" fontWeight={600} color="text.secondary">
                {filterType === "all"
                  ? "Lifetime Total"
                  : filterType === "month"
                    ? `${selectedMonthLabel} ${selectedYear}`
                    : specificDate}{" "}
                · {sales.length} invoices
              </Typography>
            </Stack>
          </CardContent>
        </Card>

        {/* Total Commission Earned Card */}
        <Card
          elevation={0}
          sx={{
            bgcolor: alpha(theme.palette.success.main, 0.04),
            border: `1px solid ${alpha(theme.palette.success.main, 0.2)}`,
            borderRadius: 3,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <CardContent sx={{ p: 2.5, height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography
                variant="caption"
                color="text.secondary"
                fontWeight={800}
                sx={{ textTransform: "uppercase", letterSpacing: "0.06em" }}
              >
                Total Commission Earned
              </Typography>
              <Box
                sx={{
                  width: 36,
                  height: 36,
                  borderRadius: 2,
                  bgcolor: alpha(theme.palette.success.main, 0.14),
                  color: theme.palette.success.main,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Percent size={18} />
              </Box>
            </Stack>

            <Typography
              fontWeight={800}
              color="success.main"
              sx={{
                fontSize: "clamp(1.5rem, 2.4vw, 2.25rem)",
                letterSpacing: "-0.5px",
                my: 1.5,
                wordBreak: "break-word",
              }}
            >
              ₹{totalCommission.toLocaleString("en-IN")}
            </Typography>

            <Typography variant="caption" fontWeight={600} color="success.dark">
              Calculated at {employee?.commission_rate ?? 0}% commission rate
            </Typography>
          </CardContent>
        </Card>
      </Box>

      {/* Sales Table */}
      <Paper
        elevation={0}
        sx={{
          borderRadius: 3,
          overflow: "hidden",
          border: `1px solid ${theme.palette.divider}`,
        }}
      >
        <DataTable
          rows={paginatedSales}
          columns={columns}
          actions={[]}
          loading={salesLoading}
          total={sales.length}
          page={page}
          rowsPerPage={rowsPerPage}
          onPageChange={(newPage) => setPage(newPage)}
          onRowsPerPageChange={(newLimit) => {
            setRowsPerPage(newLimit);
            setPage(0);
          }}
        />
      </Paper>
    </Box>
  );
}
