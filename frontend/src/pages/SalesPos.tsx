import { useState, useEffect } from "react";
import {
  Box,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  IconButton,
  Typography,
  Chip,
  Tooltip,
  Switch,
  FormControlLabel,
  alpha,
} from "@mui/material";
import {
  Save as SaveIcon,
  FolderOpen as FolderIcon,
  Delete as DeleteIcon,
  Restore as RestoreIcon,
  History as HistoryIcon,
  Close as CloseIcon,
  Keyboard as KeyboardIcon,
} from "@mui/icons-material";
import Grid from "@mui/material/GridLegacy";

import { getCustomers } from "../lib/api/customerService";
import type { CustomerType } from "../lib/types/customerTypes";
import SaleItemSection from "../components/sales/SaleItemSection";
import type { SaleItemPayload, SalePayload } from "../lib/types/salesTypes";
import SaleSummarySection from "../components/sales/SaleSummarySection";
import { useParams, useNavigate } from "react-router-dom";
import { getSaleById } from "../lib/api/salesService";
import { getSalesOrderById } from "../lib/api/salesOrderService";
import SalesPosHeaderSection from "../components/sales/SalesPosHeaderSection";
import ProductOverviewModal from "../components/products/ProductOverviewModal";
import BillingSettingsModal from "../components/sales/BillingSettingsModal";
import { Layers } from "lucide-react";
import theme from "../../theme";
import toast from "react-hot-toast";
import { api } from "../lib/api/api";

export const createDefaultSaleItem = (): SaleItemPayload => ({
  sr_no: "1",
  product_id: 0,
  product_name: "",
  rate: 0,
  quantity: 1,
  gst_rate: 0,
  discount: 0,
  price: 0,
  hsn: "",
  unit: "pcs",
  barcode: "",
  description: "",
});

const defaultSalePayload = {
  reference_no: "",
  payment_mode: "cash" as const,
  note: "",
  paid_amount: 0,
  total_amount: 0,
  round_off: 0,
  status: "paid" as const,
  items: [createDefaultSaleItem()],
  customer_id: null,
  customer_name: "",
  bill_address: "",
  state: "",
  pincode: "",
  customer_gst_no: "",
  gstin: "", // Included based on schema update
  is_ecommerce_sale: false,
  is_quote: false,
  is_reverse_charge: false,
  employee_id: null,
} as SalePayload;

interface CustomerDetails {
  id: number;
  name: string;
  phone: string;
  gst: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
}

interface SavedDraft {
  id: string;
  timestamp: number;
  customerDetails: CustomerDetails;
  salePayload: SalePayload;
}

const SALES_SHORTCUTS = [
  {
    category: "Header Actions",
    shortcuts: [
      { keys: ["Ctrl", "B"], description: "Find Customer" },
      { keys: ["Ctrl", "D"], description: "Toggle Address Details" },
      { keys: ["Alt", "E"], description: "Select Salesperson" },
    ],
  },
  {
    category: "Item Actions",
    shortcuts: [
      { keys: ["Ctrl", "A"], description: "Add New Item Row" },
      { keys: ["Ctrl", "Del"], description: "Remove Active Row" },
      { keys: ["Alt", "P"], description: "Product Overview / Details" },
    ],
  },
  {
    category: "Summary / Saving",
    shortcuts: [
      { keys: ["Ctrl", "S"], description: "Complete & Save Sale" },
      { keys: ["Ctrl", "U"], description: "Full Payment (Paid in Full)" },
      { keys: ["Esc"], description: "Cancel Sale" },
    ],
  },
];

