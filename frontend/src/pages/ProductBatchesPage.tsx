"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Box,
  Typography,
  Paper,
  CircularProgress,
  Chip,
  Button,
  Card,
  CardContent,
  CardActions,
  IconButton,
  Stack,
  Collapse,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Divider,
  Tooltip,
  ToggleButton,
  ToggleButtonGroup,
  alpha,
  useTheme,
} from "@mui/material";
import Grid from "@mui/material/GridLegacy";
import {
  ChevronDown,
  ChevronUp,
  Printer,
  Calendar,
  AlertCircle,
  Hash,
  PackageOpen,
  Plus,
  MapPin,
  Barcode,
  Factory,
  ShieldAlert,
  Edit,
  Layers,
  Tag,
  LayoutGrid,
  Table as TableIcon,
} from "lucide-react";
import toast from "react-hot-toast";

import { fetchProductHistory } from "../lib/api/productService";
import { getProductBatches } from "../lib/api/batchService";
import DashboardHeader from "../components/DashboardHeader";
import DataTable from "../components/DataTable";
import type { Column, Action } from "../lib/types/DataTableTypes";
import LabelPrintDialog from "../components/LabelPrintModal";
import AssignBatchModal from "../components/batch/AssignBatchModal";
import CreateBatchModal from "../components/batch/CreateBatchModal";
import AddSerialsModal from "../components/batch/AddSerialsModal";
import { Product } from "../lib/types/product";

// Types mapping to SQL Schema
interface BatchGroup {
  batch_id: number;
  batch_uid?: string;
  batch_number: string;
  barcode?: string;
  expiry_date?: string;
  mfg_date?: string;
  mrp?: number;
  margin?: number;
  mop?: number;
  mfw_price?: string;
  quantity: number;
  location?: string;
  is_active?: number | boolean;
  serials: SerialEntry[];
}

interface SerialEntry {
  id: number;
  serial_number: string;
  status: string; // 'available', 'sold', 'returned', 'defective', 'in_repair', 'adjusted_out'
}

