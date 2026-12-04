"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Chip,
  InputAdornment,
  CircularProgress,
  IconButton,
  Tooltip,
} from "@mui/material";
import Grid from "@mui/material/GridLegacy";
import {
  ScanBarcode,
  Calculator,
  RefreshCw,
  CheckCircle,
  AlertCircle,
  PlusCircle,
  Grid as GridIcon,
} from "lucide-react";
import type { Product } from "../../lib/types/product";
import type { Category } from "../../lib/types/categoryTypes";
import type { PurchaseItem } from "../../lib/types/purchaseTypes";
import {
  generateBarcode,
  checkBarcodeExists,
} from "../../lib/api/batchService";
import { getAllProducts } from "../../lib/api/productService";
import { getCategories } from "../../lib/api/categoryService";
import { getUnitsForProduct } from "../../lib/services/unitService";
import KeyboardNavForm from "../common/KeyboardNavForm";
import AutoSuggestInput, { AutoSuggestOption } from "../common/AutoSuggestInput";
import VariantMatrixModal, { VariantMatrixCell } from "../matrix/VariantMatrixModal";
import { getAttributePresets, AttributePreset } from "../../lib/api/attributePresetService";
import toast from "react-hot-toast";

// Extended Item Type used locally
export interface ExtendedPurchaseItem extends PurchaseItem {
  product_name?: string;
  tracking_type?: "none" | "batch" | "serial";
  batch_number?: string;
  expiry_date?: string;
  mfg_date?: string;
  mrp?: number;
  mop?: number;
  mfw_price?: string;
  location?: string;
  serial_numbers?: string[];
  variants?: any[];
  unit?: string;
  margin?: number;
  barcode?: string;
  return_quantity?: number;
  net_price?: number;
}

interface Props {
  open: boolean;
  onClose: () => void;
  products: Product[];
  existingItems?: ExtendedPurchaseItem[];
  onAddItems: (items: ExtendedPurchaseItem[]) => void;
  editItem?: ExtendedPurchaseItem | null;
  initialProduct?: Product | null;
  supplierId?: number | string | null;
  onOpenAddProduct?: () => void;
}

interface FormDataState {
  batch_number: string;
  expiry_date: string;
  mfg_date: string;
  location: string;
  rate: number | "";
  quantity: number | "";
  unit: string;
  margin: number | "";
  mrp: number | "";
  mop: number | "";
  mfw_price: string;
  barcode: string;
  gst_rate: number | "";
  serial_numbers: string;
}

const initialFormData: FormDataState = {
  batch_number: "",
  expiry_date: "",
  mfg_date: "",
  location: "",
  rate: "",
  quantity: 1,
  unit: "",
  margin: "",
  mrp: "",
  mop: "",
  mfw_price: "",
  barcode: "",
  gst_rate: "",
  serial_numbers: "",
};

const generateBatchNumber = (supplierId?: number | string | null) => {
  const stamp = Date.now().toString().slice(-5);
  const supp =
    supplierId !== undefined && supplierId !== null && supplierId !== ""
      ? String(supplierId)
      : "0";
  return `BT-${supp}-${stamp}`;
};