export default function SalesPos() {
  const { action, id } = useParams<{ action?: string; id?: string }>();
  const navigate = useNavigate();

  const [sale, setSale] = useState<SalePayload>(defaultSalePayload);
  const [mode, setMode] = useState<"new" | "view" | "edit">("new");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [salesOrderId, setSalesOrderId] = useState<number | null>(null);

  const [overviewModalOpen, setOverviewModalOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(
    null,
  );

  const [walkInCustomer, setWalkInCustomer] = useState<any>(null);
  const [dropdownCustomer, setDropdownCustomer] =
    useState<CustomerType | null>(null);
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<CustomerType[]>([]);
  const [customerId, setCustomerId] = useState(0);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerGstNo, setCustomerGstNo] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [pincode, setPincode] = useState("");

  const [employees, setEmployees] = useState<any[]>([]);
  const [draftsModalOpen, setDraftsModalOpen] = useState(false);
  const [drafts, setDrafts] = useState<SavedDraft[]>([]);
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false);
  const [billingSettingsModalOpen, setBillingSettingsModalOpen] = useState(false);

  // State for Auto Walk-in Customer toggle
  const [useDefaultWalkIn, setUseDefaultWalkIn] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("pos_use_default_walkin");
      return stored !== null ? stored === "true" : true;
    }
    return true;
  });

  const clearCustomerData = () => {
    setDropdownCustomer(null);
    setCustomerId(0);
    setCustomerName("");
    setCustomerPhone("");
    setCustomerGstNo("");
    setAddress("");
    setCity("");
    setState("");
    setPincode("");

    setSale((prev) => ({
      ...prev,
      customer_id: null,
      customer_name: "",
      customer_phone: "",
      bill_address: "",
      state: "",
      pincode: "",
      customer_gst_no: "",
      gstin: "",
    }));
  };

  const handleToggleWalkIn = (enabled: boolean) => {
    setUseDefaultWalkIn(enabled);
    localStorage.setItem("pos_use_default_walkin", String(enabled));

    if (enabled) {
      if (walkInCustomer) {
        setWalkInCustomerData(walkInCustomer);
      } else {
        fetchAndSetWalkIn();
      }
      toast.success("Default Walk-in customer enabled");
    } else {
      clearCustomerData();
      toast("Default Walk-in customer disabled");
    }
  };

  useEffect(() => {
    const isDirty = sale.items.some((item) => (item.product_id || 0) > 0);
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty && mode === "new") {
        const message =
          "You have unsaved items in the cart. Save a draft before leaving?";
        e.preventDefault();
        e.returnValue = message;
        return message;
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [sale.items, mode]);

  // Helper function to apply Walk-in customer details to state and sale payload
  const setWalkInCustomerData = (walkIn: any) => {
    if (!walkIn) return;

    setDropdownCustomer(null);
    setCustomerId(walkIn.id);
    setCustomerName(walkIn.name || "Walk-in Customer");
    setCustomerPhone(walkIn.phone || "0000000000");
    setCustomerGstNo(walkIn.gst_no || "");
    setAddress(walkIn.address || "");
    setCity(walkIn.city || "");
    setState(walkIn.state || "");
    setPincode(walkIn.pincode || "");

    setSale((prev) => ({
      ...prev,
      customer_id: walkIn.id,
      customer_name: walkIn.name || "Walk-in Customer",
      customer_phone: walkIn.phone || "0000000000",
      bill_address: walkIn.address || "",
      state: walkIn.state || "",
      pincode: walkIn.pincode || "",
      customer_gst_no: walkIn.gst_no || "",
      gstin: walkIn.gst_no || "",
    }));
  };

  // Extracted Walk-in Fetcher
  const fetchAndSetWalkIn = async () => {
    try {
      const res = await getCustomers({
        query: "Walk-in Customer",
        all: true,
      });
      let walkIn = res.records.find(
        (c: any) => c.name.toLowerCase() === "walk-in customer",
      );

      if (!walkIn) {
        const newCustomer = await api.post("/api/customers", {
          name: "Walk-in Customer",
          phone: "0000000000",
        });
        if (newCustomer.data.success) {
          walkIn = newCustomer.data.data;
        }
      }

      if (walkIn) {
        setWalkInCustomer(walkIn);
        setWalkInCustomerData(walkIn);
      }
    } catch (e) {
      console.error("Failed to initialize walk-in customer:", e);
    }
  };

  const resetForm = () => {
    setSale(defaultSalePayload);
    setQuery("");
    setOptions([]);
    setMode("new");
    setSalesOrderId(null);

    if (useDefaultWalkIn) {
      if (walkInCustomer) {
        setWalkInCustomerData(walkInCustomer);    
      } else {
        fetchAndSetWalkIn();
      }
    } else {
      clearCustomerData();
    }

    if (id) navigate("/billing");
    window.dispatchEvent(new CustomEvent("pos-reset"));
  };

  useEffect(() => {
    const fetchEmployees = async () => {
      try {
        const res = await api.get("/api/employees?activeOnly=true");
        if (res.data.success) setEmployees(res.data.data);
      } catch (e) {
        console.error(e);
      }
    };
    fetchEmployees();

    // const initWalkInCustomer = async () => {
    //   try {
    //     const res = await getCustomers({
    //       query: "Walk-in Customer",
    //       all: true,
    //     });
    //     let walkIn = res.records.find(
    //       (c: any) => c.name.toLowerCase() === "walk-in customer",
    //     );

    //     if (!walkIn) {
    //       // Create Walk-in if not exists
    //       const newCustomer = await api.post("/api/customers", {
    //         name: "Walk-in Customer",
    //         phone: "0000000000",
    //       });
    //       if (newCustomer.data.success) {
    //         walkIn = newCustomer.data.data;
    //       }
    //     }

    //     if (walkIn) {
    //       setCustomerId(walkIn.id);
    //       setCustomerName(walkIn.name);
    //       setCustomerPhone(walkIn.phone || "");
    //       setCustomerGstNo(walkIn.gst_no || "");
    //       setAddress(walkIn.address || "");
    //       setCity(walkIn.city || "");
    //       setState(walkIn.state || "");
    //       setPincode(walkIn.pincode || "");
    //     }
    //   } catch (e) {
    //     console.error("Failed to initialize walk-in customer:", e);
    //   }
    // };

    const init = async () => {
      if (id && (action === "view" || action === "edit")) {
        setMode(action === "view" ? "view" : "edit");
        setLoading(true);
        try {
          const res = await getSaleById(Number(id));
          if (res && res.data) {
            const data = res.data;
            setSale(data);
            setCustomerId(data.customer_id || 0);
            setCustomerName(data.customer_name || "");
            setCustomerPhone(data.customer_phone || "");
            setCustomerGstNo(data.customer_gst_no || data.gstin || "");
            setAddress(data.customer_address || data.bill_address || "");
            setCity(data.customer_city || "");
            setState(data.customer_state || data.state || "");
            setPincode(data.customer_pincode || data.pincode || "");
          } else {
            toast.error("Sale not found");
            navigate("/billing");
          }
        } catch (error) {
          toast.error("Failed to load sale details");
        } finally {
          setLoading(false);
        }
      } else if (id && action === "convert") {
        setMode("new");
        setLoading(true);
        try {
          const res = await getSalesOrderById(Number(id));
          if (res && res.data) {
            const order = res.data;
            setCustomerId(order.customer_id || 0);
            setCustomerName(order.customer_name || "");
            setCustomerPhone(order.customer_phone || "");
            setCustomerGstNo(order.customer_gstin || "");
            setAddress(order.customer_address || "");
            setSalesOrderId(Number(id));
            const mappedItems = (order.items || []).map(
              (item: any, idx: number) => ({
                ...item,
                sr_no: (idx + 1).toString(),
                id: undefined,
              }),
            );
            setSale({
              ...defaultSalePayload,
              customer_id: order.customer_id || null,
              customer_name: order.customer_name || "",
              bill_address: order.customer_address || "",
              items: mappedItems,
              total_amount: order.total_amount || 0,
              note:
                order.note ||
                `Converted from Sales Order #${order.reference_no}`,
            });
            toast.success(`Loaded details from Order #${order.reference_no}`);
          } else {
            toast.error("Sales Order not found");
            navigate("/billing");
          }
        } catch (error) {
          toast.error("Failed to load sales order");
        } finally {
          setLoading(false);
        }
      } else {
        setMode("new");
        if (sale.id) resetForm();
        if (useDefaultWalkIn) {
          fetchAndSetWalkIn();
        } else {
          clearCustomerData();
        }
      }
    };
    init();
    loadDraftsFromStorage();
  }, [id, action]);

  const handleItemsChange = (updatedItems: SaleItemPayload[]) => {
    const newTotal = updatedItems.reduce((acc, item) => acc + item.price, 0);
    setSale((prev) => ({
      ...prev,
      items: updatedItems,
      total_amount: updatedItems.reduce((acc, item) => acc + item.price, 0),
      paid_amount: newTotal,
    }));
  };

  useEffect(() => {
    const timeout = setTimeout(async () => {
      const searchQuery = query.trim();
      try {
        const customersResponse = await getCustomers({
          page: 1,
          limit: 10,
          query: searchQuery,
          all: false,
        });
        setOptions(customersResponse.records || []);
      } catch (e) {
        console.error("Failed to fetch customer suggestions:", e);
      }
    }, 150);
    return () => clearTimeout(timeout);
  }, [query]);

  // Resolves the effective customer_id based on the 3 rules:
  // 1) Selected from dropdown -> keep selected customer's id (unless both name & phone are changed away from it)
  // 2) Auto walk-in customer & phone remains walk-in phone -> keep walk-in customer's id even if name is changed
  // 3) Not selected from dropdown & both name and phone are changed -> null (0) so a new customer is created on save
  const resolveEffectiveCustomerId = (
    nextName: string,
    nextPhone: string,
    currentDropdownCust: CustomerType | null,
    currentWalkInCust: any,
    autoWalkIn: boolean,
  ): number | null => {
    const cleanName = (nextName || "").trim();
    const cleanPhone = (nextPhone || "").trim();
    const walkInPhone = String(currentWalkInCust?.phone || "0000000000").trim();
    const isWalkInPhone =
      !cleanPhone || cleanPhone === "0000000000" || cleanPhone === walkInPhone;
    const isWalkInName =
      !cleanName || cleanName.toLowerCase() === "walk-in customer";

    if (currentDropdownCust && currentDropdownCust.id) {
      const dropName = (currentDropdownCust.name || "").trim().toLowerCase();
      const dropPhone = (currentDropdownCust.phone || "").trim();
      const nameChanged = cleanName.toLowerCase() !== dropName;
      const phoneChanged = cleanPhone !== "" && cleanPhone !== dropPhone;
      if (!(nameChanged && phoneChanged)) {
        return currentDropdownCust.id;
      }
    }

    if (autoWalkIn && currentWalkInCust?.id && isWalkInPhone) {
      return currentWalkInCust.id;
    }

    if (currentWalkInCust?.id && isWalkInName && isWalkInPhone) {
      return currentWalkInCust.id;
    }

    return null;
  };

  // --- Snapshot Wrappers: Keeping UI and Payload in Sync ---
  const handleCustomerNameChange = (val: string) => {
    setCustomerName(val);
    // If user typed a different name than the dropdown-selected customer, clear dropdown selection if phone was also changed
    let activeDrop = dropdownCustomer;
    if (
      activeDrop &&
      val.trim().toLowerCase() !== (activeDrop.name || "").trim().toLowerCase()
    ) {
      const dropPhone = (activeDrop.phone || "").trim();
      const curPhone = (customerPhone || "").trim();
      if (curPhone !== dropPhone) {
        activeDrop = null;
        setDropdownCustomer(null);
      }
    }

    const effectiveId = resolveEffectiveCustomerId(
      val,
      customerPhone,
      activeDrop,
      walkInCustomer,
      useDefaultWalkIn,
    );
    setCustomerId(effectiveId || 0);
    setSale((prev) => ({
      ...prev,
      customer_id: effectiveId,
      customer_name: val,
    }));
  };

  const handleAddressChange = (val: string) => {
    setAddress(val);
    setSale((prev) => ({ ...prev, bill_address: val }));
  };

  const handleStateChange = (val: string) => {
    setState(val);
    setSale((prev) => ({ ...prev, state: val }));
  };

  const handlePincodeChange = (val: string) => {
    setPincode(val);
    setSale((prev) => ({ ...prev, pincode: val }));
  };

  const handleGstChange = (val: string) => {
    setCustomerGstNo(val);
    setSale((prev: any) => ({ ...prev, customer_gst_no: val, gstin: val }));
  };

  const handleSelect = (customer: CustomerType | null) => {
    if (!customer) {
      setDropdownCustomer(null);
      setCustomerId(0);
      setCustomerName("");
      setCustomerPhone("");
      setCustomerGstNo("");
      setAddress("");
      setCity("");
      setState("");
      setPincode("");
      setSale((prev: any) => ({
        ...prev,
        customer_id: null,
        customer_name: "",
        customer_phone: "",
        bill_address: "",
        state: "",
        pincode: "",
        customer_gst_no: "",
        gstin: "",
      }));
      return;
    }

    const isWalkInSelection =
      (customer.name || "").trim().toLowerCase() === "walk-in customer";
    setDropdownCustomer(isWalkInSelection ? null : customer);

    const id = customer.id!;
    const resolvedPhone =
      customer.phone || (isWalkInSelection ? "0000000000" : "");

    setCustomerId(id);
    setCustomerName(customer.name || "");
    setCustomerPhone(resolvedPhone);
    setCustomerGstNo(customer.gst_no || "");
    setAddress(customer.address || "");
    setCity(customer.city || "");
    setState(customer.state || "");
    setPincode(customer.pincode || "");

    // Auto-update payload snapshot for selected customer
    setSale((prev: any) => ({
      ...prev,
      customer_id: id,
      customer_name: customer.name || "",
      customer_phone: resolvedPhone,
      bill_address: customer.address || "",
      state: customer.state || "",
      pincode: customer.pincode || "",
      customer_gst_no: customer.gst_no || "",
      gstin: customer.gst_no || "",
    }));
  };

  const handleCustomerPhoneChange = (newPhone: string) => {
    setCustomerPhone(newPhone);

    let activeDrop = dropdownCustomer;
    if (activeDrop) {
      const dropName = (activeDrop.name || "").trim().toLowerCase();
      const dropPhone = (activeDrop.phone || "").trim();
      const curName = (customerName || "").trim().toLowerCase();
      const cleanNewPhone = (newPhone || "").trim();
      // If both name and phone differ from the dropdown customer, detach from dropdown customer
      if (
        curName !== dropName &&
        cleanNewPhone !== "" &&
        cleanNewPhone !== dropPhone
      ) {
        activeDrop = null;
        setDropdownCustomer(null);
      }
    }

    const effectiveId = resolveEffectiveCustomerId(
      customerName,
      newPhone,
      activeDrop,
      walkInCustomer,
      useDefaultWalkIn,
    );

    setCustomerId(effectiveId || 0);
    setSale((prev: any) => ({
      ...prev,
      customer_id: effectiveId,
      customer_phone: newPhone,
    }));
  };

  useEffect(() => {
    if (success) {
      resetForm();
      setSuccess(false);
    }
  }, [success]);

  const handleFieldChange = (field: keyof SalePayload, value: any) => {
    setSale((prevSale) => ({ ...prevSale, [field]: value }));
  };

  const handleOpenOverview = (productId: string) => {
    setSelectedProductId(productId);
    setOverviewModalOpen(true);
  };

  const loadDraftsFromStorage = () => {
    try {
      const stored = localStorage.getItem("sales_pos_drafts");
      if (stored) setDrafts(JSON.parse(stored));
    } catch (e) {
      console.error(e);
    }
  };

  const saveDraft = () => {
    const hasProducts = sale.items.some((i) => (i.product_id || 0) > 0);
    if (!hasProducts && !customerName) {
      toast.error("Cannot save an empty draft.");
      return;
    }
    const newDraft: SavedDraft = {
      id: Date.now().toString(),
      timestamp: Date.now(),
      customerDetails: {
        id: customerId,
        name: customerName,
        phone: customerPhone,
        gst: customerGstNo,
        address,
        city,
        state,
        pincode,
      },
      salePayload: {
        ...sale,
        customer_name: customerName,
        bill_address: address,
        state: state,
        pincode: pincode,
      },
    };
    const updatedDrafts = [newDraft, ...drafts];
    setDrafts(updatedDrafts);
    localStorage.setItem("sales_pos_drafts", JSON.stringify(updatedDrafts));
    toast.success("Draft saved");
  };

  const deleteDraft = (draftId: string) => {
    const updatedDrafts = drafts.filter((d) => d.id !== draftId);
    setDrafts(updatedDrafts);
    localStorage.setItem("sales_pos_drafts", JSON.stringify(updatedDrafts));
    toast.success("Draft deleted");
  };

  const loadDraft = (draft: SavedDraft) => {
    setCustomerId(draft.customerDetails.id);
    setCustomerName(draft.customerDetails.name);
    setCustomerPhone(draft.customerDetails.phone);
    setCustomerGstNo(draft.customerDetails.gst);
    setAddress(draft.customerDetails.address);
    setCity(draft.customerDetails.city);
    setState(draft.customerDetails.state);
    setPincode(draft.customerDetails.pincode);
    setSale(draft.salePayload);
    setDraftsModalOpen(false);
    toast.success(
      `Draft for ${draft.customerDetails.name || "Unknown"} loaded`,
    );
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "calc(100vh - 64px)",
        backgroundColor: theme.palette.background.default,
        overflow: "hidden",
        position: "relative",
      }}
    >
      {/* Compact Top Action Bar */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          m: 0,
          p: 0,
          bgcolor: theme.palette.background.paper,
          borderBottom: `1px solid ${theme.palette.divider}`,
          zIndex: 10,
        }}
      >
        <Box display="flex" alignItems="center">
          {mode === "new" && (
            <>
              <Button
                variant="text"
                color="primary"
                onClick={saveDraft}
                startIcon={<SaveIcon sx={{ fontSize: "0.9rem !important" }} />}
                sx={{
                  fontSize: "0.65rem",
                  textTransform: "none",
                  py: 0.5,
                  px: 1.5,
                  minWidth: "auto",
                  borderRadius: 0,
                  borderRight: `1px solid ${theme.palette.divider}`,
                }}
              >
                Save Draft
              </Button>
              <Button
                variant="text"
                color="primary"
                onClick={() => setDraftsModalOpen(true)}
                startIcon={<FolderIcon sx={{ fontSize: "0.9rem !important" }} />}
                sx={{
                  fontSize: "0.65rem",
                  textTransform: "none",
                  py: 0.5,
                  px: 1.5,
                  minWidth: "auto",
                  borderRadius: 0,
                  borderRight: `1px solid ${theme.palette.divider}`,
                }}
              >
                View Drafts
              </Button>
            </>
          )}

          {/* Auto Walk-in Customer Toggle */}
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={useDefaultWalkIn}
                onChange={(e) => handleToggleWalkIn(e.target.checked)}
                color="primary"
                sx={{
                  scale: "0.85",
                  mr: -0.5,
                }}
              />
            }
            label={
              <Typography
                variant="caption"
                sx={{
                  fontSize: "0.7rem",
                  fontWeight: 600,
                  userSelect: "none",
                  color: useDefaultWalkIn
                    ? theme.palette.primary.main
                    : theme.palette.text.secondary,
                }}
              >
                Auto Walk-in Customer
              </Typography>
            }
            sx={{
              ml: 1.5,
              mr: 0.5,
              my: 0.25,
              px: 1,
              py: 0.1,
              borderRadius: 1,
              bgcolor: useDefaultWalkIn
                ? alpha(theme.palette.primary.main, 0.08)
                : "action.hover",
              border: `1px solid ${
                useDefaultWalkIn
                  ? alpha(theme.palette.primary.main, 0.25)
                  : theme.palette.divider
              }`,
            }}
          />

          {/* Document Type Toggle: INVOICE <Switch> QUOTATION */}
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.5,
              ml: 0.5,
              my: 0.25,
              px: 1,
              py: 0.1,
              borderRadius: 1,
              bgcolor: sale.is_quote
                ? alpha(theme.palette.secondary.main, 0.08)
                : alpha(theme.palette.primary.main, 0.08),
              border: `1px solid ${
                sale.is_quote
                  ? alpha(theme.palette.secondary.main, 0.25)
                  : alpha(theme.palette.primary.main, 0.25)
              }`,
            }}
          >
            <Typography
              variant="caption"
              sx={{
                fontSize: "0.7rem",
                fontWeight: !sale.is_quote ? 800 : 500,
                color: !sale.is_quote ? "primary.main" : "text.secondary",
                userSelect: "none",
                cursor: mode === "view" ? "default" : "pointer",
              }}
              onClick={() => {
                if (mode !== "view") handleFieldChange("is_quote", false);
              }}
            >
              INVOICE
            </Typography>

            <Switch
              size="small"
              checked={sale.is_quote || false}
              onChange={(e) => handleFieldChange("is_quote", e.target.checked)}
              disabled={mode === "view"}
              color="secondary"
              sx={{
                scale: "0.85",
                mx: -0.5,
              }}
            />

            <Typography
              variant="caption"
              sx={{
                fontSize: "0.7rem",
                fontWeight: sale.is_quote ? 800 : 500,
                color: sale.is_quote ? "secondary.main" : "text.secondary",
                userSelect: "none",
                cursor: mode === "view" ? "default" : "pointer",
              }}
              onClick={() => {
                if (mode !== "view") handleFieldChange("is_quote", true);
              }}
            >
              QUOTATION
            </Typography>
          </Box>

          {/* Queue Settings Button */}
          <Button
            variant="text"
            color="primary"
            onClick={() => setBillingSettingsModalOpen(true)}
            startIcon={<Layers size={14} />}
            sx={{
              fontSize: "0.7rem",
              fontWeight: 700,
              textTransform: "none",
              py: 0.4,
              px: 1,
              ml: 0.5,
              borderRadius: 1,
              bgcolor: alpha(theme.palette.primary.main, 0.08),
              border: `1px solid ${alpha(theme.palette.primary.main, 0.25)}`,
              "&:hover": {
                bgcolor: alpha(theme.palette.primary.main, 0.16),
              },
            }}
          >
            Queue Settings
          </Button>
        </Box>

        <Button
          variant="text"
          color="info"
          onClick={() => setShortcutHelpOpen(true)}
          startIcon={<KeyboardIcon sx={{ fontSize: "0.9rem !important" }} />}
          sx={{
            fontSize: "0.65rem",
            textTransform: "none",
            py: 0.5,
            px: 1.5,
            minWidth: "auto",
            borderRadius: 0,
          }}
        >
          Shortcuts
        </Button>
      </Box>

      <Box sx={{ p: 2, pt: 1, flexShrink: 0, zIndex: 10 }}>
        <SalesPosHeaderSection
          sale={sale}
          options={options}
          employees={employees}
          loading={loading}
          handleFieldChange={handleFieldChange}
          mode={mode === "edit" ? "new" : mode} // Show as interactive if edit
          customerId={customerId}
          customerName={customerName}
          selectedPhone={customerPhone}
          customerGstNo={customerGstNo}
          address={address}
          city={city}
          state={state}
          pincode={pincode}
          setCustomerName={handleCustomerNameChange} // Wrapped to sync payload
          setQuery={setQuery}
          setCustomerId={setCustomerId}
          handleSelect={handleSelect}
          setSelectedPhone={handleCustomerPhoneChange}
          setCustomerGstNo={handleGstChange} // Wrapped to sync payload
          setAddress={handleAddressChange} // Wrapped to sync payload
          setCity={setCity}
          setState={handleStateChange} // Wrapped to sync payload
          setPincode={handlePincodeChange} // Wrapped to sync payload
          useDefaultWalkIn={useDefaultWalkIn}
        />
      </Box>
      <Box sx={{ flexGrow: 1, overflowY: "auto", px: 2, pb: 2 }}>
        <SaleItemSection
          items={sale.items.map((item) => ({
            ...item,
            batch_id: item.batch_id ?? undefined,
            serial_id: item.serial_id ?? undefined,
            employee_id: item.employee_id ?? undefined,
          }))}
          onItemsChange={handleItemsChange}
          employees={employees}
          headerEmployeeId={sale.employee_id}
          mode={mode === "edit" ? "new" : mode}
          onOpenOverview={handleOpenOverview}
        />
      </Box>
      <Box
        sx={{
          flexShrink: 0,
          bgcolor: "background.paper",
          borderTop: `1px solid ${theme.palette.divider}`,
          zIndex: 10,
        }}
      >
        <SaleSummarySection
          sale={sale}
          onSaleChange={setSale}
          setSuccess={setSuccess}
          customer={{
            name: customerName,
            phone: customerPhone,
            address,
            city,
            state,
            pincode,
            gst_no: customerGstNo,
          }}
          walkInCustomer={walkInCustomer}
          useDefaultWalkIn={useDefaultWalkIn}
          resetForm={resetForm}
          mode={mode}
          salesOrderId={salesOrderId}
        />
      </Box>
      <ProductOverviewModal
        open={overviewModalOpen}
        onClose={() => setOverviewModalOpen(false)}
        productId={selectedProductId || ""}
      />

      {/* --- KEYBOARD SHORTCUTS MODAL --- */}
      <Dialog
        open={shortcutHelpOpen}
        onClose={() => setShortcutHelpOpen(false)}
        maxWidth="sm"
        fullWidth
        PaperProps={{ sx: { borderRadius: 3, p: 1 } }}
      >
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            pb: 1,
          }}
        >
          <Typography variant="h6" fontWeight="bold">
            Sales Shortcuts
          </Typography>
          <IconButton onClick={() => setShortcutHelpOpen(false)} size="small">
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={3}>
            {SALES_SHORTCUTS.map((group) => (
              <Grid item xs={12} key={group.category}>
                <Typography
                  variant="subtitle2"
                  color="text.secondary"
                  fontWeight="bold"
                  gutterBottom
                  sx={{
                    textTransform: "uppercase",
                    fontSize: "0.75rem",
                    letterSpacing: 1,
                  }}
                >
                  {group.category}
                </Typography>
                <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0 }}>
                  {group.shortcuts.map((shortcut) => (
                    <Box
                      component="li"
                      key={shortcut.description}
                      sx={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        mb: 1.5,
                      }}
                    >
                      <Typography variant="body2">
                        {shortcut.description}
                      </Typography>
                      <Box display="flex" gap={0.5}>
                        {shortcut.keys.map((key) => (
                          <Chip
                            key={key}
                            label={key}
                            size="small"
                            sx={{
                              borderRadius: 1,
                              fontWeight: "bold",
                              fontFamily: "monospace",
                              height: 24,
                              minWidth: 24,
                              bgcolor: "action.selected",
                              border: "1px solid",
                              borderColor: "divider",
                            }}
                          />
                        ))}
                      </Box>
                    </Box>
                  ))}
                </Box>
              </Grid>
            ))}
          </Grid>
        </DialogContent>
      </Dialog>

      {/* --- DRAFTS MODAL --- */}
      <Dialog
        open={draftsModalOpen}
        onClose={() => setDraftsModalOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          Saved Drafts
          <Chip
            label={`${drafts.length} drafts`}
            size="small"
            color="primary"
            variant="outlined"
          />
        </DialogTitle>
        <DialogContent dividers>
          {drafts.length === 0 ? (
            <Box sx={{ py: 4, textAlign: "center", color: "text.secondary" }}>
              <HistoryIcon sx={{ fontSize: 48, mb: 1, opacity: 0.5 }} />
              <Typography>No drafts saved in local memory.</Typography>
            </Box>
          ) : (
            <List>
              {drafts.map((draft) => (
                <ListItem
                  key={draft.id}
                  sx={{
                    border: "1px solid #eee",
                    borderRadius: 2,
                    mb: 1,
                    "&:hover": { bgcolor: "action.hover" },
                  }}
                >
                  <ListItemText
                    primary={
                      <Box
                        sx={{ display: "flex", alignItems: "center", gap: 1 }}
                      >
                        <Typography variant="subtitle1" fontWeight="bold">
                          {draft.customerDetails.name || "Unknown Customer"}
                        </Typography>
                        {draft.customerDetails.phone && (
                          <Typography variant="caption" color="text.secondary">
                            ({draft.customerDetails.phone})
                          </Typography>
                        )}
                      </Box>
                    }
                    secondary={
                      <>
                        <Typography
                          variant="body2"
                          component="span"
                          display="block"
                        >
                          {draft.salePayload.items.length} Items • Total: ₹
                          {draft.salePayload.total_amount}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Saved: {new Date(draft.timestamp).toLocaleString()}
                        </Typography>
                      </>
                    }
                  />
                  <ListItemSecondaryAction>
                    <Tooltip title="Restore this draft">
                      <IconButton
                        edge="end"
                        color="primary"
                        onClick={() => loadDraft(draft)}
                        sx={{ mr: 1 }}
                      >
                        <RestoreIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Delete draft">
                      <IconButton
                        edge="end"
                        color="error"
                        onClick={() => deleteDraft(draft.id)}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </Tooltip>
                  </ListItemSecondaryAction>
                </ListItem>
              ))}
            </List>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDraftsModalOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* --- Billing Settings Modal --- */}
      <BillingSettingsModal
        open={billingSettingsModalOpen}
        onClose={() => setBillingSettingsModalOpen(false)}
        onSuccess={(newSettings) => {
          setUseDefaultWalkIn(newSettings.use_default_customer);
        }}
      />
    </Box>
  );
}