export default function ProductBatchesPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const theme = useTheme();
  const [loading, setLoading] = useState(true);
  const [product, setProduct] = useState<Product | null>(null);
  const [batchGroups, setBatchGroups] = useState<BatchGroup[]>([]);
  const [totalTracked, setTotalTracked] = useState(0);

  // UI State
  const [viewMode, setViewMode] = useState<"card" | "table">(() => {
    try {
      const saved = localStorage.getItem("kosh_batches_view_mode");
      return saved === "table" ? "table" : "card";
    } catch {
      return "card";
    }
  });
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(15);

  const [expandedBatch, setExpandedBatch] = useState<number | null>(null);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [createBatchModalOpen, setCreateBatchModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<BatchGroup | null>(null);
  const [addSerialsModal, setAddSerialsModal] = useState<{
    open: boolean;
    batchId: number;
    batchNumber: string;
  }>({ open: false, batchId: 0, batchNumber: "" });

  const handleViewModeChange = (
    _event: React.MouseEvent<HTMLElement>,
    nextMode: "card" | "table" | null,
  ) => {
    if (!nextMode) return;
    setViewMode(nextMode);
    try {
      localStorage.setItem("kosh_batches_view_mode", nextMode);
    } catch {}
  };

  useEffect(() => {
    loadData();
  }, [id]);

  const loadData = async () => {
    if (!id) return;
    setLoading(true);
    try {
      // 1. Fetch Product Info
      const historyData = await fetchProductHistory(Number(id));
      const prod = historyData.productDetails;
      setProduct(prod);

      if (prod.tracking_type === "none" || !prod.tracking_type) {
        setLoading(false);
        return;
      }

      // 2. Fetch Stock Data
      const rawData = await getProductBatches(
        Number(id),
        prod.tracking_type as "batch" | "serial",
      );

      // 3. Process Data into Groups
      const groups: Record<string, BatchGroup> = {};
      let calculatedTracked = 0;

      if (prod.tracking_type === "serial") {
        rawData.forEach((item: any) => {
          const bId = item.batch_id || 0;
          if (!groups[bId]) {
            groups[bId] = {
              batch_id: bId,
              batch_uid: item.batch_uid,
              batch_number: item.batch_number || "Unknown Batch",
              barcode: item.barcode,
              expiry_date: item.expiry_date,
              mfg_date: item.mfg_date,
              mrp: item.mrp,
              margin: item.margin,
              mop: item.mop,
              mfw_price: item.mfw_price,
              location: item.location,
              is_active: item.is_active,
              quantity: 0,
              serials: [],
            };
          }

          const currentStatus = item.status || "available";
          groups[bId].serials.push({
            id: item.id,
            serial_number: item.serial_number,
            status: currentStatus,
          });

          if (currentStatus === "available") {
            groups[bId].quantity += 1;
            calculatedTracked += 1;
          }
        });
      } else {
        rawData.forEach((item: any) => {
          groups[item.id] = {
            batch_id: item.id,
            batch_uid: item.batch_uid,
            batch_number: item.batch_number,
            barcode: item.barcode,
            expiry_date: item.expiry_date,
            mfg_date: item.mfg_date,
            mrp: item.mrp,
            margin: item.margin,
            mop: item.mop,
            mfw_price: item.mfw_price,
            location: item.location,
            is_active: item.is_active,
            quantity: item.quantity,
            serials: [],
          };
          calculatedTracked += item.quantity || 0;
        });
      }

      setTotalTracked(calculatedTracked);
      setBatchGroups(Object.values(groups));
    } catch (error) {
      console.error(error);
      toast.error("Failed to load batch data");
    } finally {
      setLoading(false);
    }
  };

  const toggleExpand = (batchId: number) => {
    setExpandedBatch(expandedBatch === batchId ? null : batchId);
  };

  const untrackedQuantity = (product?.quantity || 0) - totalTracked;

  const filteredBatches = useMemo(() => {
    return batchGroups.filter((b) => {
      if (search.trim()) {
        const term = search.toLowerCase().trim();
        const matchesNo = b.batch_number?.toLowerCase().includes(term);
        const matchesUid = b.batch_uid?.toLowerCase().includes(term);
        const matchesBarcode = b.barcode?.toLowerCase().includes(term);
        const matchesLoc = b.location?.toLowerCase().includes(term);
        if (!matchesNo && !matchesUid && !matchesBarcode && !matchesLoc) {
          return false;
        }
      }
      return true;
    });
  }, [batchGroups, search]);

  const paginatedBatches = useMemo(
    () =>
      filteredBatches.slice(
        page * rowsPerPage,
        page * rowsPerPage + rowsPerPage,
      ),
    [filteredBatches, page, rowsPerPage],
  );

  const tableColumns: Column[] = [
    {
      key: "batch_number",
      label: "Batch No",
      format: (val: string, row: BatchGroup) => (
        <Box>
          <Typography variant="body2" fontWeight={700} color="primary.main">
            {val}
          </Typography>
          {row.batch_uid && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontFamily: "monospace", display: "block" }}
            >
              UID: {row.batch_uid}
            </Typography>
          )}
        </Box>
      ),
    },
    {
      key: "quantity",
      label: "Stock Qty",
      align: "center",
      format: (val: number) => (
        <Chip
          label={
            product?.tracking_type === "serial"
              ? `${val} Available`
              : `${val} Units`
          }
          color={val > 0 ? "success" : "default"}
          size="small"
          sx={{ fontWeight: 700 }}
        />
      ),
    },
    {
      key: "mrp",
      label: "MRP (₹)",
      align: "right",
      format: (val: number) => `₹${Number(val || 0).toFixed(2)}`,
    },
    {
      key: "mop",
      label: "MOP (₹)",
      align: "right",
      format: (val: number) => (
        <Typography variant="body2" fontWeight={700}>
          ₹{Number(val || 0).toFixed(2)}
        </Typography>
      ),
    },
    {
      key: "margin",
      label: "Margin",
      align: "right",
      format: (val: number) => (val != null ? `${val}%` : "--"),
    },
    {
      key: "location",
      label: "Location",
      format: (val: string) => val || "--",
    },
    {
      key: "expiry_date",
      label: "Expiry",
      format: (val: string) =>
        val ? new Date(val).toLocaleDateString() : "--",
    },
    {
      key: "barcode",
      label: "Barcode",
      format: (val: string) => (
        <Typography
          variant="caption"
          fontFamily={val ? "monospace" : "inherit"}
          fontWeight={700}
        >
          {val || "--"}
        </Typography>
      ),
    },
  ];

  const tableActions: Action[] = [
    {
      icon: <Tag size={16} />,
      label: "View Variants",
      onClick: (row: BatchGroup) =>
        navigate(`/products/${id}/variants?batchId=${row.batch_id}`),
    },
    ...(product?.tracking_type === "serial"
      ? [
          {
            icon: <Plus size={16} />,
            label: "Add Serials",
            onClick: (row: BatchGroup) =>
              setAddSerialsModal({
                open: true,
                batchId: row.batch_id,
                batchNumber: row.batch_number,
              }),
          },
        ]
      : []),
    {
      icon: <Edit size={16} />,
      label: "Edit Batch",
      onClick: (row: BatchGroup) => {
        setEditingBatch(row);
        setCreateBatchModalOpen(true);
      },
    },
    {
      icon: <Printer size={16} />,
      label: "Print Labels",
      onClick: () => setPrintModalOpen(true),
    },
  ];

  // Helper for Serial Status Colors
  const getSerialStatusColor = (status: string) => {
    switch (status) {
      case "available":
        return "success";
      case "sold":
        return "default";
      case "returned":
        return "warning";
      case "defective":
        return "error";
      case "in_repair":
        return "info";
      case "adjusted_out":
        return "error";
      default:
        return "default";
    }
  };

  if (loading) {
    return (
      <Box
        display="flex"
        justifyContent="center"
        height="50vh"
        alignItems="center"
      >
        <CircularProgress />
      </Box>
    );
  }

  if (!product) return <Typography p={4}>Product not found</Typography>;

  return (
    <Box sx={{ p: 3, maxWidth: 1400, margin: "0 auto" }}>
      <DashboardHeader
        title={`Inventory: ${product.name}`}
        showSearch={true}
        showDateFilters={false}
        onSearch={(q) => {
          setSearch(q);
          setPage(0);
        }}
        onRefresh={loadData}
        actions={
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
            {product.tracking_type !== "none" && (
              <>
                <ToggleButtonGroup
                  value={viewMode}
                  exclusive
                  onChange={handleViewModeChange}
                  size="small"
                  aria-label="Batches View Mode"
                  sx={{
                    height: 36,
                    "& .MuiToggleButton-root": {
                      textTransform: "none",
                      fontWeight: 600,
                      fontSize: "0.78rem",
                      px: 1.25,
                      gap: 0.6,
                      borderRadius: "10px",
                    },
                  }}
                >
                  <ToggleButton value="card" aria-label="Card View">
                    <LayoutGrid size={15} />
                    Cards
                  </ToggleButton>
                  <ToggleButton value="table" aria-label="Table View">
                    <TableIcon size={15} />
                    Table
                  </ToggleButton>
                </ToggleButtonGroup>

                <Button
                  variant="contained"
                  color="primary"
                  startIcon={<Plus size={18} />}
                  onClick={() => {
                    setEditingBatch(null);
                    setCreateBatchModalOpen(true);
                  }}
                  sx={{ borderRadius: "12px", textTransform: "none", fontWeight: 700 }}
                >
                  Manual Stock Entry
                </Button>
              </>
            )}
            <Button
              variant="outlined"
              color="secondary"
              startIcon={<Layers size={18} />}
              onClick={() => navigate(`/products/${id}/variants`)}
              sx={{ borderRadius: "12px", textTransform: "none", fontWeight: 600 }}
            >
              Search All Variants
            </Button>
            <Button
              variant="outlined"
              startIcon={<Printer size={18} />}
              onClick={() => setPrintModalOpen(true)}
              sx={{ borderRadius: "12px", textTransform: "none", fontWeight: 600 }}
            >
              Print Labels
            </Button>
          </Stack>
        }
      />

      {product.tracking_type === "none" ? (
        <Paper
          elevation={0}
          sx={{
            p: 4,
            textAlign: "center",
            borderRadius: 3,
            border: `1px solid ${theme.palette.divider}`,
          }}
        >
          <AlertCircle size={48} className="text-gray-400 mx-auto mb-2" />
          <Typography variant="h6" color="text.secondary" gutterBottom>
            This product is not tracked by Batch or Serial.
          </Typography>
          <Typography
            variant="h4"
            fontWeight={700}
            color="primary"
            sx={{ my: 2 }}
          >
            {product.quantity} Units in Stock
          </Typography>
          <Button
            variant="outlined"
            sx={{ mt: 2, borderRadius: "10px", textTransform: "none", fontWeight: 600 }}
            onClick={() => navigate(`/products/${id}`)}
          >
            View Details
          </Button>
        </Paper>
      ) : (
        <>

          {/* Untracked Stock Notice in Table View */}
          {viewMode === "table" && untrackedQuantity !== 0 && (
            <Paper
              elevation={0}
              sx={{
                p: 2,
                mb: 2.5,
                borderRadius: 3,
                border: `1px solid ${theme.palette.warning.light}`,
                bgcolor: alpha(theme.palette.warning.main, 0.06),
              }}
            >
              <Stack
                direction={{ xs: "column", sm: "row" }}
                alignItems={{ xs: "flex-start", sm: "center" }}
                justifyContent="space-between"
                gap={1.5}
              >
                <Stack direction="row" alignItems="center" spacing={1.25}>
                  <PackageOpen size={18} color={theme.palette.warning.dark} />
                  <Box>
                    <Typography variant="subtitle2" fontWeight={700} color="text.primary">
                      Untracked General Inventory: {untrackedQuantity} Units
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {untrackedQuantity > 0
                        ? "Recorded in master inventory but not assigned to a specific batch or serial."
                        : "Warning: Tracked stock exceeds master inventory count."}
                    </Typography>
                  </Box>
                </Stack>
                {untrackedQuantity > 0 && (
                  <Button
                    size="small"
                    variant="contained"
                    color="warning"
                    startIcon={<Plus size={15} />}
                    onClick={() => setAssignModalOpen(true)}
                    sx={{ borderRadius: "10px", textTransform: "none", fontWeight: 700, boxShadow: 0 }}
                  >
                    Assign to Batch
                  </Button>
                )}
              </Stack>
            </Paper>
          )}

          {viewMode === "table" ? (
            <Paper
              elevation={0}
              sx={{
                borderRadius: 3,
                overflow: "hidden",
                border: `1px solid ${theme.palette.divider}`,
              }}
            >
              <DataTable
                rows={paginatedBatches}
                columns={tableColumns}
                actions={tableActions}
                loading={loading}
                total={filteredBatches.length}
                page={page}
                rowsPerPage={rowsPerPage}
                onPageChange={(newPage) => setPage(newPage)}
                onRowsPerPageChange={(newLimit) => {
                  setRowsPerPage(newLimit);
                  setPage(0);
                }}
              />
            </Paper>
          ) : (
            <Grid container spacing={3}>
              {/* General / Unassigned Stock Card */}
              {untrackedQuantity !== 0 && (
                <Grid item xs={12} md={6} lg={4}>
                  <Card
                    variant="outlined"
                    sx={{
                      borderRadius: 3,
                      borderColor: "warning.light",
                      bgcolor: alpha(theme.palette.warning.main, 0.06),
                      height: "100%",
                    }}
                  >
                    <CardContent>
                      <Stack
                        direction="row"
                        justifyContent="space-between"
                        alignItems="flex-start"
                        mb={2}
                      >
                        <Box>
                          <Typography
                            variant="caption"
                            color="warning.dark"
                            fontWeight={700}
                            sx={{ display: "flex", alignItems: "center", gap: 0.5 }}
                          >
                            <PackageOpen size={14} /> UNTRACKED STOCK
                          </Typography>
                          <Typography
                            variant="h6"
                            fontWeight={700}
                            color="text.primary"
                          >
                            General Inventory
                          </Typography>
                        </Box>
                        <Chip
                          label={`${untrackedQuantity} Units`}
                          color={untrackedQuantity > 0 ? "warning" : "error"}
                          size="small"
                          sx={{ fontWeight: 700 }}
                        />
                      </Stack>
                      <Divider sx={{ my: 1.5, borderColor: "warning.light" }} />
                      <Typography variant="body2" color="text.secondary" paragraph>
                        This quantity is recorded in the master inventory but is not
                        assigned to any specific Batch or Serial number.
                      </Typography>

                      {untrackedQuantity > 0 ? (
                        <Button
                          variant="contained"
                          color="warning"
                          fullWidth
                          startIcon={<Plus size={16} />}
                          onClick={() => setAssignModalOpen(true)}
                          sx={{
                            mt: 1,
                            boxShadow: 0,
                            borderRadius: "10px",
                            textTransform: "none",
                            fontWeight: 700,
                          }}
                        >
                          Assign to Batch
                        </Button>
                      ) : (
                        <Typography
                          variant="caption"
                          color="error"
                          fontWeight={600}
                          display="flex"
                          alignItems="center"
                          gap={0.5}
                          mt={1}
                        >
                          <ShieldAlert size={14} /> Warning: Tracked stock exceeds
                          master inventory count.
                        </Typography>
                      )}
                    </CardContent>
                  </Card>
                </Grid>
              )}

              {/* Batch Cards */}
              {filteredBatches.length === 0 && untrackedQuantity === 0 ? (
                <Grid item xs={12}>
                  <Paper
                    elevation={0}
                    sx={{
                      p: 4,
                      textAlign: "center",
                      borderRadius: 3,
                      border: `1px solid ${theme.palette.divider}`,
                    }}
                  >
                    <Typography color="text.secondary">
                      No matching batches found.
                    </Typography>
                  </Paper>
                </Grid>
              ) : (
                filteredBatches.map((batch) => (
                  <Grid item xs={12} md={6} lg={4} key={batch.batch_id}>
                    <Card
                      variant="outlined"
                      sx={{
                        borderRadius: 3,
                        borderColor: "divider",
                        bgcolor: theme.palette.background.paper,
                        transition: "box-shadow 0.2s, transform 0.2s",
                        "&:hover": { boxShadow: 4, transform: "translateY(-2px)" },
                        display: "flex",
                        flexDirection: "column",
                        height: "100%",
                      }}
                    >
                      <CardContent sx={{ pb: 1, flexGrow: 1 }}>
                        {/* Header: Batch Number & Status */}
                        <Stack
                          direction="row"
                          justifyContent="space-between"
                          alignItems="flex-start"
                          mb={2}
                        >
                          <Box>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              fontWeight={600}
                              sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 0.5,
                                textTransform: "uppercase",
                                letterSpacing: "0.5px",
                              }}
                            >
                              <Hash size={12} /> BATCH
                            </Typography>
                            <Typography variant="h6" fontWeight={800}>
                              {batch.batch_number}
                            </Typography>
                            {batch.batch_uid && (
                              <Typography
                                variant="caption"
                                color="text.disabled"
                                sx={{ fontFamily: "monospace" }}
                              >
                                UID: {batch.batch_uid}
                              </Typography>
                            )}
                          </Box>
                          <Stack alignItems="flex-end" spacing={1}>
                            <Chip
                              label={
                                product.tracking_type === "serial"
                                  ? `${batch.quantity} Available`
                                  : `${batch.quantity} Units`
                              }
                              color={batch.quantity > 0 ? "success" : "default"}
                              size="small"
                              sx={{ fontWeight: 700 }}
                            />
                            {batch.is_active === 0 || batch.is_active === false ? (
                              <Chip
                                label="Inactive"
                                size="small"
                                color="error"
                                variant="outlined"
                                sx={{ height: 20, fontSize: "0.7rem" }}
                              />
                            ) : null}
                          </Stack>
                        </Stack>

                        <Divider sx={{ my: 1.5 }} />

                        {/* Dates & Location info */}
                        <Grid container spacing={2} sx={{ mb: 2 }}>
                          <Grid item xs={6}>
                            <Stack spacing={0.5}>
                              <Box
                                display="flex"
                                alignItems="center"
                                gap={1}
                                color="text.secondary"
                              >
                                <Factory size={14} />
                                <Typography variant="caption">Mfg Date</Typography>
                              </Box>
                              <Typography variant="body2" fontWeight={600}>
                                {batch.mfg_date
                                  ? new Date(batch.mfg_date).toLocaleDateString()
                                  : "--"}
                              </Typography>
                            </Stack>
                          </Grid>
                          <Grid item xs={6}>
                            <Stack spacing={0.5}>
                              <Box
                                display="flex"
                                alignItems="center"
                                gap={1}
                                color="text.secondary"
                              >
                                <Calendar size={14} />
                                <Typography variant="caption">Expiry</Typography>
                              </Box>
                              <Typography variant="body2" fontWeight={600}>
                                {batch.expiry_date
                                  ? new Date(batch.expiry_date).toLocaleDateString()
                                  : "--"}
                              </Typography>
                            </Stack>
                          </Grid>

                          <Grid item xs={6}>
                            <Stack spacing={0.5}>
                              <Box
                                display="flex"
                                alignItems="center"
                                gap={1}
                                color="text.secondary"
                              >
                                <MapPin size={14} />
                                <Typography variant="caption">Location</Typography>
                              </Box>
                              <Typography variant="body2" fontWeight={600}>
                                {batch.location || "--"}
                              </Typography>
                            </Stack>
                          </Grid>
                          <Grid item xs={6}>
                            <Stack spacing={0.5}>
                              <Box
                                display="flex"
                                alignItems="center"
                                gap={1}
                                color="text.secondary"
                              >
                                <Barcode size={14} />
                                <Typography variant="caption">Barcode</Typography>
                              </Box>
                              <Typography
                                variant="body2"
                                fontWeight={600}
                                sx={{
                                  fontFamily: batch.barcode
                                    ? "monospace"
                                    : "inherit",
                                }}
                              >
                                {batch.barcode || "--"}
                              </Typography>
                            </Stack>
                          </Grid>
                        </Grid>

                        {/* Pricing Block */}
                        <Box
                          sx={{
                            bgcolor: alpha(theme.palette.primary.main, 0.03),
                            p: 1.5,
                            borderRadius: 2,
                            border: `1px solid ${theme.palette.divider}`,
                          }}
                        >
                          <Grid container spacing={1}>
                            <Grid item xs={6}>
                              <Typography variant="caption" color="text.secondary">
                                MRP
                              </Typography>
                              <Typography
                                variant="body2"
                                fontWeight={700}
                                color="text.primary"
                              >
                                ₹{batch.mrp?.toFixed(2) || "0.00"}
                              </Typography>
                            </Grid>
                            <Grid item xs={6}>
                              <Typography variant="caption" color="text.secondary">
                                MOP
                              </Typography>
                              <Typography variant="body2" fontWeight={600}>
                                ₹{batch.mop?.toFixed(2) || "0.00"}
                              </Typography>
                            </Grid>
                            <Grid item xs={6}>
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                display="flex"
                                alignItems="center"
                                gap={0.5}
                              >
                                Margin
                              </Typography>
                              <Typography variant="body2" fontWeight={600}>
                                {batch.margin}%
                              </Typography>
                            </Grid>
                            <Grid item xs={6}>
                              <Typography variant="caption" color="text.secondary">
                                MFW Price
                              </Typography>
                              <Typography variant="body2" fontWeight={600}>
                                {batch.mfw_price ? `₹${batch.mfw_price}` : "--"}
                              </Typography>
                            </Grid>
                          </Grid>
                        </Box>
                      </CardContent>

                      {/* Actions & Expansion */}
                      <CardActions
                        sx={{
                          px: 2,
                          pb: 2,
                          pt: 1,
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        {product.tracking_type === "serial" ? (
                          <Button
                            size="small"
                            onClick={() => toggleExpand(batch.batch_id)}
                            endIcon={
                              expandedBatch === batch.batch_id ? (
                                <ChevronUp size={16} />
                              ) : (
                                <ChevronDown size={16} />
                              )
                            }
                            sx={{
                              textTransform: "none",
                              color: "text.primary",
                              fontWeight: 600,
                              borderRadius: "8px",
                            }}
                          >
                            {expandedBatch === batch.batch_id ? "Hide" : "View"}{" "}
                            {batch.serials.length} Serials
                          </Button>
                        ) : (
                          <Box />
                        )}

                        <Stack direction="row" spacing={1} alignItems="center">
                          <Button
                            size="small"
                            variant="outlined"
                            color="secondary"
                            startIcon={<Tag size={14} />}
                            onClick={() =>
                              navigate(`/products/${id}/variants?batchId=${batch.batch_id}`)
                            }
                            sx={{
                              fontSize: "0.75rem",
                              textTransform: "none",
                              fontWeight: 600,
                              borderRadius: "8px",
                            }}
                          >
                            View Variants
                          </Button>
                          {product.tracking_type === "serial" && (
                            <Button
                              size="small"
                              variant="outlined"
                              color="primary"
                              startIcon={<Plus size={14} />}
                              onClick={() =>
                                setAddSerialsModal({
                                  open: true,
                                  batchId: batch.batch_id,
                                  batchNumber: batch.batch_number,
                                })
                              }
                              sx={{
                                fontSize: "0.75rem",
                                textTransform: "none",
                                fontWeight: 600,
                                borderRadius: "8px",
                              }}
                            >
                              Add Serials
                            </Button>
                          )}
                          <Tooltip title="Edit Batch Details & Stock">
                            <IconButton
                              size="small"
                              sx={{
                                color: "primary.main",
                                bgcolor: alpha(theme.palette.primary.main, 0.08),
                                "&:hover": {
                                  bgcolor: "primary.main",
                                  color: "primary.contrastText",
                                },
                              }}
                              onClick={() => {
                                setEditingBatch(batch);
                                setCreateBatchModalOpen(true);
                              }}
                            >
                              <Edit size={16} />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Print Labels for this Batch">
                            <IconButton
                              size="small"
                              sx={{
                                color: "text.primary",
                                bgcolor: alpha(theme.palette.primary.main, 0.08),
                                "&:hover": {
                                  bgcolor: "primary.main",
                                  color: "primary.contrastText",
                                },
                              }}
                              onClick={() => setPrintModalOpen(true)}
                            >
                              <Printer size={16} />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </CardActions>

                      <Collapse
                        in={expandedBatch === batch.batch_id}
                        timeout="auto"
                        unmountOnExit
                      >
                        <Box
                          sx={{
                            bgcolor: alpha(theme.palette.primary.main, 0.02),
                            borderTop: "1px solid",
                            borderColor: "divider",
                            maxHeight: "250px",
                            overflowY: "auto",
                          }}
                        >
                          <Table stickyHeader size="small">
                            <TableHead>
                              <TableRow>
                                <TableCell
                                  sx={{
                                    color: "text.secondary",
                                    fontSize: "0.75rem",
                                    fontWeight: 700,
                                    bgcolor: theme.palette.background.default,
                                  }}
                                >
                                  SERIAL NUMBER
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={{
                                    color: "text.secondary",
                                    fontSize: "0.75rem",
                                    fontWeight: 700,
                                    bgcolor: theme.palette.background.default,
                                  }}
                                >
                                  STATUS
                                </TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {batch.serials.length > 0 ? (
                                batch.serials.map((sn) => (
                                  <TableRow
                                    key={sn.id}
                                    hover
                                    sx={{
                                      "&:last-child td, &:last-child th": {
                                        border: 0,
                                      },
                                    }}
                                  >
                                    <TableCell
                                      sx={{
                                        fontFamily: "monospace",
                                        fontSize: "0.85rem",
                                        fontWeight: 600,
                                      }}
                                    >
                                      {sn.serial_number}
                                    </TableCell>
                                    <TableCell align="right">
                                      <Chip
                                        label={sn.status.replace("_", " ")}
                                        size="small"
                                        color={
                                          getSerialStatusColor(sn.status) as any
                                        }
                                        sx={{
                                          height: 22,
                                          fontSize: "0.7rem",
                                          fontWeight: 600,
                                          textTransform: "capitalize",
                                        }}
                                      />
                                    </TableCell>
                                  </TableRow>
                                ))
                              ) : (
                                <TableRow>
                                  <TableCell
                                    colSpan={2}
                                    align="center"
                                    sx={{ py: 3, color: "text.secondary" }}
                                  >
                                    No serials found for this batch.
                                  </TableCell>
                                </TableRow>
                              )}
                            </TableBody>
                          </Table>
                        </Box>
                      </Collapse>
                    </Card>
                  </Grid>
                ))
              )}
            </Grid>
          )}
        </>
      )}

      {/* --- Modals --- */}
      {product && (
        <>
          <CreateBatchModal
            open={createBatchModalOpen}
            onClose={() => {
              setCreateBatchModalOpen(false);
              setEditingBatch(null);
            }}
            product={product}
            untrackedQuantity={untrackedQuantity}
            initialBatch={editingBatch}
            onSuccess={loadData}
          />
          <AddSerialsModal
            open={addSerialsModal.open}
            onClose={() =>
              setAddSerialsModal({ open: false, batchId: 0, batchNumber: "" })
            }
            product={product}
            batchId={addSerialsModal.batchId}
            batchNumber={addSerialsModal.batchNumber}
            untrackedQuantity={untrackedQuantity}
            onSuccess={loadData}
          />
          <AssignBatchModal
            open={assignModalOpen}
            onClose={() => setAssignModalOpen(false)}
            product={product}
            maxQuantity={untrackedQuantity}
            onSuccess={loadData}
          />
          <LabelPrintDialog
            open={printModalOpen}
            onClose={() => setPrintModalOpen(false)}
            product={product}
          />
        </>
      )}
    </Box>
  );
}
