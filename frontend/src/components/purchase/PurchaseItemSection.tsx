"use client";

import { useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  useTheme,
  Tooltip,
  MenuItem,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  Collapse,
  alpha,
  Stack,
  Divider,
} from "@mui/material";
import {
  Trash2,
  ScanBarcode,
  Settings,
  Layers,
  Keyboard,
  AlertCircle,
  ListOrdered,
  Wand2,
  PlusCircle,
  Grid,
} from "lucide-react";
import { getAllProducts } from "../../lib/api/productService";
import { getShopData } from "../../lib/api/shopService";
import type { Product } from "../../lib/types/product";
import type { ShopSetupForm } from "../../lib/types/shopTypes";
import { getUnitsForProduct } from "../../lib/services/unitService";
import PurchaseBatchModal, { ExtendedPurchaseItem } from "./PurchaseBatchModal";
import AddProductModal from "../products/AddProductModal";
import VariantMatrixModal, { VariantMatrixCell } from "../matrix/VariantMatrixModal";
import { getAttributePresets, AttributePreset } from "../../lib/api/attributePresetService";

interface Props {
  items: ExtendedPurchaseItem[];
  onItemsChange: (items: ExtendedPurchaseItem[]) => void;
  readOnly?: boolean;
  supplierId?: number | string | null;
  isInclusiveTax?: boolean;
}