export default function PurchaseBatchModal({
  open,
  onClose,
  products,
  existingItems = [],
  onAddItems,
  editItem,
  initialProduct,
  supplierId,
  onOpenAddProduct,
}: Props) {
  const [selectedProducts, setSelectedProducts] = useState<Product[]>([]);
  const [formData, setFormData] = useState<FormDataState>(initialFormData);
  const [productsList, setProductsList] = useState<Product[]>(products);
  const [matrixModalOpen, setMatrixModalOpen] = useState(false);
  const [matrixVariants, setMatrixVariants] = useState<VariantMatrixCell[]>([]);
  const [presets, setPresets] = useState<AttributePreset[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    if (open) {
      getAttributePresets()
        .then((res: AttributePreset[]) => setPresets(res))
        .catch(() => {});
      getCategories()
        .then((res: Category[]) => setCategories(res))
        .catch(() => {});
    }
  }, [open]);

  const resolvedPreset = useMemo(() => {
    const activeProd = selectedProducts[0];
    if (!activeProd) return presets[0] || null;

    // 1. Direct product preset_id
    if (activeProd.preset_id) {
      const p = presets.find((pr) => pr.id === Number(activeProd.preset_id));
      if (p) return p;
    }

    // 2. Resolve category ID
    const catId =
      typeof activeProd.category === "number"
        ? activeProd.category
        : (activeProd as any).category_id
        ? Number((activeProd as any).category_id)
        : typeof activeProd.category === "string" && !isNaN(Number(activeProd.category))
        ? Number(activeProd.category)
        : null;

    // 3. Find matched category in categories array by ID or Name
    const matchedCategory = categories.find(
      (c) =>
        (catId !== null && c.id === catId) ||
        (activeProd.category && String(c.name).toLowerCase() === String(activeProd.category).toLowerCase()) ||
        ((activeProd as any).category_name && String(c.name).toLowerCase() === String((activeProd as any).category_name).toLowerCase()),
    );

    // 4. Check category default_preset_id
    if (matchedCategory?.default_preset_id) {
      const p = presets.find((pr) => pr.id === Number(matchedCategory.default_preset_id));
      if (p) return p;
    }

    // 5. Check category_default_preset_id attached to activeProd
    if ((activeProd as any).category_default_preset_id) {
      const p = presets.find((pr) => pr.id === Number((activeProd as any).category_default_preset_id));
      if (p) return p;
    }

    return presets[0] || null;
  }, [selectedProducts, presets, categories]);

  const productOptions: AutoSuggestOption[] = useMemo(() => {
    const list = [...productsList];
    selectedProducts.forEach((sp) => {
      if (sp && sp.id && !list.some((p) => p.id === sp.id)) {
        list.unshift(sp);
      }
    });
    return list.map((p) => ({
      ...p,
      id: p.id,
      name: p.name || (p as any).product_name || "Product",
      code: p.product_code || p.barcode || "",
      group: (p as any).category_name || "",
    }));
  }, [productsList, selectedProducts]);

  const searchTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
    };
  }, []);

  const handleProductSearch = (query: string) => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!query.trim()) {
      setProductsList(products);
      return;
    }

    searchTimerRef.current = setTimeout(() => {
      getAllProducts({
        query: query.trim(),
        limit: 15,
        page: 1,
        isActive: 1,
      }).then((data) => {
        const searched = data.records || [];
        setProductsList((prev) => {
          const map = new Map<number, Product>();
          prev.forEach((p) => map.set(p.id!, p));
          searched.forEach((p: Product) => map.set(p.id!, p));
          return Array.from(map.values());
        });
      });
    }, 300);
  };

  const [mrpGap, setMrpGap] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [barcodeStatus, setBarcodeStatus] = useState<
    "idle" | "checking" | "available" | "duplicate"
  >("idle");

  // Refs
  const productInputRef = useRef<HTMLInputElement>(null);
  const rateInputRef = useRef<HTMLInputElement>(null);
  const newProductBtnRef = useRef<HTMLButtonElement>(null);
  const matrixBtnRef = useRef<HTMLButtonElement>(null);
  const matrixBtnArmedRef = useRef<boolean>(false);
  const submitBtnRef = useRef<HTMLButtonElement>(null);

  const applyProductSelection = (
    prod: Product,
    suppId?: number | string | null,
  ) => {
    const isStandard = !prod.tracking_type || prod.tracking_type === "none";
    const defaultBatch =
      prod.tracking_type === "batch" ? generateBatchNumber(suppId) : "";

    setFormData((prev) => ({
      ...prev,
      batch_number: prev.batch_number || defaultBatch,
      gst_rate:
        prod.gst_rate !== undefined && prod.gst_rate !== null
          ? prod.gst_rate
          : "",
      unit: prod.base_unit || prev.unit || "pcs",
      mrp: isStandard && prod.mrp ? Number(prod.mrp) : isStandard ? "" : prev.mrp,
      mop: isStandard && prod.mop ? Number(prod.mop) : isStandard ? "" : prev.mop,
      mfw_price:
        isStandard && prod.mfw_price
          ? String(prod.mfw_price)
          : isStandard
          ? ""
          : prev.mfw_price,
      rate:
        isStandard && ((prod as any).cost_price || (prod as any).purchase_rate)
          ? Number((prod as any).cost_price || (prod as any).purchase_rate)
          : isStandard
          ? ""
          : prev.rate,
    }));
  };

  // Ctrl+A shortcut inside PurchaseBatchModal opens AddProductModal; Alt+M / Ctrl+M opens VariantMatrixModal
  useEffect(() => {
    if (!open || matrixModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
        e.preventDefault();
        e.stopPropagation();
        if (onOpenAddProduct) {
          onOpenAddProduct();
        }
      }
      if ((e.altKey || e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "m") {
        if (selectedProducts.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          setMatrixModalOpen(true);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [open, matrixModalOpen, onOpenAddProduct, selectedProducts]);

  // Initialize form
  useEffect(() => {
    if (open) {
      if (editItem) {
        // Edit Mode
        const foundProduct =
          productsList.find((p) => p.id === editItem.product_id) ||
          products.find((p) => p.id === editItem.product_id);

        const productToUse: Product =
          foundProduct ||
          (({
            id: editItem.product_id || 0,
            name: editItem.product_name || "Selected Product",
            category: (editItem as any).category_id,
            preset_id: (editItem as any).preset_id,
            article_no: (editItem as any).article_no,
            mrp: editItem.mrp || 0,
            mop: editItem.mop || 0,
            product_code: "",
            hsn: "",
            gst_rate: editItem.gst_rate ? Number(editItem.gst_rate) : 0,
            storage_location: editItem.location || "",
            quantity: editItem.quantity || 1,
            description: "",
            brand: "",
            is_active: 1,
            tracking_type: editItem.tracking_type || "batch",
          } as any) as Product);

        setSelectedProducts([productToUse]);

        if (editItem.variants && editItem.variants.length > 0) {
          setMatrixVariants(editItem.variants);
        } else {
          setMatrixVariants([]);
        }

        setFormData({
          batch_number: editItem.batch_number || "",
          expiry_date: editItem.expiry_date || "",
          mfg_date: editItem.mfg_date || "",
          location: editItem.location || "",
          rate:
            editItem.rate !== undefined && editItem.rate !== null
              ? editItem.rate
              : "",
          quantity: editItem.quantity ?? 1,
          unit: editItem.unit || "",
          margin:
            editItem.margin !== undefined && editItem.margin !== null
              ? editItem.margin
              : "",
          mrp:
            editItem.mrp !== undefined && editItem.mrp !== null
              ? editItem.mrp
              : "",
          mop:
            editItem.mop !== undefined && editItem.mop !== null
              ? editItem.mop
              : "",
          mfw_price: editItem.mfw_price || "",
          barcode: editItem.barcode || "",
          gst_rate:
            editItem.gst_rate !== undefined && editItem.gst_rate !== null
              ? editItem.gst_rate
              : "",
          serial_numbers: editItem.serial_numbers?.join("\n") || "",
        });
        setMrpGap(0);
        if (editItem.barcode) checkBarcode(editItem.barcode, true);
        setTimeout(() => {
          rateInputRef.current?.focus();
        }, 100);
      } else if (initialProduct) {
        // Quick Add Initial Product Mode
        setSelectedProducts([initialProduct]);
        setFormData(initialFormData);
        setMatrixVariants([]);
        setMrpGap(0);
        setBarcodeStatus("idle");
        applyProductSelection(initialProduct, supplierId);
        setTimeout(() => {
          rateInputRef.current?.focus();
        }, 100);
      } else {
        // Standard Add Mode
        setSelectedProducts([]);
        setFormData(initialFormData);
        setMatrixVariants([]);
        setMrpGap(0);
        setBarcodeStatus("idle");
        setTimeout(() => {
          productInputRef.current?.focus();
        }, 100);
      }
    }
  }, [open, editItem, initialProduct, products, supplierId]);

  // --- BARCODE LOGIC ---
  const checkBarcode = async (code: string, isInitialLoad = false) => {
    if (!code) {
      setBarcodeStatus("idle");
      return;
    }
    const cleanCode = code.trim();
    if (editItem && cleanCode === editItem.barcode && isInitialLoad) {
      setBarcodeStatus("available");
      return;
    }
    // Assume valid if user typed same barcode as current item in edit mode
    if (editItem && cleanCode === editItem.barcode) {
      setBarcodeStatus("available");
      return;
    }

    // Check if barcode already exists in draft purchase items
    const isDuplicateInDraft = (existingItems || []).some(
      (item) =>
        item !== editItem &&
        item.barcode &&
        item.barcode.trim() === cleanCode,
    );
    if (isDuplicateInDraft) {
      setBarcodeStatus("duplicate");
      return;
    }

    setBarcodeStatus("checking");
    const exists = await checkBarcodeExists(cleanCode);
    setBarcodeStatus(exists ? "duplicate" : "available");
  };

  const handleManualBarcodeChange = (val: string) => {
    setFormData((prev) => ({ ...prev, barcode: val }));
    const timeoutId = setTimeout(() => checkBarcode(val), 500);
    return () => clearTimeout(timeoutId);
  };

  const handleGenerateSingleBarcode = async () => {
    const prod = selectedProducts[0];
    if (prod && prod.tracking_type === "none") {
      toast.error("Cannot generate batch barcode for non-tracked product");
      return;
    }
    setBarcodeStatus("checking");

    const draftBarcodes = (existingItems || [])
      .filter((it) => it !== editItem)
      .map((it) => it.barcode?.trim())
      .filter(Boolean) as string[];

    const code = await generateBarcode({
      type: "batch",
      productId: prod?.id,
      exclude: draftBarcodes,
    });
    setFormData((prev) => ({ ...prev, barcode: code }));
    setBarcodeStatus("available");
  };

  // --- CALCULATION LOGIC ---
  const handleRateChange = (valStr: string) => {
    if (valStr === "") {
      setFormData((prev) => ({
        ...prev,
        rate: "",
        margin: prev.mrp !== "" && Number(prev.mrp) > 0 ? "" : prev.margin,
      }));
      return;
    }
    const rate = Number(valStr);
    if (isNaN(rate)) {
      setFormData((prev) => ({ ...prev, rate: "" }));
      return;
    }
    setFormData((prev) => {
      const mrpNum = prev.mrp !== "" ? Number(prev.mrp) : null;
      const marginNum = prev.margin !== "" ? Number(prev.margin) : null;

      // 1. Anchor to MRP if MRP is already present (defaulted from product or entered by user)
      if (mrpNum !== null && mrpNum > 0) {
        if (rate > 0) {
          const margin = ((mrpNum - rate) / rate) * 100;
          return { ...prev, rate, margin: parseFloat(margin.toFixed(2)) };
        } else {
          return { ...prev, rate, margin: "" };
        }
      }

      // 2. If MRP is not present but Margin is, calculate MRP from rate & margin
      if (marginNum !== null && marginNum !== 0) {
        if (rate > 0) {
          const mrp = rate + (rate * marginNum) / 100;
          return { ...prev, rate, mrp: parseFloat(mrp.toFixed(2)) };
        }
      }

      return { ...prev, rate };
    });
  };

  const handleMarginChange = (valStr: string) => {
    if (valStr === "") {
      setFormData((prev) => ({ ...prev, margin: "" }));
      return;
    }
    const margin = Number(valStr);
    if (isNaN(margin)) {
      setFormData((prev) => ({ ...prev, margin: "" }));
      return;
    }
    setFormData((prev) => {
      const rate = prev.rate !== "" ? Number(prev.rate) : 0;
      if (rate > 0) {
        const mrp = rate + (rate * margin) / 100;
        return { ...prev, margin, mrp: parseFloat(mrp.toFixed(2)) };
      }
      return { ...prev, margin };
    });
  };

  const handleMrpChange = (valStr: string) => {
    if (valStr === "") {
      setFormData((prev) => ({ ...prev, mrp: "" }));
      return;
    }
    const mrp = Number(valStr);
    if (isNaN(mrp)) {
      setFormData((prev) => ({ ...prev, mrp: "" }));
      return;
    }
    setFormData((prev) => {
      const rate = prev.rate !== "" ? Number(prev.rate) : 0;
      let margin: number | "" = prev.margin;
      if (rate > 0) {
        margin = parseFloat((((mrp - rate) / rate) * 100).toFixed(2));
      }
      return { ...prev, mrp, margin };
    });
  };

  // --- SUBMIT ---
  const handleSubmit = async () => {
    if (matrixModalOpen) return;
    if (selectedProducts.length === 0) {
      toast.error("Please select a product first");
      return;
    }

    if (editItem && barcodeStatus === "duplicate") {
      toast.error("Barcode already exists! Please regenerate or change.");
      return;
    }

    setLoading(true);
    try {
      const runningExclude: string[] = (existingItems || [])
        .filter((it) => it !== editItem)
        .map((it) => it.barcode?.trim())
        .filter(Boolean) as string[];

      const newItems: ExtendedPurchaseItem[] = [];

      for (let index = 0; index < selectedProducts.length; index++) {
        const prod = selectedProducts[index];
        const qty = formData.quantity !== "" ? Number(formData.quantity) : 1;

        let itemBarcode = formData.barcode ? formData.barcode.trim() : "";
        if (!editItem) {
          if (prod.tracking_type === "none") {
            itemBarcode = prod.barcode || "";
          } else {
            // Generate barcode if not provided, or if already in runningExclude, or if multiple products share the same user-typed barcode
            if (
              !itemBarcode ||
              runningExclude.includes(itemBarcode) ||
              (index > 0 && itemBarcode === (formData.barcode || "").trim())
            ) {
              itemBarcode = await generateBarcode({
                type: "batch",
                productId: prod.id,
                exclude: runningExclude,
              });
            }
          }
        }

        if (itemBarcode) {
          runningExclude.push(itemBarcode);
        }

        const generatedBatchNumber =
          formData.batch_number || generateBatchNumber(prod.id);
        const serialNumbers = formData.serial_numbers
          .split(/\r?\n|,/)
          .map((value) => value.trim())
          .filter(Boolean);

        // Apply MRP Increment Gap logic
        const currentMrp =
          (formData.mrp !== "" ? Number(formData.mrp) : 0) +
          index * (Number(mrpGap) || 0);
        const currentRate = formData.rate !== "" ? Number(formData.rate) : 0;

        let currentMargin = formData.margin !== "" ? Number(formData.margin) : 0;
        if (!editItem && Number(mrpGap) > 0) {
          if (currentRate > 0 && currentMrp > 0) {
            currentMargin = ((currentMrp - currentRate) / currentRate) * 100;
          }
        }

        const gstRate =
          formData.gst_rate !== ""
            ? Number(formData.gst_rate)
            : prod.gst_rate || 0;
        const basePrice = currentRate * qty;
        const gstAmount = (basePrice * gstRate) / 100;
        const finalPrice = basePrice + gstAmount;

        newItems.push({
          sr_no: 0,
          product_id: prod.id!,
          product_name: prod.name || (prod as any).product_name || "",
          preset_id: prod.preset_id || resolvedPreset?.id,
          is_variant_product: prod.is_variant_product,
          quantity: qty,
          rate: currentRate,
          gst_rate: gstRate,
          discount: 0,
          price: finalPrice,
          unit: formData.unit || prod.base_unit || "pcs",
          tracking_type: prod.tracking_type || "none",
          batch_number: generatedBatchNumber,
          expiry_date: formData.expiry_date,
          mfg_date: formData.mfg_date,
          location: formData.location,
          mrp: parseFloat(currentMrp.toFixed(2)),
          margin: parseFloat(currentMargin.toFixed(2)),
          mop: formData.mop !== "" ? Number(formData.mop) : 0,
          mfw_price: formData.mfw_price,
          barcode: itemBarcode,
          serial_numbers: serialNumbers,
          variants: [...matrixVariants],
        } as ExtendedPurchaseItem);
      }

      onAddItems(newItems);

      if (!editItem) {
        setSelectedProducts([]);
        setFormData(initialFormData);
        setMatrixVariants([]);
        setMrpGap(0);
        setBarcodeStatus("idle");
        setTimeout(() => {
          productInputRef.current?.focus();
        }, 50);

        const generatedCount = newItems.filter(
          (i) => i.tracking_type !== "none",
        ).length;
        if (generatedCount > 0) {
          toast.success(
            `Added items. Generated ${generatedCount} new batch barcodes.`,
          );
        } else {
          toast.success(
            `Added ${newItems.length} items using master barcodes.`,
          );
        }
      } else {
        onClose();
        toast.success("Item updated");
      }
    } catch (error) {
      console.error(error);
      toast.error("Failed to process items. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const activeMatrixVariants = useMemo(() => {
    return matrixVariants.filter((v) => (v.quantity || 0) > 0);
  }, [matrixVariants]);

  const availableUnits =
    selectedProducts.length === 1
      ? getUnitsForProduct(selectedProducts[0])
      : selectedProducts.length > 1
        ? selectedProducts.reduce((acc, p, idx) => {
            const u = getUnitsForProduct(p);
            if (idx === 0) return u;
            return acc.filter((x) => u.includes(x));
          }, [] as string[])
        : ["pcs"];

  return (
    <Dialog
      open={open}
      onClose={(_, reason) => {
        if (reason !== "backdropClick" || !loading) {
          onClose();
        }
      }}
      maxWidth="md"
      fullWidth
      disableEscapeKeyDown={loading}
    >
      <KeyboardNavForm
        onSave={handleSubmit}
        disableCtrlS={matrixModalOpen}
        disableEnterAsTab={matrixModalOpen}
        component="div"
        sx={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          overflow: "hidden",
        }}
      >
        <DialogTitle
          sx={{
            fontWeight: "bold",
            display: "flex",
            gap: 2,
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Box display="flex" alignItems="center" gap={2}>
            {editItem ? "Edit Batch Details" : "Add Product Entry"}
            {!editItem && (
              <Chip
                label="Single product"
                size="small"
                color="success"
                variant="outlined"
              />
            )}
          </Box>
          <Box display="flex" gap={1} alignItems="center">
            <Chip
              icon={<ScanBarcode size={14} />}
              label="Editable barcode"
              size="small"
              variant="outlined"
              sx={{ opacity: 0.7 }}
            />
          </Box>
        </DialogTitle>

        <DialogContent dividers>
          <Grid container spacing={2}>
            {/* Product Selection */}
            <Grid item xs={12}>
              <Box display="flex" gap={1} alignItems="center">
                <Box flex={1}>
                  <AutoSuggestInput
                    id="purchase-batch-product-input"
                    label="Select Product *"
                    value={selectedProducts[0]?.id || null}
                    options={productOptions}
                    placeholder="Type name, barcode, or product code..."
                    disabled={loading}
                    allowCreate={false}
                    variant="outlined"
                    inputRef={(el) => {
                      (productInputRef as any).current = el;
                    }}
                    onSearch={handleProductSearch}
                    onChange={(val) => {
                      const prod =
                        productsList.find((p) => p.id === val) ||
                        products.find((p) => p.id === val) ||
                        null;
                      const isSameProduct =
                        prod &&
                        selectedProducts[0] &&
                        Number(prod.id) === Number(selectedProducts[0].id);
                      setSelectedProducts(prod ? [prod] : []);
                      if (!isSameProduct) {
                        setMatrixVariants([]);
                        if (prod) {
                          applyProductSelection(prod, supplierId);
                        } else {
                          setFormData((prev) => ({
                            ...prev,
                            rate: "",
                            margin: "",
                            mop: "",
                            mfw_price: "",
                          }));
                        }
                      }
                    }}
                    onNext={() => {
                      setTimeout(() => {
                        rateInputRef.current?.focus();
                        rateInputRef.current?.select();
                      }, 50);
                    }}
                  />
                </Box>
                {onOpenAddProduct && (
                  <Button
                    ref={newProductBtnRef}
                    variant="outlined"
                    size="small"
                    tabIndex={-1}
                    data-nav-skip="true"
                    startIcon={<PlusCircle size={16} />}
                    onClick={onOpenAddProduct}
                    sx={{ height: 40, whiteSpace: "nowrap" }}
                  >
                    + New Product
                  </Button>
                )}
              </Box>
            </Grid>

            {/* Core Pricing & Margin */}
            <Grid item xs={12} sm={4}>
              <TextField
                inputRef={rateInputRef}
                label="Purchase Rate (Cost)"
                type="number"
                fullWidth
                value={formData.rate}
                onChange={(e) => handleRateChange(e.target.value)}
                onFocus={(e) => e.target.select()}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">₹</InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label="Margin (%)"
                type="number"
                fullWidth
                value={formData.margin}
                onChange={(e) => handleMarginChange(e.target.value)}
                onFocus={(e) => e.target.select()}
                InputProps={{
                  endAdornment: <InputAdornment position="end">%</InputAdornment>,
                }}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label={!editItem ? "Base MRP (Item 1)" : "MRP (Calculated)"}
                type="number"
                fullWidth
                value={formData.mrp}
                onChange={(e) => handleMrpChange(e.target.value)}
                onFocus={(e) => e.target.select()}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">₹</InputAdornment>
                  ),
                }}
              />
            </Grid>

            {/* Secondary Prices & Batch Info */}
            <Grid item xs={6} sm={3}>
              <TextField
                label="MOP"
                type="number"
                fullWidth
                size="small"
                value={formData.mop}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    mop: e.target.value === "" ? "" : Number(e.target.value),
                  })
                }
                onFocus={(e) => e.target.select()}
              />
            </Grid>
            <Grid item xs={6} sm={3}>
              <TextField
                label="MFW Price"
                fullWidth
                size="small"
                value={formData.mfw_price}
                onChange={(e) =>
                  setFormData({ ...formData, mfw_price: e.target.value })
                }
                onFocus={(e) => e.target.select()}
              />
            </Grid>
            <Grid item xs={6} sm={3}>
              <TextField
                label="GST Rate %"
                type="number"
                fullWidth
                size="small"
                value={formData.gst_rate}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    gst_rate:
                      e.target.value === "" ? "" : Number(e.target.value),
                  })
                }
                onFocus={(e) => e.target.select()}
              />
            </Grid>

            {/* Batch Info */}
            <Grid item xs={6} sm={3}>
              <TextField
                label="Batch Number"
                fullWidth
                size="small"
                value={formData.batch_number}
                onChange={(e) =>
                  setFormData({ ...formData, batch_number: e.target.value })
                }
                onFocus={(e) => e.target.select()}
              />
            </Grid>

            {/* Variant Matrix Button placed directly below Batch Number for seamless sequential keyboard flow */}
            {selectedProducts.length > 0 && (
              <Grid item xs={12}>
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 1.5,
                    p: 1,
                    borderRadius: 1.5,
                    bgcolor:
                      activeMatrixVariants.length > 0
                        ? "rgba(2, 132, 199, 0.08)"
                        : "rgba(15, 23, 42, 0.03)",
                    border: "1px dashed",
                    borderColor:
                      activeMatrixVariants.length > 0 ? "primary.main" : "divider",
                  }}
                >
                  <Button
                    ref={matrixBtnRef}
                    variant={activeMatrixVariants.length > 0 ? "contained" : "outlined"}
                    color="primary"
                    size="medium"
                    fullWidth={activeMatrixVariants.length === 0}
                    startIcon={<GridIcon size={16} />}
                    onFocus={() => {
                      // Disarm on initial focus so a carried-over Enter key from the previous field cannot trigger the modal
                      matrixBtnArmedRef.current = false;
                      setTimeout(() => {
                        matrixBtnArmedRef.current = true;
                      }, 120);
                    }}
                    onBlur={() => {
                      matrixBtnArmedRef.current = false;
                    }}
                    onKeyUp={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        matrixBtnArmedRef.current = true;
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        e.stopPropagation();
                        if (
                          !e.repeat &&
                          matrixBtnArmedRef.current &&
                          document.activeElement === matrixBtnRef.current
                        ) {
                          setMatrixModalOpen(true);
                        }
                      }
                    }}
                    onClick={(e) => {
                      // Only allow real mouse/pointer clicks (detail > 0) here; keyboard Enter/Space is handled strictly in onKeyDown above
                      if (e.detail > 0) {
                        setMatrixModalOpen(true);
                      }
                    }}
                    sx={{
                      height: 38,
                      whiteSpace: "nowrap",
                      fontWeight: 700,
                      textTransform: "none",
                      "&:focus-visible": {
                        outline: "2px solid",
                        outlineColor: "primary.main",
                        outlineOffset: 2,
                      },
                    }}
                  >
                    {activeMatrixVariants.length > 0
                      ? `Edit Size / Variant Matrix (${formData.quantity} Pcs • ${activeMatrixVariants.length} Variants)`
                      : "⚡ Enter Size / Variant Matrix (Focus & Press Enter / Alt+M)"}
                  </Button>

                  {activeMatrixVariants.length > 0 && (
                    <Box
                      sx={{
                        display: "flex",
                        gap: 0.5,
                        flexWrap: "wrap",
                        overflow: "hidden",
                        maxHeight: 56,
                      }}
                    >
                      {activeMatrixVariants.slice(0, 8).map((v, i) => (
                        <Chip
                          key={i}
                          size="small"
                          color="primary"
                          variant="outlined"
                          label={`${v.article_no ? `${v.article_no}: ` : ""}${v.dim2_value ? `${v.dim2_value} ` : ""}${v.dim1_value} × ${v.quantity}`}
                          sx={{ fontWeight: 700, fontSize: "0.7rem", height: 22 }}
                        />
                      ))}
                      {activeMatrixVariants.length > 8 && (
                        <Chip
                          size="small"
                          label={`+${activeMatrixVariants.length - 8} more`}
                          sx={{ fontSize: "0.7rem", height: 22 }}
                        />
                      )}
                    </Box>
                  )}
                </Box>
              </Grid>
            )}

            {/* Dates */}
            <Grid item xs={6}>
              <TextField
                label="Expiry Date"
                type="date"
                fullWidth
                size="small"
                InputLabelProps={{ shrink: true }}
                value={formData.expiry_date}
                onChange={(e) =>
                  setFormData({ ...formData, expiry_date: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                label="Mfg Date"
                type="date"
                fullWidth
                size="small"
                InputLabelProps={{ shrink: true }}
                value={formData.mfg_date}
                onChange={(e) =>
                  setFormData({ ...formData, mfg_date: e.target.value })
                }
              />
            </Grid>

            {/* Quantity, Unit & Barcode */}
            <Grid item xs={12} sm={6}>
              <Box display="flex" alignItems="center" gap={1}>
                <TextField
                  label="Quantity"
                  type="number"
                  fullWidth
                  value={formData.quantity}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      quantity:
                        e.target.value === "" ? "" : Number(e.target.value),
                    })
                  }
                  onFocus={(e) => e.target.select()}
                />
                <TextField
                  select
                  label="Unit"
                  fullWidth
                  value={formData.unit}
                  onChange={(e) =>
                    setFormData({ ...formData, unit: e.target.value })
                  }
                  SelectProps={{ native: true }}
                  disabled={availableUnits.length === 0}
                  InputLabelProps={{ shrink: true }}
                >
                  <option value="" disabled>
                    Base
                  </option>
                  {availableUnits.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </TextField>
              </Box>
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                label="Barcode"
                fullWidth
                value={formData.barcode}
                onChange={(e) => handleManualBarcodeChange(e.target.value)}
                onFocus={(e) => e.target.select()}
                error={barcodeStatus === "duplicate"}
                helperText={
                  barcodeStatus === "duplicate"
                    ? "Barcode already exists"
                    : barcodeStatus === "available"
                      ? "Available"
                      : ""
                }
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <ScanBarcode size={18} />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      {barcodeStatus === "checking" && (
                        <CircularProgress size={16} />
                      )}
                      {barcodeStatus === "available" && (
                        <CheckCircle size={16} color="green" />
                      )}
                      {barcodeStatus === "duplicate" && (
                        <AlertCircle size={16} color="red" />
                      )}
                      <Tooltip title="Generate New Barcode">
                        <span>
                          <IconButton
                            onClick={handleGenerateSingleBarcode}
                            size="small"
                            sx={{ ml: 1 }}
                            tabIndex={-1}
                            data-nav-skip="true"
                            disabled={
                              selectedProducts[0]?.tracking_type === "none"
                            }
                          >
                            <RefreshCw size={16} />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>

            {selectedProducts[0]?.tracking_type === "serial" && (
              <Grid item xs={12}>
                <TextField
                  label="Serial Numbers"
                  fullWidth
                  multiline
                  minRows={3}
                  value={formData.serial_numbers}
                  onChange={(e) =>
                    setFormData({ ...formData, serial_numbers: e.target.value })
                  }
                  placeholder="Enter one serial number per line or comma-separated"
                  helperText="These will be attached to the batch when saved."
                />
              </Grid>
            )}
          </Grid>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button
            onClick={onClose}
            color="inherit"
            disabled={loading}
            tabIndex={-1}
            data-nav-skip="true"
          >
            {editItem ? "Cancel" : "Exit"}
          </Button>
          <Button
            ref={submitBtnRef}
            onClick={handleSubmit}
            variant="contained"
            data-save="true"
            disabled={
              (selectedProducts.length === 0 ||
                loading ||
                (editItem && barcodeStatus === "duplicate")) ??
              false
            }
            startIcon={
              loading ? (
                <CircularProgress size={18} color="inherit" />
              ) : editItem ? null : (
                <Calculator size={18} />
              )
            }
          >
            {loading ? "Processing..." : editItem ? "Update Item" : "Add Item"}
          </Button>
        </DialogActions>
      </KeyboardNavForm>

      {/* --- SIZE / VARIANT MATRIX MODAL --- */}
      {matrixModalOpen && selectedProducts.length > 0 && (
        <VariantMatrixModal
          open={matrixModalOpen}
          onClose={() => setMatrixModalOpen(false)}
          onSave={(matrixData) => {
            const totalQty = matrixData.reduce((sum, v) => sum + (v.quantity || 0), 0);
            const firstArticleNo = matrixData[0]?.article_no || "";
            setMatrixVariants(matrixData);
            setFormData((prev) => ({
              ...prev,
              quantity: totalQty > 0 ? totalQty : prev.quantity,
              batch_number: prev.batch_number || firstArticleNo,
            }));
            setTimeout(() => {
              submitBtnRef.current?.focus();
            }, 80);
          }}
          preset={resolvedPreset}
          presets={presets}
          productName={selectedProducts[0]?.name || "Product"}
          articleNo={
            formData.batch_number || selectedProducts[0]?.article_no || ""
          }
          initialVariants={matrixVariants}
          defaultMrp={Number(formData.mrp) || Number(selectedProducts[0]?.mrp) || 0}
          defaultMop={Number(formData.mop) || Number(selectedProducts[0]?.mop) || 0}
        />
      )}
    </Dialog>
  );
}