const PurchaseItemSection = ({
  items,
  onItemsChange,
  readOnly = false,
  supplierId,
  isInclusiveTax,
}: Props) => {
  const theme = useTheme();
  const [products, setProducts] = useState<Product[]>([]);
  const [_shop, setShop] = useState<ShopSetupForm | null>(null);
  const gridRefs = useRef<{ [key: string]: HTMLInputElement | null }>({});
  const [activeRowIndex, setActiveRowIndex] = useState<number | null>(0);

  // --- STYLES ---
  const headerSx = {
    fontWeight: 800,
    color: "text.disabled",
    fontSize: "0.625rem",
    textTransform: "uppercase" as const,
    letterSpacing: 1.2,
    py: 1.5,
    borderBottom: `1px solid ${theme.palette.divider}`,
  };

  const fieldBoxSx = (isActive: boolean) => ({
    bgcolor: isActive
      ? alpha(theme.palette.primary.main, 0.04)
      : alpha(theme.palette.action.hover, 0.03),
    border: `1px solid ${isActive ? theme.palette.primary.main : alpha(theme.palette.divider, 0.6)}`,
    borderRadius: "4px",
    px: 1,
    py: 0.5,
    minHeight: 34,
    display: "flex",
    alignItems: "center",
    transition: "all 0.2s",
    "&:hover": { bgcolor: alpha(theme.palette.action.hover, 0.06) },
    "&:focus-within": {
      borderColor: theme.palette.primary.main,
      bgcolor: "background.paper",
    },
  });

  const inputSx = {
    "& .MuiInputBase-root": {
      fontSize: "0.875rem",
      fontWeight: 600,
      padding: 0,
    },
    "& .MuiInput-underline:before, & .MuiInput-underline:after": {
      display: "none",
    },
    "& .MuiInputBase-input": {
      textAlign: "right",
    },
  };

  const textLeftInputSx = {
    ...inputSx,
    "& .MuiInputBase-input": {
      textAlign: "left",
    },
  };

  // Modal State
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [editingItemIndex, setEditingItemIndex] = useState<number | null>(null);
  const [addProductModalOpen, setAddProductModalOpen] = useState(false);
  const [quickAddProduct, setQuickAddProduct] = useState<Product | null>(null);

  // Bulk Serial Modal State
  const [serialModalOpen, setSerialModalOpen] = useState(false);
  const [serialRowIndex, setSerialRowIndex] = useState<number | null>(null);
  const [serialInputText, setSerialInputText] = useState("");

  // Auto-Generate State
  const [showAutoGenerate, setShowAutoGenerate] = useState(false);
  const [genPrefix, setGenPrefix] = useState("");
  const [genStartNum, setGenStartNum] = useState<number | "">(1);
  const [genCount, setGenCount] = useState<number | "">(10);

  // Matrix Modal State
  const [matrixModalOpen, setMatrixModalOpen] = useState(false);
  const [matrixRowIndex, setMatrixRowIndex] = useState<number | null>(null);
  const [presets, setPresets] = useState<AttributePreset[]>([]);

  // --- FOCUS MANAGEMENT ---
  const focusInput = (rowIdx: number, field: string) => {
    const key = `${rowIdx}-${field}`;
    const el = gridRefs.current[key];
    if (el) {
      el.focus();
      if (el.tagName === "INPUT") (el as HTMLInputElement).select();
    }
  };

  useEffect(() => {
    getAllProducts({
      page: 1,
      limit: 100,
      query: "",
      all: false,
    }).then((data) => setProducts(data?.records || []));

    getShopData().then((res) => setShop(res));
    getAttributePresets()
      .then((res: AttributePreset[]) => setPresets(res))
      .catch(() => {});
  }, []);

  const handleOpenMatrixModal = (idx: number) => {
    setMatrixRowIndex(idx);
    setMatrixModalOpen(true);
  };

  const handleSaveMatrix = (matrixData: VariantMatrixCell[]) => {
    if (matrixRowIndex === null) return;
    const totalQty = matrixData.reduce((sum, v) => sum + (v.quantity || 0), 0);
    const updated = [...items];
    updated[matrixRowIndex].variants = matrixData;
    updated[matrixRowIndex].quantity = totalQty;
    if (!updated[matrixRowIndex].batch_number && matrixData[0]?.article_no) {
      updated[matrixRowIndex].batch_number = matrixData[0].article_no;
    }
    updated[matrixRowIndex].price = calculatePrice(updated[matrixRowIndex]);
    onItemsChange(updated);
    setMatrixModalOpen(false);
    setMatrixRowIndex(null);
  };

  // --- KEYBOARD SHORTCUTS & NAVIGATION ---
  useEffect(() => {
    if (readOnly) return;

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (batchModalOpen || addProductModalOpen) return;

      // Ctrl + A / Cmd + A : Open Bulk Add (PurchaseBatchModal)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
        e.preventDefault();
        handleBulkAdd();
      }

      // Ctrl + Delete : Remove Active Row
      if ((e.ctrlKey || e.metaKey) && e.key === "Delete" && activeRowIndex !== null) {
        e.preventDefault();
        handleRemoveItem(activeRowIndex);
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [activeRowIndex, items, readOnly, batchModalOpen, addProductModalOpen]);

  const handleCellKeyDown = (
    e: React.KeyboardEvent,
    rowIndex: number,
    field: string,
  ) => {
    if (readOnly) return;

    const fields = [
      "quantity",
      "unit",
      "rate",
      "discount",
      "gst_rate",
      "margin",
      "mrp",
    ];
    const currentIdx = fields.indexOf(field);

    switch (e.key) {
      case "ArrowUp":
        if (rowIndex > 0) {
          e.preventDefault();
          setActiveRowIndex(rowIndex - 1);
          focusInput(rowIndex - 1, field);
        }
        break;
      case "ArrowDown":
        if (rowIndex < items.length - 1) {
          e.preventDefault();
          setActiveRowIndex(rowIndex + 1);
          focusInput(rowIndex + 1, field);
        }
        break;
      case "Enter":
        e.preventDefault();
        if (e.shiftKey) {
          if (currentIdx > 0) {
            focusInput(rowIndex, fields[currentIdx - 1]);
          } else if (rowIndex > 0) {
            setActiveRowIndex(rowIndex - 1);
            focusInput(rowIndex - 1, fields[fields.length - 1]);
          }
        } else {
          if (currentIdx < fields.length - 1) {
            focusInput(rowIndex, fields[currentIdx + 1]);
          } else if (rowIndex < items.length - 1) {
            setActiveRowIndex(rowIndex + 1);
            focusInput(rowIndex + 1, "quantity");
          } else {
            handleBulkAdd();
          }
        }
        break;
      case "Backspace": {
        const target = e.target as HTMLInputElement;
        const isSelect = target.tagName === "SELECT";
        const isEmpty =
          isSelect ||
          !target.value ||
          target.value.trim() === "" ||
          target.value === "0";
        if (isEmpty) {
          if (currentIdx > 0) {
            e.preventDefault();
            focusInput(rowIndex, fields[currentIdx - 1]);
          } else if (rowIndex > 0) {
            e.preventDefault();
            setActiveRowIndex(rowIndex - 1);
            focusInput(rowIndex - 1, fields[fields.length - 1]);
          }
        }
        break;
      }
    }
  };

  const calculatePrice = (item: ExtendedPurchaseItem) => {
    const rate = Number(item.rate) || 0;
    const qty = Number(item.quantity) || 0;
    const gstRate = Number(item.gst_rate) || 0;
    const discountPct = Number(item.discount) || 0;

    const baseAmount = rate * qty;
    const discountAmount = (baseAmount * discountPct) / 100;
    const amountAfterDiscount = baseAmount - discountAmount;

    const isInclusive = Boolean(isInclusiveTax);

    let finalPrice = amountAfterDiscount;
    if (gstRate > 0) {
      if (isInclusive) {
        finalPrice = amountAfterDiscount;
      } else {
        const gstAmount = (amountAfterDiscount * gstRate) / 100;
        finalPrice = amountAfterDiscount + gstAmount;
      }
    }
    return parseFloat(finalPrice.toFixed(2));
  };

  // --- HANDLERS ---
  const handleBulkAdd = () => {
    setEditingItemIndex(null);
    setBatchModalOpen(true);
  };

  const handleEditItemBatch = (index: number) => {
    setEditingItemIndex(index);
    setBatchModalOpen(true);
  };

  const handleModalAddItems = (newItems: ExtendedPurchaseItem[]) => {
    if (editingItemIndex !== null) {
      const updated = [...items];
      const editedItem = newItems[0];
      updated[editingItemIndex] = {
        ...updated[editingItemIndex],
        ...editedItem,
        price: calculatePrice(editedItem),
      };
      onItemsChange(updated);
    } else {
      const formattedItems = newItems.map((item, i) => ({
        ...item,
        sr_no: items.length + i + 1,
        price: calculatePrice(item),
      }));
      onItemsChange([...items, ...formattedItems]);
    }
  };

  const handleRemoveItem = (idx: number) => {
    if (readOnly) return;
    const updated = items.filter((_, i) => i !== idx);
    updated.forEach((item, index) => {
      item.sr_no = index + 1;
    });
    onItemsChange(updated);
    if (updated.length === 0) setActiveRowIndex(null);
    else if (idx >= updated.length) setActiveRowIndex(updated.length - 1);
  };

  const handleFieldChange = (
    index: number,
    field: keyof ExtendedPurchaseItem,
    value: any,
  ) => {
    if (readOnly) return;
    const updated = [...items];
    (updated[index] as any)[field] = value;

    if (field === "rate") {
      const rate = Number(value) || 0;
      const mrp = Number(updated[index].mrp) || 0;
      const margin = Number(updated[index].margin) || 0;

      if (mrp > 0 && rate > 0) {
        updated[index].margin = parseFloat(
          (((mrp - rate) / rate) * 100).toFixed(2),
        );
      } else if (margin > 0 && rate > 0 && mrp === 0) {
        updated[index].mrp = parseFloat(
          (rate + (rate * margin) / 100).toFixed(2),
        );
      }
    }

    updated[index].price = calculatePrice(updated[index]);
    onItemsChange(updated);
  };

  // --- BULK SERIAL MODAL HANDLERS ---
  const handleOpenSerialModal = (idx: number) => {
    const item = items[idx];
    const product = products.find((p) => p.id === item.product_id);

    setSerialRowIndex(idx);
    const currentSerials = item.serial_numbers || [];
    setSerialInputText(currentSerials.join("\n"));

    // Set smart defaults for auto-gen
    setGenPrefix(product?.product_code ? `${product.product_code}-` : "SN-");
    setGenCount(item.quantity > 0 ? item.quantity : 10);
    setGenStartNum(1);
    setShowAutoGenerate(false);

    setSerialModalOpen(true);
  };

  const handleSaveSerials = () => {
    if (serialRowIndex === null) return;

    // Parse using newline or comma, remove empty spaces
    const serialsArray = serialInputText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    // Deduplicate array (prevents duplicate scans)
    const uniqueSerials = Array.from(new Set(serialsArray));

    const updated = [...items];
    updated[serialRowIndex].serial_numbers = uniqueSerials;

    // Auto-sync quantity to exact amount of serials
    updated[serialRowIndex].quantity = uniqueSerials.length;
    updated[serialRowIndex].price = calculatePrice(updated[serialRowIndex]);

    onItemsChange(updated);
    setSerialModalOpen(false);
    setSerialRowIndex(null);
  };

  const handleAutoGenerateSerials = () => {
    const count = Number(genCount) || 0;
    const start = Number(genStartNum) || 1;
    if (count <= 0) return;

    const newSerials: string[] = [];
    for (let i = 0; i < count; i++) {
      const numStr = String(start + i).padStart(4, "0");
      newSerials.push(`${genPrefix}${numStr}`);
    }

    setSerialInputText((prev) => {
      const existing = prev.trim() ? prev.trim() + "\n" : "";
      return existing + newSerials.join("\n");
    });

    setShowAutoGenerate(false); // hide panel after generation
  };

  // const headerSx = {
  //   fontWeight: 700,
  //   color: "text.secondary",
  //   fontSize: "0.75rem",
  //   textTransform: "uppercase" as const,
  //   letterSpacing: 0.5,
  //   borderBottom: `2px solid ${theme.palette.divider}`,
  //   py: 1.5,
  // };

  // Get current detected count for the modal preview
  const currentModalSerialCount = serialInputText
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean).length;

  return (
    <Box
      sx={{
        bgcolor: theme.palette.background.paper,
        borderTop: `1px solid ${theme.palette.divider}`,
        border: `1px solid #ccc`,
      }}
    >
      {!readOnly && (
        <Box
          sx={{
            px: 2,
            py: 1,
            borderBottom: `1px solid ${theme.palette.divider}`,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            bgcolor: alpha(theme.palette.action.hover, 0.02),
          }}
        >
          <Stack direction="row" spacing={2} alignItems="center">
            <Button
              data-action="add-item"
              onClick={handleBulkAdd}
              variant="contained"
              color="primary"
              startIcon={<Layers size={16} />}
              sx={{ fontSize: "0.75rem", fontWeight: 700, py: 0.5, px: 1.5 }}
            >
              Add Item
            </Button>
            <Button
              onClick={() => setAddProductModalOpen(true)}
              variant="outlined"
              color="primary"
              startIcon={<PlusCircle size={16} />}
              sx={{ fontSize: "0.75rem", fontWeight: 700, py: 0.5, px: 1.5 }}
            >
              Quick Add Product
            </Button>

            <Divider
              orientation="vertical"
              flexItem
              sx={{ height: 16, alignSelf: "center", mx: 0.5 }}
            />

            <Stack direction="row" spacing={1} alignItems="center">
              <Chip
                label="Ctrl+A: Add"
                size="small"
                variant="outlined"
                icon={<Keyboard size={12} />}
                sx={{ height: 22, fontSize: "0.65rem" }}
              />
              <Chip
                label="Ctrl+Del: Remove"
                size="small"
                variant="outlined"
                icon={<Keyboard size={12} />}
                sx={{ height: 22, fontSize: "0.65rem" }}
              />
            </Stack>
          </Stack>

          <Typography
            variant="caption"
            sx={{ color: "text.disabled", fontWeight: 700, letterSpacing: 0.5 }}
          >
            {items.filter((i) => (i.product_id || 0) > 0).length} LINE ITEMS
          </Typography>
        </Box>
      )}

      <TableContainer
        sx={{
          overflowX: "auto",
          maxWidth: "100%",
        }}
      >
        <Table size="small" sx={{ minWidth: 1300, tableLayout: "fixed" }}>
          <TableHead>
            <TableRow>
              <TableCell
                sx={{
                  ...headerSx,
                  position: "sticky",
                  left: 0,
                  zIndex: 4,
                  bgcolor: theme.palette.background.paper,
                  width: 40,
                  minWidth: 40,
                  maxWidth: 40,
                }}
                align="center"
              >
                #
              </TableCell>
              <TableCell
                sx={{
                  ...headerSx,
                  position: "sticky",
                  left: 40,
                  zIndex: 4,
                  bgcolor: theme.palette.background.paper,
                  width: 200,
                  minWidth: 200,
                  maxWidth: 200,
                  borderRight: `2px solid ${theme.palette.divider}`,
                }}
              >
                PRODUCT
              </TableCell>
              <TableCell sx={{ ...headerSx, width: 110, minWidth: 110 }}>
                BATCH / DETAILS
              </TableCell>
              <TableCell sx={{ ...headerSx, width: 75, minWidth: 75 }}>
                QTY
              </TableCell>
              <TableCell sx={{ ...headerSx, width: 75, minWidth: 75 }}>
                UNIT
              </TableCell>
              <TableCell sx={{ ...headerSx, width: 110, minWidth: 110 }}>
                PURCHASE RATE (₹)
              </TableCell>
              <TableCell sx={{ ...headerSx, width: 75, minWidth: 75 }}>
                DISC %
              </TableCell>
              <TableCell
                sx={{ ...headerSx, width: 100, minWidth: 100 }}
                align="right"
              >
                TAXABLE (₹)
              </TableCell>
              <TableCell sx={{ ...headerSx, width: 75, minWidth: 75 }}>
                GST %
              </TableCell>
              <TableCell
                sx={{ ...headerSx, width: 100, minWidth: 100 }}
                align="right"
              >
                GST AMT (₹)
              </TableCell>
              <TableCell sx={{ ...headerSx, width: 80, minWidth: 80 }}>
                MARGIN %
              </TableCell>
              <TableCell sx={{ ...headerSx, width: 95, minWidth: 95 }}>
                MRP (₹)
              </TableCell>
              <TableCell
                sx={{
                  ...headerSx,
                  position: "sticky",
                  right: 45,
                  zIndex: 4,
                  bgcolor: theme.palette.background.paper,
                  width: 140,
                  minWidth: 140,
                  maxWidth: 140,
                  borderLeft: `2px solid ${theme.palette.divider}`,
                  pr: 1.5,
                  whiteSpace: "nowrap",
                }}
                align="right"
              >
                AMOUNT (₹)
              </TableCell>
              <TableCell
                sx={{
                  ...headerSx,
                  position: "sticky",
                  right: 0,
                  zIndex: 4,
                  bgcolor: theme.palette.background.paper,
                  width: 45,
                  minWidth: 45,
                  maxWidth: 45,
                }}
                align="center"
              ></TableCell>
            </TableRow>
          </TableHead>

          <TableBody>
            {items?.map((item, idx) => {
              const product = products.find((p) => p.id === item.product_id);
              const allowedUnits = getUnitsForProduct(product);

              const isSerialTracked = product?.tracking_type === "serial";
              const serialCount = item.serial_numbers?.length || 0;
              const needsSerials = isSerialTracked && serialCount === 0;
              const quantityMismatch =
                isSerialTracked && serialCount !== item.quantity;

              const rate = Number(item.rate) || 0;
              const qty =
                readOnly && (item.return_quantity || 0) > 0
                  ? Math.max(0, item.quantity - (item.return_quantity || 0))
                  : Number(item.quantity) || 0;
              const gstRate = Number(item.gst_rate) || 0;
              const discountPct = Number(item.discount) || 0;

              const baseAmount = rate * qty;
              const discountAmount = (baseAmount * discountPct) / 100;
              const amountAfterDiscount = baseAmount - discountAmount;

              const isInclusive = Boolean(isInclusiveTax);

              let taxableAmount = amountAfterDiscount;
              let gstAmount = 0;

              if (isInclusive) {
                taxableAmount =
                  gstRate > 0
                    ? amountAfterDiscount / (1 + gstRate / 100)
                    : amountAfterDiscount;
                gstAmount = amountAfterDiscount - taxableAmount;
              } else {
                taxableAmount = amountAfterDiscount;
                gstAmount = (taxableAmount * gstRate) / 100;
              }

              const rowBg =
                activeRowIndex === idx
                  ? alpha(theme.palette.primary.main, 0.04)
                  : theme.palette.background.paper;

              const stickyCellBg =
                activeRowIndex === idx
                  ? theme.palette.mode === "dark"
                    ? "#1e293b"
                    : "#f0f4ff"
                  : theme.palette.background.paper;

              return (
                <TableRow
                  key={idx}
                  hover
                  selected={activeRowIndex === idx}
                  onClick={() => setActiveRowIndex(idx)}
                  sx={{
                    "& > td": { py: 0.5 },
                    bgcolor: rowBg,
                  }}
                >
                  <TableCell
                    align="center"
                    sx={{
                      position: "sticky",
                      left: 0,
                      zIndex: 2,
                      bgcolor: stickyCellBg,
                      width: 40,
                      minWidth: 40,
                      maxWidth: 40,
                      color: "text.disabled",
                      fontWeight: 800,
                      fontSize: "0.7rem",
                    }}
                  >
                    {item.sr_no}
                  </TableCell>

                  <TableCell
                    sx={{
                      position: "sticky",
                      left: 40,
                      zIndex: 2,
                      bgcolor: stickyCellBg,
                      width: 200,
                      minWidth: 200,
                      maxWidth: 200,
                      borderRight: `2px solid ${theme.palette.divider}`,
                      p: 1,
                      overflow: "hidden",
                    }}
                  >
                    <Typography
                      variant="body2"
                      fontWeight={600}
                      noWrap
                      sx={{ overflow: "hidden", textOverflow: "ellipsis" }}
                    >
                      {product?.name || item.product_name || "Unknown Product"}
                    </Typography>
                    <Box
                      display="flex"
                      gap={1}
                      alignItems="center"
                      mt={0.5}
                      sx={{ overflow: "hidden" }}
                    >
                      {item.tracking_type !== "none" && item.barcode && (
                        <Typography
                          variant="caption"
                          color="primary"
                          display="flex"
                          alignItems="center"
                          gap={0.5}
                          noWrap
                          sx={{ fontSize: "0.65rem" }}
                        >
                          <ScanBarcode size={10} /> {item.barcode}
                        </Typography>
                      )}
                      {isSerialTracked && (
                        <Tooltip
                          title={
                            needsSerials
                              ? "No serials added!"
                              : quantityMismatch
                                ? `Quantity mismatch: ${item.quantity} vs ${serialCount} serials`
                                : "Serial tracked"
                          }
                        >
                          <AlertCircle
                            size={12}
                            color={
                              needsSerials || quantityMismatch ? "red" : "gray"
                            }
                          />
                        </Tooltip>
                      )}
                    </Box>
                  </TableCell>

                  <TableCell sx={{ p: 1, width: 110, minWidth: 110 }}>
                    <Box display="flex" flexDirection="column" gap={0.5}>
                      <Button
                        size="small"
                        variant="outlined"
                        color="inherit"
                        onClick={() => handleEditItemBatch(idx)}
                        startIcon={<Settings size={12} />}
                        sx={{ fontSize: "0.65rem", py: 0.25, px: 0.5 }}
                      >
                        {item.batch_number || "Details"}
                      </Button>

                      {Boolean(
                        product?.is_variant_product ||
                          product?.preset_id ||
                          (item as any).preset_id ||
                          (item.variants && item.variants.length > 0),
                      ) && (
                        <Button
                          size="small"
                          variant={
                            item.variants && item.variants.length > 0
                              ? "contained"
                              : "outlined"
                          }
                          color="primary"
                          onClick={() => handleOpenMatrixModal(idx)}
                          startIcon={<Grid size={12} />}
                          sx={{ fontSize: "0.65rem", py: 0.25, px: 0.5 }}
                        >
                          {item.variants && item.variants.length > 0
                            ? `${item.variants.length} Var`
                            : "Matrix"}
                        </Button>
                      )}

                      {isSerialTracked && (
                        <Button
                          size="small"
                          variant={
                            needsSerials || quantityMismatch
                              ? "contained"
                              : "outlined"
                          }
                          color={
                            needsSerials || quantityMismatch
                              ? "error"
                              : "success"
                          }
                          onClick={() => handleOpenSerialModal(idx)}
                          startIcon={<ListOrdered size={12} />}
                          sx={{ fontSize: "0.65rem", py: 0.25, px: 0.5 }}
                        >
                          {serialCount > 0
                            ? `${serialCount} SN`
                            : "Add SN"}
                        </Button>
                      )}
                    </Box>
                  </TableCell>

                  <TableCell sx={{ p: 1, width: 75, minWidth: 75 }}>
                    <Box sx={fieldBoxSx(activeRowIndex === idx)}>
                      <TextField
                        inputRef={(el) =>
                          (gridRefs.current[`${idx}-quantity`] = el)
                        }
                        type="number"
                        variant="standard"
                        fullWidth
                        value={
                          readOnly && (item.return_quantity || 0) > 0
                            ? Math.max(
                                0,
                                item.quantity - (item.return_quantity || 0),
                              )
                            : item.quantity === 0
                              ? ""
                              : item.quantity
                        }
                        onKeyDown={(e) => handleCellKeyDown(e, idx, "quantity")}
                        onClick={() => setActiveRowIndex(idx)}
                        onFocus={(e) => (e.target as HTMLInputElement).select()}
                        onChange={(e) =>
                          handleFieldChange(
                            idx,
                            "quantity",
                            e.target.value === "" ? 0 : Number(e.target.value),
                          )
                        }
                        InputProps={{
                          disableUnderline: true,
                          readOnly: readOnly || isSerialTracked,
                        }}
                        inputProps={{ min: 1 }}
                        sx={inputSx}
                      />
                    </Box>
                    {readOnly && (item.return_quantity || 0) > 0 && (
                      <Chip
                        label={`-${item.return_quantity} Ret (${item.quantity} Orig)`}
                        size="small"
                        color="warning"
                        variant="outlined"
                        sx={{ fontSize: "0.65rem", height: 18, mt: 0.5 }}
                      />
                    )}
                  </TableCell>

                  <TableCell sx={{ p: 1, width: 75, minWidth: 75 }}>
                    <Box sx={fieldBoxSx(activeRowIndex === idx)}>
                      <TextField
                        inputRef={(el) =>
                          (gridRefs.current[`${idx}-unit`] = el)
                        }
                        select
                        variant="standard"
                        fullWidth
                        value={item.unit || ""}
                        onKeyDown={(e) => handleCellKeyDown(e, idx, "unit")}
                        onChange={(e) =>
                          handleFieldChange(idx, "unit", e.target.value)
                        }
                        disabled={!product || readOnly}
                        InputProps={{ disableUnderline: true }}
                        sx={textLeftInputSx}
                      >
                        {allowedUnits.map((u) => (
                          <MenuItem key={u} value={u}>
                            {u}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Box>
                  </TableCell>

                  <TableCell sx={{ p: 1, width: 110, minWidth: 110 }}>
                    <Box sx={fieldBoxSx(activeRowIndex === idx)}>
                      <TextField
                        inputRef={(el) =>
                          (gridRefs.current[`${idx}-rate`] = el)
                        }
                        type="number"
                        variant="standard"
                        fullWidth
                        value={item.rate === 0 ? "" : item.rate}
                        onKeyDown={(e) => handleCellKeyDown(e, idx, "rate")}
                        onFocus={(e) => (e.target as HTMLInputElement).select()}
                        onChange={(e) =>
                          handleFieldChange(
                            idx,
                            "rate",
                            e.target.value === "" ? 0 : Number(e.target.value),
                          )
                        }
                        InputProps={{ disableUnderline: true, readOnly }}
                        sx={inputSx}
                      />
                    </Box>
                  </TableCell>

                  <TableCell sx={{ p: 1, width: 75, minWidth: 75 }}>
                    <Box sx={fieldBoxSx(activeRowIndex === idx)}>
                      <TextField
                        inputRef={(el) =>
                          (gridRefs.current[`${idx}-discount`] = el)
                        }
                        type="number"
                        variant="standard"
                        fullWidth
                        value={item.discount === 0 ? "" : item.discount}
                        onKeyDown={(e) => handleCellKeyDown(e, idx, "discount")}
                        onFocus={(e) => (e.target as HTMLInputElement).select()}
                        onChange={(e) =>
                          handleFieldChange(
                            idx,
                            "discount",
                            e.target.value === "" ? 0 : Number(e.target.value),
                          )
                        }
                        InputProps={{ disableUnderline: true, readOnly }}
                        sx={inputSx}
                      />
                    </Box>
                  </TableCell>

                  <TableCell
                    sx={{ p: 1, width: 100, minWidth: 100 }}
                    align="right"
                  >
                    <Typography
                      variant="body2"
                      fontWeight={600}
                      color="text.secondary"
                    >
                      {taxableAmount.toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </Typography>
                  </TableCell>

                  <TableCell sx={{ p: 1, width: 75, minWidth: 75 }}>
                    <Box sx={fieldBoxSx(activeRowIndex === idx)}>
                      <TextField
                        inputRef={(el) =>
                          (gridRefs.current[`${idx}-gst_rate`] = el)
                        }
                        type="number"
                        variant="standard"
                        fullWidth
                        value={item.gst_rate === 0 ? "" : item.gst_rate}
                        onKeyDown={(e) => handleCellKeyDown(e, idx, "gst_rate")}
                        onFocus={(e) => (e.target as HTMLInputElement).select()}
                        onChange={(e) =>
                          handleFieldChange(
                            idx,
                            "gst_rate",
                            e.target.value === "" ? 0 : Number(e.target.value),
                          )
                        }
                        InputProps={{ disableUnderline: true, readOnly }}
                        sx={inputSx}
                      />
                    </Box>
                  </TableCell>

                  <TableCell
                    sx={{ p: 1, width: 100, minWidth: 100 }}
                    align="right"
                  >
                    <Typography
                      variant="body2"
                      fontWeight={600}
                      color="text.secondary"
                    >
                      {gstAmount.toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </Typography>
                  </TableCell>

                  <TableCell sx={{ p: 1, width: 80, minWidth: 80 }}>
                    <Box sx={fieldBoxSx(activeRowIndex === idx)}>
                      <TextField
                        inputRef={(el) =>
                          (gridRefs.current[`${idx}-margin`] = el)
                        }
                        type="number"
                        variant="standard"
                        fullWidth
                        value={item.margin === 0 ? "" : item.margin}
                        onKeyDown={(e) => handleCellKeyDown(e, idx, "margin")}
                        onFocus={(e) => (e.target as HTMLInputElement).select()}
                        onChange={(e) => {
                          const val = e.target.value;
                          const margin = val === "" ? 0 : Number(val);
                          const mrp = item.rate + (item.rate * margin) / 100;
                          const updated = [...items];
                          updated[idx] = {
                            ...updated[idx],
                            margin,
                            mrp: parseFloat(mrp.toFixed(2)),
                          };
                          onItemsChange(updated);
                        }}
                        InputProps={{ disableUnderline: true, readOnly }}
                        sx={inputSx}
                      />
                    </Box>
                  </TableCell>

                  <TableCell sx={{ p: 1, width: 95, minWidth: 95 }}>
                    <Box sx={fieldBoxSx(activeRowIndex === idx)}>
                      <TextField
                        inputRef={(el) => (gridRefs.current[`${idx}-mrp`] = el)}
                        type="number"
                        variant="standard"
                        fullWidth
                        value={item.mrp === 0 ? "" : item.mrp}
                        onKeyDown={(e) => handleCellKeyDown(e, idx, "mrp")}
                        onFocus={(e) => (e.target as HTMLInputElement).select()}
                        onChange={(e) => {
                          const val = e.target.value;
                          const mrp = val === "" ? 0 : Number(val);
                          const rate = item.rate;
                          let margin = 0;
                          if (rate > 0) margin = ((mrp - rate) / rate) * 100;
                          const updated = [...items];
                          updated[idx] = {
                            ...updated[idx],
                            mrp,
                            margin: parseFloat(margin.toFixed(2)),
                          };
                          onItemsChange(updated);
                        }}
                        InputProps={{ disableUnderline: true, readOnly }}
                        sx={inputSx}
                      />
                    </Box>
                  </TableCell>

                  <TableCell
                    align="right"
                    sx={{
                      position: "sticky",
                      right: 45,
                      zIndex: 2,
                      bgcolor: stickyCellBg,
                      width: 140,
                      minWidth: 140,
                      maxWidth: 140,
                      borderLeft: `2px solid ${theme.palette.divider}`,
                      pr: 1.5,
                      whiteSpace: "nowrap",
                    }}
                  >
                    <Typography fontWeight={800} color="text.primary" sx={{ whiteSpace: "nowrap" }}>
                      {(readOnly && (item.return_quantity || 0) > 0
                        ? (item.net_price ??
                          calculatePrice({
                            ...item,
                            quantity:
                              item.quantity - (item.return_quantity || 0),
                          }))
                        : calculatePrice(item)
                      ).toLocaleString("en-IN", {
                        style: "currency",
                        currency: "INR",
                      })}
                    </Typography>
                    {readOnly && (item.return_quantity || 0) > 0 && (
                      <Typography
                        variant="caption"
                        color="text.disabled"
                        sx={{ textDecoration: "line-through", display: "block", whiteSpace: "nowrap" }}
                      >
                        {calculatePrice(item).toLocaleString("en-IN", {
                          style: "currency",
                          currency: "INR",
                        })}
                      </Typography>
                    )}
                  </TableCell>

                  <TableCell
                    align="center"
                    sx={{
                      position: "sticky",
                      right: 0,
                      zIndex: 2,
                      bgcolor: stickyCellBg,
                      width: 45,
                      minWidth: 45,
                      maxWidth: 45,
                    }}
                  >
                    {!readOnly && (
                      <Tooltip title="Remove (Ctrl+Del)">
                        <IconButton
                          size="small"
                          tabIndex={-1}
                          data-nav-skip="true"
                          onClick={() => handleRemoveItem(idx)}
                          color="error"
                        >
                          <Trash2 size={16} />
                        </IconButton>
                      </Tooltip>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>

      <PurchaseBatchModal
        open={batchModalOpen}
        onClose={() => {
          setBatchModalOpen(false);
          setQuickAddProduct(null);
        }}
        products={products}
        existingItems={items}
        supplierId={supplierId}
        initialProduct={quickAddProduct}
        onOpenAddProduct={() => {
          setAddProductModalOpen(true);
        }}
        onAddItems={(newItems) => {
          handleModalAddItems(newItems);
          setQuickAddProduct(null);
        }}
        editItem={editingItemIndex !== null ? items[editingItemIndex] : null}
      />

      <AddProductModal
        open={addProductModalOpen}
        onClose={() => setAddProductModalOpen(false)}
        onSuccess={(product, isQuickAdd) => {
          setProducts((prev) => [product, ...prev]);
          setAddProductModalOpen(false);
          if (isQuickAdd) {
            setEditingItemIndex(null);
            setQuickAddProduct(product);
            setBatchModalOpen(true);
          }
        }}
        isQuickAdd={true}
        mode="add"
      />

      {/* BULK SERIAL ENTRY MODAL */}
      <Dialog
        open={serialModalOpen}
        onClose={() => setSerialModalOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle
          sx={{
            fontWeight: "bold",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>Bulk Serial Entry</span>
          <Button
            variant="outlined"
            size="small"
            startIcon={<Wand2 size={16} />}
            onClick={() => setShowAutoGenerate(!showAutoGenerate)}
            color={showAutoGenerate ? "primary" : "inherit"}
          >
            Auto-Generate
          </Button>
        </DialogTitle>
        <DialogContent dividers>
          <Collapse in={showAutoGenerate}>
            <Box
              sx={{
                p: 2,
                mb: 2,
                bgcolor: "action.hover",
                borderRadius: 1,
                border: "1px dashed",
                borderColor: "divider",
              }}
            >
              <Typography variant="subtitle2" gutterBottom>
                Generate Sequential Serials
              </Typography>
              <Typography variant="caption" color="text.secondary" paragraph>
                Useful if manufacturer doesn't provide barcodes. Generate them
                here, print barcode labels later, and scan them at checkout.
              </Typography>
              <Box display="flex" gap={2} alignItems="center">
                <TextField
                  label="Prefix"
                  size="small"
                  value={genPrefix}
                  onChange={(e) => setGenPrefix(e.target.value)}
                  sx={{ width: 120 }}
                />
                <TextField
                  label="Start Num"
                  size="small"
                  type="number"
                  value={genStartNum}
                  onChange={(e) => setGenStartNum(Number(e.target.value) || "")}
                  sx={{ width: 100 }}
                />
                <TextField
                  label="Quantity"
                  size="small"
                  type="number"
                  value={genCount}
                  onChange={(e) => setGenCount(Number(e.target.value) || "")}
                  sx={{ width: 100 }}
                />
                <Button
                  variant="contained"
                  color="primary"
                  onClick={handleAutoGenerateSerials}
                  disabled={!genCount || genCount <= 0}
                >
                  Generate
                </Button>
              </Box>
            </Box>
          </Collapse>

          <Alert severity="info" sx={{ mb: 2 }}>
            Paste scanned serials below (separated by <strong>newlines</strong>{" "}
            or <strong>commas</strong>).
          </Alert>

          <TextField
            multiline
            rows={10}
            fullWidth
            variant="outlined"
            placeholder="e.g. SN-001&#10;SN-002&#10;SN-003"
            value={serialInputText}
            onChange={(e) => setSerialInputText(e.target.value)}
            InputProps={{
              sx: { fontFamily: "monospace", fontSize: "0.85rem" },
            }}
          />

          <Box
            mt={2}
            display="flex"
            justifyContent="space-between"
            alignItems="center"
          >
            <Typography variant="body2" color="text.secondary">
              Duplicate serials will be automatically ignored.
            </Typography>
            <Chip
              label={`${currentModalSerialCount} Serials Detected`}
              color={currentModalSerialCount > 0 ? "success" : "default"}
              sx={{ fontWeight: "bold" }}
            />
          </Box>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setSerialModalOpen(false)} color="inherit">
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={handleSaveSerials}
            disabled={
              currentModalSerialCount === 0 &&
              items[serialRowIndex!]?.quantity > 0
            }
          >
            Save & Sync Quantity
          </Button>
        </DialogActions>
      </Dialog>

      {/* --- VARIANT MATRIX MODAL --- */}
      {matrixModalOpen && matrixRowIndex !== null && (
        <VariantMatrixModal
          open={matrixModalOpen}
          onClose={() => {
            setMatrixModalOpen(false);
            setMatrixRowIndex(null);
          }}
          onSave={handleSaveMatrix}
          preset={presets.find(
            (p) =>
              p.id ===
              ((items[matrixRowIndex] as any)?.preset_id ||
                products.find((prod) => prod.id === items[matrixRowIndex]?.product_id)
                  ?.preset_id)
          )}
          productName={
            items[matrixRowIndex]?.product_name ||
            products.find((prod) => prod.id === items[matrixRowIndex]?.product_id)
              ?.name ||
            "Product"
          }
          presets={presets}
          articleNo={
            items[matrixRowIndex]?.batch_number ||
            products.find((prod) => prod.id === items[matrixRowIndex]?.product_id)
              ?.article_no ||
            undefined
          }
          initialVariants={items[matrixRowIndex]?.variants || []}
          defaultMrp={items[matrixRowIndex]?.mrp}
          defaultMop={items[matrixRowIndex]?.mop}
          defaultPurchaseRate={items[matrixRowIndex]?.rate}
        />
      )}
    </Box>
  );
};

export default PurchaseItemSection;
