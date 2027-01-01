import React, { useState, useMemo, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import {
  Package,
  Store,
  Truck,
  RotateCcw,
  ShoppingBag,
  CheckCircle2,
  MapPin,
  CreditCard,
  Search,
  Printer,
  XCircle,
  Clock,
  ShieldCheck,
  RefreshCw,
  X,
  AlertTriangle,
  LogIn,
  Copy,
  Check,
  Lock,
  Pencil,
} from "lucide-react";
import api from "../api/axios";

const SELLER_INFO = {
  name: "ZD MOBILE",
  logoSrc: "/zd-logo.jpeg",
  addressLines: [
    "Amar General Store, GROUND FLOOR",
    "G-41, Raas Ul Assad Town, OPPO CHAMPA MASJID,",
    "Gomtipur, Ahmedabad, Gujarat - 380021",
  ],
  gstin: "24CEYPA7350H1ZA",
  state: "Gujarat",
  stateCode: "24",
  hsn: "85171300",
};

const INVOICE_TERMS = [
  "All service and support must be provided by an Authorized Apple Store.",
  "All devices include the stated warranty covering hardware malfunctions and defects.",
  'Battery health is covered under warranty only if a "Mandatory Service Required" alert appears.',
  "Discontinued variants may have minor factory modifications; ZD MOBILE is not liable for them.",
  "Android devices carry no warranty. Some units may display a carrier logo due to network collaborations.",
  "All devices are global units. Android phones have no warranty; eligible Apple devices carry their stated warranty if applicable.",
  "All devices are pre-owned and activated. No warranty covers physical or water damage.",
  "Once the invoice is generated, items are non-refundable and non-returnable. If a return is permitted under any exception, 15% to 20% will be deducted.",
  "Any dispute related to purchase or sale is subject to Ahmedabad jurisdiction only.",
  "Where Apple warranty applies, ZD MOBILE is not responsible for warranty fulfillment.",
];

const CANCEL_REASONS = [
  "Ordered by mistake / duplicate order",
  "Found a better price elsewhere",
  "Delivery time is taking too long",
  "Changed my mind about the product",
  "Want to change delivery address or pincode",
  "Want to change payment method (UPI / COD / Card)",
  "Product specs / color / model not needed anymore",
  "Expected faster store pickup or delivery",
  "Other (Write your own reason)",
];

const OTHER_REASON_OPTION = "Other (Write your own reason)";

const NON_CANCELLABLE_STATUSES = new Set([
  "shipped",
  "out for delivery",
  "out_for_delivery",
  "delivered",
  "picked up",
  "picked_up",
  "cancelled",
  "canceled",
]);

const canCustomerCancelOrder = (status) => {
  const normalized = String(status || "").trim().toLowerCase();
  return !NON_CANCELLABLE_STATUSES.has(normalized);
};

const canEditOrderShipping = (status) => canCustomerCancelOrder(status);

const isOnlinePaidOrder = (order = {}) => {
  const method = String(order?.paymentMethod || "").trim().toLowerCase();
  const status = String(order?.paymentStatus || "").trim().toLowerCase();
  const hasRazorpayIds = Boolean(
    String(order?.razorpayPaymentId || "").trim() ||
      String(order?.razorpayOrderId || "").trim()
  );

  const isCodOrPickup =
    method.includes("cod") ||
    method.includes("cash on delivery") ||
    method.includes("pay on delivery") ||
    method.includes("store pickup");

  if (isCodOrPickup) return false;

  const isOnlineMethod =
    method.includes("razorpay") ||
    method.includes("upi") ||
    method.includes("card") ||
    method.includes("netbanking") ||
    method.includes("online");

  return (
    hasRazorpayIds ||
    (isOnlineMethod && ["paid", "refunded", "pending"].includes(status)) ||
    status === "paid" ||
    status === "refunded"
  );
};

const formatPaymentMode = (order = {}) => {
  const rawMethod = String(order?.paymentMethod || "").trim();
  const status = String(order?.paymentStatus || "").trim().toLowerCase();
  const normalized = rawMethod.toLowerCase();

  if (!rawMethod) return "-";

  let label = rawMethod;
  if (normalized.includes("razorpay")) {
    label = "Razorpay (Online)";
  } else if (normalized.includes("upi")) {
    label = rawMethod;
  } else if (normalized === "cod" || normalized.includes("cash")) {
    label = "Cash on Delivery";
  } else if (normalized.includes("pickup") || normalized.includes("store")) {
    label = "Store Pickup";
  }

  if (status === "paid") return `${label} - Paid`;
  if (status === "failed") return `${label} - Failed`;
  if (status === "refunded") return `${label} - Refunded`;
  return label;
};

const ORDER_STATUS_FILTERS = [
  "All",
  "Confirmed",
  "Shipped",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
];

const TRACKING_STEPS = [
  {
    key: "Confirmed",
    title: "Order Confirmed",
    pendingDesc: "Awaiting confirmation",
  },
  {
    key: "Shipped",
    title: "Shipped",
    pendingDesc: "Not shipped yet",
  },
  {
    key: "Out for Delivery",
    title: "Out for Delivery",
    pendingDesc: "Delivery dispatch pending",
  },
  {
    key: "Delivered",
    title: "Delivered",
    pendingDesc: "Pending delivery",
  },
];

const toSafeNumber = (val, fallback = 0) => {
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
};

const fmtAmount = (num = 0) =>
  toSafeNumber(num, 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

const twoDigitWords = (n) =>
  n < 20
    ? ONES[n]
    : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;

const intToWords = (n) => {
  if (n === 0) return "Zero";
  let rem = Math.floor(Math.abs(n));
  const parts = [];
  const crore = Math.floor(rem / 10000000);
  rem %= 10000000;
  const lakh = Math.floor(rem / 100000);
  rem %= 100000;
  const thousand = Math.floor(rem / 1000);
  rem %= 1000;
  const hundred = Math.floor(rem / 100);
  const rest = rem % 100;

  if (crore) parts.push(`${twoDigitWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigitWords(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigitWords(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (rest) parts.push(twoDigitWords(rest));
  return parts.join(" ");
};

const amountInWords = (amount = 0) => {
  const total = Math.round(toSafeNumber(amount, 0) * 100);
  const rupees = Math.floor(total / 100);
  const paise = total % 100;
  let out = `INR ${intToWords(rupees)}`;
  if (paise) out += ` and ${twoDigitWords(paise)} Paise`;
  return `${out} Only`;
};

const formatInvoiceDate = (raw) => {
  const date = raw ? new Date(raw) : new Date();
  if (Number.isNaN(date.getTime())) return String(raw || "");
  return date
    .toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "2-digit",
      timeZone: "Asia/Kolkata",
    })
    .replace(/ /g, "-");
};

const getTrackingNumber = (raw) =>
  String(
    raw?.trackingNumber ||
      raw?.trackingNo ||
      raw?.awbNumber ||
      raw?.tracking?.number ||
      ""
  ).trim();

const getCourierPartner = (raw) =>
  String(
    raw?.courierPartner ||
      raw?.courierName ||
      raw?.courier ||
      raw?.tracking?.courier ||
      ""
  ).trim();

const formatDisplayDate = (raw) => {
  if (!raw) return new Date().toLocaleString("en-IN");
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return String(raw);
  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatStageDateTime = (raw) => {
  if (!raw) return "";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return String(raw);
  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const normalizeItemUnits = (rawUnits = []) => {
  if (!Array.isArray(rawUnits)) return [];
  return rawUnits
    .map((u, idx) => ({
      unitNumber: Number(u?.unitNumber) || idx + 1,
      imei1: String(u?.imei1 ?? "").trim(),
      imei2: String(u?.imei2 ?? "").trim(),
      serialNumber: String(
        u?.serialNumber ?? u?.serialNo ?? u?.serial ?? ""
      ).trim(),
    }))
    .filter((u) => u.imei1 || u.imei2 || u.serialNumber);
};

const normalizeOrder = (raw, idx = 0) => {
  const id = String(
    raw?.orderNumber || raw?.id || raw?._id || `ord_${idx + 1}`
  );
  const dbId = raw?._id ? String(raw._id) : "";
  const mode = raw?.fulfillmentMode === "delivery" ? "delivery" : "pickup";
  const items = Array.isArray(raw?.items)
    ? raw.items.map((item, itemIdx) => ({
        ...item,
        _id: item?._id || item?.productId || `it_${itemIdx}`,
        productId: item?.productId || item?._id || "",
        title: item?.title || item?.name || "Store Item",
        brand: item?.brand || "ZD Mobile",
        variant: String(item?.variant || "").trim(),
        color: String(item?.color || "").trim(),
        image: item?.image || "",
        qty: Math.max(
          1,
          Math.floor(toSafeNumber(item?.qty ?? item?.quantity, 1) || 1)
        ),
        price: Math.max(0, toSafeNumber(item?.price ?? item?.sellingPrice, 0)),
        units: normalizeItemUnits(item?.units),
      }))
    : [];

  const computedTotal = items.reduce((sum, it) => sum + it.price * it.qty, 0);
  const rawTotal = raw?.total ?? raw?.totalAmount ?? raw?.amount;
  const total = Math.max(
    0,
    toSafeNumber(
      rawTotal !== undefined && rawTotal !== null && rawTotal !== ""
        ? rawTotal
        : computedTotal,
      0
    )
  );

  const subtotal = Math.max(0, toSafeNumber(raw?.subtotal, computedTotal));
  const couponDiscount = Math.max(0, toSafeNumber(raw?.couponDiscount, 0));
  const prepaidDiscount = Math.max(0, toSafeNumber(raw?.prepaidDiscount, 0));
  const discountedSubtotal = Math.max(
    0,
    toSafeNumber(
      raw?.discountedSubtotal,
      subtotal - couponDiscount - prepaidDiscount
    )
  );
  const deliveryFee = Math.max(0, toSafeNumber(raw?.deliveryFee, 0));

  const rawStatus = String(raw?.status || "Confirmed").trim();
  const statusLower = rawStatus.toLowerCase();
  const normalizedStatus =
    statusLower === "cancelled"
      ? "Cancelled"
      : statusLower === "delivered"
      ? "Delivered"
      : statusLower === "out for delivery"
      ? "Out for Delivery"
      : statusLower === "shipped"
      ? "Shipped"
      : "Confirmed";

  const rawCreatedAt = raw?.createdAt || raw?.date || null;
  const rawUpdatedAt = raw?.updatedAt || rawCreatedAt || new Date();

  const confirmedTime = formatStageDateTime(
    raw?.confirmedAt || rawCreatedAt || rawUpdatedAt
  );
  const shippedTime = formatStageDateTime(
    raw?.shippedAt ||
      (["shipped", "out for delivery", "delivered"].includes(statusLower)
        ? rawUpdatedAt
        : "")
  );
  const outForDeliveryTime = formatStageDateTime(
    raw?.outForDeliveryAt ||
      (["out for delivery", "delivered"].includes(statusLower)
        ? rawUpdatedAt
        : "")
  );
  const deliveredTime = formatStageDateTime(
    raw?.deliveredAt || (statusLower === "delivered" ? rawUpdatedAt : "")
  );

  return {
    ...raw,
    id,
    dbId,
    fulfillmentMode: mode,
    customerPhone: String(raw?.customerPhone || "").trim(),
    address: String(raw?.address || "").trim(),
    landmark: String(raw?.landmark || "").trim(),
    pincode: String(raw?.pincode || "").trim(),
    deliveryPlace: String(raw?.deliveryPlace || "").trim(),
    deliveryZone: String(raw?.deliveryZone || "").trim(),
    orderNote: String(raw?.orderNote || "").trim(),
    pickupSlot: String(raw?.pickupSlot || "").trim(),
    items,
    subtotal,
    couponDiscount,
    prepaidDiscount,
    discountedSubtotal,
    deliveryFee,
    total,
    status: normalizedStatus,
    trackingNumber: mode === "pickup" ? "" : getTrackingNumber(raw),
    courierPartner: mode === "pickup" ? "" : getCourierPartner(raw),
    cancelReason: raw?.cancelReason || raw?.cancellationReason || "",
    createdAt: formatDisplayDate(rawCreatedAt || raw?.updatedAt),
    stageTimestamps: {
      Confirmed: confirmedTime,
      Shipped: shippedTime,
      "Out for Delivery": outForDeliveryTime,
      Delivered: deliveredTime,
    },
  };
};

const getActiveStepIndex = (status) => {
  const s = String(status || "").trim().toLowerCase();
  if (s === "cancelled") return -1;
  if (s === "delivered") return 3;
  if (s === "out for delivery") return 2;
  if (s === "shipped") return 1;
  return 0;
};

const Orders = ({ orders = [], onReorder, onCancelOrder, onRefreshOrders }) => {
  const navigate = useNavigate();
  const [backendOrders, setBackendOrders] = useState([]);
  const [hasFetchedBackend, setHasFetchedBackend] = useState(false);
  const [isUnauthorized, setIsUnauthorized] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("All");
  const [searchTerm, setSearchTerm] = useState("");
  const [localCancellations, setLocalCancellations] = useState({});
  const [copiedTrackingId, setCopiedTrackingId] = useState("");
  const [invoiceOrder, setInvoiceOrder] = useState(null);

  // Cancel modal state
  const [cancelTargetOrder, setCancelTargetOrder] = useState(null);
  const [selectedReason, setSelectedReason] = useState(CANCEL_REASONS[0]);
  const [customReason, setCustomReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [submittingCancel, setSubmittingCancel] = useState(false);
  const [pendingCancelPayload, setPendingCancelPayload] = useState(null);

  // Edit shipping modal state
  const [editTargetOrder, setEditTargetOrder] = useState(null);
  const [shippingForm, setShippingForm] = useState({
    customerPhone: "",
    address: "",
    landmark: "",
    pincode: "",
    deliveryPlace: "",
    deliveryZone: "",
    pickupSlot: "",
    orderNote: "",
  });
  const [shippingError, setShippingError] = useState("");
  const [shippingSuccess, setShippingSuccess] = useState("");
  const [submittingShipping, setSubmittingShipping] = useState(false);

  const fetchMyOrders = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/orders/my");
      const list = Array.isArray(data?.orders)
        ? data.orders
        : Array.isArray(data)
        ? data
        : [];
      setBackendOrders(list.map((ord, idx) => normalizeOrder(ord, idx)));
      setHasFetchedBackend(true);
      setIsUnauthorized(false);
    } catch (err) {
      if (err?.response?.status === 401) {
        setBackendOrders([]);
        setHasFetchedBackend(true);
        setIsUnauthorized(true);
      } else {
        setHasFetchedBackend(false);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMyOrders();
  }, [fetchMyOrders]);

  useEffect(() => {
    if (
      !cancelTargetOrder &&
      !pendingCancelPayload &&
      !invoiceOrder &&
      !editTargetOrder
    ) {
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [cancelTargetOrder, pendingCancelPayload, invoiceOrder, editTargetOrder]);

  const mergedOrders = useMemo(() => {
    if (isUnauthorized) return [];

    const propNormalized = (Array.isArray(orders) ? orders : []).map(
      (ord, idx) => normalizeOrder(ord, idx)
    );
    const sourceList = hasFetchedBackend ? backendOrders : propNormalized;
    const map = new Map();

    sourceList.forEach((ord, idx) => {
      const dedupeKey = ord.dbId ? `db:${ord.dbId}` : `id:${ord.id}-${idx}`;
      map.set(dedupeKey, ord);
    });

    return Array.from(map.values()).map((ord) => {
      const localReason =
        localCancellations[ord.id] ??
        (ord.dbId ? localCancellations[ord.dbId] : undefined);

      if (localReason !== undefined && canCustomerCancelOrder(ord.status)) {
        return {
          ...ord,
          status: "Cancelled",
          cancelReason: localReason || ord.cancelReason || "",
        };
      }
      return ord;
    });
  }, [
    isUnauthorized,
    orders,
    backendOrders,
    hasFetchedBackend,
    localCancellations,
  ]);

  const totalSpent = useMemo(() => {
    return mergedOrders
      .filter((o) => String(o.status || "").toLowerCase() !== "cancelled")
      .reduce((acc, o) => acc + Math.max(0, toSafeNumber(o.total, 0)), 0);
  }, [mergedOrders]);

  const statusCounts = useMemo(() => {
    const counts = {
      All: mergedOrders.length,
      Confirmed: 0,
      Shipped: 0,
      "Out for Delivery": 0,
      Delivered: 0,
      Cancelled: 0,
    };

    mergedOrders.forEach((ord) => {
      const st = ord.status || "Confirmed";
      if (Object.prototype.hasOwnProperty.call(counts, st)) {
        counts[st] += 1;
      }
    });

    return counts;
  }, [mergedOrders]);

  const filteredOrders = useMemo(() => {
    return mergedOrders.filter((order) => {
      const statusMatch =
        statusFilter === "All" || (order.status || "Confirmed") === statusFilter;

      if (!statusMatch) return false;

      const q = searchTerm.trim().toLowerCase();
      if (!q) return true;

      const idMatch = String(order.id || "").toLowerCase().includes(q);
      const pinMatch = String(order.pincode || "").toLowerCase().includes(q);
      const trackingMatch = String(order.trackingNumber || "")
        .toLowerCase()
        .includes(q);
      const courierMatch = String(order.courierPartner || "")
        .toLowerCase()
        .includes(q);
      const isOrderDelivered =
        String(order.status || "").trim().toLowerCase() === "delivered";

      const itemMatch = (order.items || []).some((item) => {
        const titleHit = String(item.title || "")
          .toLowerCase()
          .includes(q);
        const unitHit =
          isOrderDelivered &&
          Array.isArray(item.units) &&
          item.units.some(
            (u) =>
              String(u?.imei1 || "")
                .toLowerCase()
                .includes(q) ||
              String(u?.imei2 || "")
                .toLowerCase()
                .includes(q) ||
              String(u?.serialNumber || "")
                .toLowerCase()
                .includes(q)
          );
        return titleHit || unitHit;
      });
      return idMatch || pinMatch || trackingMatch || courierMatch || itemMatch;
    });
  }, [mergedOrders, statusFilter, searchTerm]);

  const handleCopyTracking = async (orderId, trackingNo) => {
    if (!trackingNo) return;
    try {
      await navigator.clipboard.writeText(trackingNo);
      setCopiedTrackingId(orderId);
      setTimeout(() => setCopiedTrackingId(""), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleOpenBill = (order) => {
    if (String(order?.status || "").trim().toLowerCase() !== "delivered") {
      return;
    }
    setInvoiceOrder(order);
  };

  const handleReorderClick = (items) => {
    if (onReorder) {
      onReorder(items);
    }
    navigate("/cart");
  };

  const openCancelModal = (order) => {
    if (!canCustomerCancelOrder(order?.status)) return;
    setCancelTargetOrder(order);
    setSelectedReason(CANCEL_REASONS[0]);
    setCustomReason("");
    setReasonError("");
    setPendingCancelPayload(null);
  };

  const closeCancelModal = () => {
    if (submittingCancel) return;
    setCancelTargetOrder(null);
    setPendingCancelPayload(null);
    setReasonError("");
    setCustomReason("");
  };

  const openEditShippingModal = (order) => {
    if (!canEditOrderShipping(order?.status)) return;
    setEditTargetOrder(order);
    setShippingForm({
      customerPhone: String(order?.customerPhone || "").trim(),
      address: String(order?.address || "").trim(),
      landmark: String(order?.landmark || "").trim(),
      pincode: String(order?.pincode || "").trim(),
      deliveryPlace: String(order?.deliveryPlace || "").trim(),
      deliveryZone: String(order?.deliveryZone || "").trim(),
      pickupSlot: String(order?.pickupSlot || "").trim(),
      orderNote: String(order?.orderNote || "").trim(),
    });
    setShippingError("");
    setShippingSuccess("");
  };

  const closeEditShippingModal = () => {
    if (submittingShipping) return;
    setEditTargetOrder(null);
    setShippingError("");
    setShippingSuccess("");
  };

  const handleSaveShipping = async (e) => {
    e.preventDefault();
    if (!editTargetOrder || submittingShipping) return;

    if (!canEditOrderShipping(editTargetOrder.status)) {
      setShippingError(
        `This order is already "${editTargetOrder.status}" and shipping details can no longer be changed.`
      );
      return;
    }

    const cleanPhone = String(shippingForm.customerPhone || "").replace(
      /\D/g,
      ""
    );
    if (cleanPhone.length < 10 || cleanPhone.length > 13) {
      setShippingError("Please enter a valid 10-digit phone number.");
      return;
    }

    const isPickup = editTargetOrder.fulfillmentMode === "pickup";
    const payload = {
      customerPhone: cleanPhone,
      orderNote: String(shippingForm.orderNote || "").trim(),
    };

    if (isPickup) {
      payload.pickupSlot = String(shippingForm.pickupSlot || "").trim();
    } else {
      const cleanAddress = String(shippingForm.address || "").trim();
      if (!cleanAddress) {
        setShippingError("Delivery address cannot be empty.");
        return;
      }
      const cleanPin = String(shippingForm.pincode || "")
        .replace(/\D/g, "")
        .slice(0, 6);
      if (cleanPin && !/^[1-9]\d{5}$/.test(cleanPin)) {
        setShippingError("Please enter a valid 6-digit pincode.");
        return;
      }
      payload.address = cleanAddress;
      payload.landmark = String(shippingForm.landmark || "").trim();
      if (cleanPin) {
        payload.pincode = cleanPin;
      }
      payload.deliveryPlace = String(shippingForm.deliveryPlace || "").trim();
      payload.deliveryZone = String(shippingForm.deliveryZone || "").trim();
    }

    const targetId = editTargetOrder.dbId || editTargetOrder.id;
    setSubmittingShipping(true);
    setShippingError("");
    setShippingSuccess("");

    try {
      const { data } = await api.patch(`/orders/${targetId}/shipping`, payload);
      const updatedRaw = data?.order;

      setBackendOrders((prev) =>
        prev.map((item) => {
          const isMatch =
            item.id === editTargetOrder.id ||
            (editTargetOrder.dbId && item.dbId === editTargetOrder.dbId);
          if (!isMatch) return item;
          if (updatedRaw) {
            return normalizeOrder(updatedRaw);
          }
          return {
            ...item,
            customerPhone: payload.customerPhone,
            orderNote: payload.orderNote,
            ...(isPickup
              ? { pickupSlot: payload.pickupSlot }
              : {
                  address: payload.address,
                  landmark: payload.landmark,
                  pincode: payload.pincode || item.pincode,
                  deliveryPlace: payload.deliveryPlace,
                  deliveryZone: payload.deliveryZone,
                }),
          };
        })
      );

      if (typeof onRefreshOrders === "function") {
        onRefreshOrders();
      }

      setShippingSuccess("Shipping details updated successfully.");
      setTimeout(() => {
        setEditTargetOrder(null);
        setShippingSuccess("");
      }, 650);
    } catch (err) {
      setShippingError(
        err?.response?.data?.message ||
          "Unable to update shipping details. Please try again."
      );
    } finally {
      setSubmittingShipping(false);
    }
  };

  const handlePrepareCancel = (e) => {
    e.preventDefault();
    if (!cancelTargetOrder) return;

    if (!canCustomerCancelOrder(cancelTargetOrder.status)) {
      setReasonError(
        `This order is already "${cancelTargetOrder.status}" and can no longer be cancelled.`
      );
      return;
    }

    const finalReason =
      selectedReason === OTHER_REASON_OPTION
        ? customReason.trim()
        : selectedReason.trim();

    if (!finalReason) {
      setReasonError("Please select or enter a cancellation reason.");
      return;
    }

    setReasonError("");
    setPendingCancelPayload({
      order: cancelTargetOrder,
      newStatus: "Cancelled",
      reason: finalReason,
    });
  };

  const handleConfirmedStatusUpdate = async () => {
    if (!pendingCancelPayload || submittingCancel) return;

    const { order, newStatus, reason } = pendingCancelPayload;
    if (!canCustomerCancelOrder(order?.status)) {
      setPendingCancelPayload(null);
      setReasonError(
        `This order is already "${order.status}" and can no longer be cancelled.`
      );
      return;
    }

    const orderId = order.id;
    const targetId = order.dbId || order.id;

    setSubmittingCancel(true);
    setReasonError("");

    try {
      const { data } = await api.patch(`/orders/${targetId}/status`, {
        status: newStatus,
        cancelReason: reason,
      });

      const savedReason =
        data?.order?.cancelReason || data?.cancelReason || reason;

      setLocalCancellations((prev) => ({
        ...prev,
        [orderId]: savedReason,
        ...(order.dbId ? { [order.dbId]: savedReason } : {}),
      }));

      setBackendOrders((prev) =>
        prev.map((item) =>
          item.id === orderId || (order.dbId && item.dbId === order.dbId)
            ? { ...item, status: newStatus, cancelReason: savedReason }
            : item
        )
      );

      if (onCancelOrder) {
        onCancelOrder(orderId, savedReason);
      }
      if (typeof onRefreshOrders === "function") {
        onRefreshOrders();
      }

      setPendingCancelPayload(null);
      setCancelTargetOrder(null);
      setCustomReason("");
    } catch (err) {
      setPendingCancelPayload(null);
      setReasonError(
        err?.response?.data?.message ||
          "Unable to update order status. Please try again."
      );
    } finally {
      setSubmittingCancel(false);
    }
  };

  const invoiceMeta = useMemo(() => {
    if (!invoiceOrder) return null;
    const rawItems = Array.isArray(invoiceOrder.items)
      ? invoiceOrder.items
      : [];
    const rows = rawItems.map((item, idx) => {
      const qty = Math.max(1, toSafeNumber(item.qty, 1));
      const price = Math.max(0, toSafeNumber(item.price, 0));
      const lineTotal =
        item.lineTotal !== undefined
          ? toSafeNumber(item.lineTotal, price * qty)
          : price * qty;
      const spec = [item.brand, item.variant, item.color]
        .filter(Boolean)
        .join(" - ");
      const units = normalizeItemUnits(item.units);
      const batchLines = units
        .map((u) => {
          const parts = [
            u?.imei1 ? `IMEI 1: ${u.imei1}` : "",
            u?.imei2 ? `IMEI 2: ${u.imei2}` : "",
            u?.serialNumber ? `Serial: ${u.serialNumber}` : "",
          ].filter(Boolean);
          return parts.length ? `Batch : ${parts.join(" / ")}` : "";
        })
        .filter(Boolean);

      return {
        key: item._id || item.productId || `inv_row_${idx}`,
        title: String(item.title || "Item"),
        spec,
        batchLines,
        qty,
        price,
        lineTotal,
      };
    });

    const deliveryFee = Math.max(0, toSafeNumber(invoiceOrder.deliveryFee, 0));
    const couponDiscount = Math.max(
      0,
      toSafeNumber(invoiceOrder.couponDiscount, 0)
    );
    const prepaidDiscount = Math.max(
      0,
      toSafeNumber(invoiceOrder.prepaidDiscount, 0)
    );
    const itemsTotal = rows.reduce((sum, r) => sum + r.lineTotal, 0);
    const grandTotal = Math.max(
      0,
      toSafeNumber(
        invoiceOrder.total ?? invoiceOrder.totalAmount,
        itemsTotal + deliveryFee - couponDiscount - prepaidDiscount
      )
    );
    const totalQty = rows.reduce((sum, r) => sum + r.qty, 0);
    const invoiceDate = formatInvoiceDate(
      invoiceOrder.deliveredAt || invoiceOrder.createdAt
    );
    const isPickup = invoiceOrder.fulfillmentMode === "pickup";
    const addressLines = [
      invoiceOrder.address ? String(invoiceOrder.address).trim() : "",
      !isPickup && invoiceOrder.landmark
        ? `Landmark: ${invoiceOrder.landmark}`
        : "",
      !isPickup &&
      invoiceOrder.pincode &&
      !String(invoiceOrder.address || "").includes(invoiceOrder.pincode)
        ? `PIN: ${invoiceOrder.pincode}`
        : "",
      isPickup && invoiceOrder.pickupSlot
        ? `Pickup Slot: ${invoiceOrder.pickupSlot}`
        : "",
    ].filter(Boolean);

    return {
      orderNum: invoiceOrder.id,
      invoiceDate,
      rows,
      deliveryFee,
      couponDiscount,
      prepaidDiscount,
      grandTotal,
      totalQty,
      addressLines,
    };
  }, [invoiceOrder]);

  if (isUnauthorized && !loading) {
    return (
      <div className="bg-gray-100 min-h-screen py-14 px-4">
        <div className="max-w-md mx-auto bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-4 shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-slate-900 text-orange-400 flex items-center justify-center mx-auto shadow-md">
            <LogIn className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-black text-gray-900">
            Please Sign In To View Orders
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
            Please sign in to your account to view your orders, live delivery
            or pickup status, and invoices.
          </p>
          <div className="flex items-center justify-center gap-3 pt-1">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white text-xs sm:text-sm font-bold px-6 py-3 rounded-xl shadow-sm transition"
            >
              Sign In →
            </Link>
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs sm:text-sm font-bold px-5 py-3 rounded-xl transition"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!mergedOrders.length && !loading) {
    return (
      <div className="bg-gray-100 min-h-screen py-14 px-4">
        <div className="max-w-md mx-auto bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-4 shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-orange-500 to-orange-600 text-white flex items-center justify-center mx-auto shadow-md">
            <ShoppingBag className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-black text-gray-900">No Orders Yet</h1>
          <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
            Order a smartphone, case, or charger from ZD Mobile &amp;
            Accessories to track live status, All-India delivery, and invoices
            here.
          </p>
          <Link
            to="/shop"
            className="inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white text-xs sm:text-sm font-bold px-6 py-3 rounded-xl shadow-sm transition"
          >
            Start Shopping →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gray-100 min-h-screen py-6 sm:py-8">
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 8mm;
          }
          html,
          body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            height: auto !important;
            overflow: visible !important;
          }
          body > *:not(.zd-invoice-portal-root) {
            display: none !important;
          }
          .zd-invoice-portal-root {
            display: block !important;
            position: static !important;
            inset: auto !important;
            background: #ffffff !important;
            backdrop-filter: none !important;
            padding: 0 !important;
            margin: 0 !important;
            overflow: visible !important;
          }
          .zd-invoice-print-sheet {
            position: static !important;
            width: 100% !important;
            max-width: 100% !important;
            max-height: none !important;
            height: auto !important;
            overflow: visible !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
          }
          .zd-invoice-print-body {
            overflow: visible !important;
            max-height: none !important;
            height: auto !important;
            padding: 0 !important;
          }
          .zd-no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="max-w-[1320px] mx-auto px-3 sm:px-6 lg:px-8 space-y-6">
        <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider text-orange-600 bg-orange-50 border border-orange-200 px-2.5 py-0.5 rounded-full">
                ZD Mobile Customer Hub
              </span>
              <h1 className="text-xl sm:text-3xl font-black text-gray-900 mt-1.5">
                Your <span className="text-orange-600">Orders</span>
              </h1>
              <p className="text-xs sm:text-sm text-gray-500">
                Track store pickups, All-India deliveries &amp; repeat orders
                anytime
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative sm:w-64">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Order ID, tracking, IMEI, product..."
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-xl focus:outline-none focus:border-orange-500"
                />
              </div>

              <button
                type="button"
                onClick={fetchMyOrders}
                disabled={loading}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 transition cursor-pointer"
                title="Refresh Orders"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
                />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {ORDER_STATUS_FILTERS.map((st) => {
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    active
                      ? "bg-orange-500 text-white border-orange-500 shadow-xs"
                      : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-orange-50/60 hover:border-orange-200"
                  }`}
                >
                  {st} ({statusCounts[st] ?? 0})
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1 border-t border-gray-100">
            <div className="bg-orange-50/60 border border-orange-100 rounded-xl p-3">
              <p className="text-[11px] font-bold text-gray-500 uppercase">
                Total Orders
              </p>
              <p className="text-lg sm:text-xl font-black text-gray-900 tabular-nums mt-0.5">
                {mergedOrders.length}
              </p>
            </div>

            <div className="bg-orange-50/60 border border-orange-100 rounded-xl p-3">
              <p className="text-[11px] font-bold text-gray-500 uppercase">
                Active Spend
              </p>
              <p className="text-lg sm:text-xl font-black text-orange-600 tabular-nums mt-0.5">
                ₹{totalSpent.toLocaleString("en-IN")}
              </p>
            </div>

            <div className="col-span-2 sm:col-span-1 bg-[#131921] text-white rounded-xl p-3 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-orange-300 uppercase">
                  All-India Fulfillment
                </p>
                <p className="text-xs sm:text-sm font-bold mt-0.5">
                  GST Bill &amp; Warranty Assured
                </p>
              </div>
              <ShieldCheck className="w-6 h-6 text-orange-400 shrink-0" />
            </div>
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-2">
            <p className="text-sm font-bold text-gray-800">
              {loading
                ? "Loading your orders..."
                : "No orders match your current search or filter."}
            </p>
            {!loading && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("All");
                  setSearchTerm("");
                }}
                className="text-xs font-bold text-orange-600 hover:underline cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {filteredOrders.map((order, orderIdx) => {
              const statusLower = String(order.status || "").toLowerCase();
              const isCancelled = statusLower === "cancelled";
              const isDelivered = statusLower === "delivered";
              const isOutForDelivery = statusLower === "out for delivery";
              const canCancel = canCustomerCancelOrder(order.status);
              const canEditShipping = canEditOrderShipping(order.status);
              const isPickup = order.fulfillmentMode === "pickup";
              const showOnlineRefundNotice = isOnlinePaidOrder(order);
              const activeStepIndex = getActiveStepIndex(order.status);
              const hasTracking = Boolean(order.trackingNumber);
              const isCopied = copiedTrackingId === order.id;
              const orderCardKey = `${order.dbId || ""}-${order.id}-${orderIdx}`;

              return (
                <div
                  key={orderCardKey}
                  className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden hover:border-orange-300 transition"
                >
                  <div className="bg-gradient-to-r from-[#131921] via-[#232F3E] to-[#131921] text-white px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-gray-400 block">
                          Order ID
                        </span>
                        <span className="font-black text-orange-400">
                          {order.id}
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-gray-400 block">
                          Order Date
                        </span>
                        <span className="font-semibold text-gray-200">
                          {order.createdAt}
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-gray-400 block">
                          Total Paid
                        </span>
                        <span className="font-black text-white tabular-nums">
                          ₹
                          {Math.max(
                            0,
                            toSafeNumber(order.total, 0)
                          ).toLocaleString("en-IN")}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isCancelled ? (
                        <span className="inline-flex items-center gap-1 bg-red-500/20 text-red-300 border border-red-400/40 text-xs font-extrabold px-3 py-1 rounded-full">
                          <XCircle className="w-3.5 h-3.5" />
                          Cancelled
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 text-xs font-extrabold px-3 py-1 rounded-full">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {order.status || "Confirmed"}
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={!isDelivered}
                        onClick={() => handleOpenBill(order)}
                        className={`inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg transition ${
                          isDelivered
                            ? "bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                            : "bg-white/5 text-gray-400 border border-white/10 cursor-not-allowed opacity-65"
                        }`}
                        title={
                          isDelivered
                            ? "View / Print Delivered Order Invoice"
                            : "Invoice will be available once the order is delivered"
                        }
                      >
                        {isDelivered ? (
                          <Printer className="w-3.5 h-3.5" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" />
                        )}
                        <span>Bill</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleReorderClick(order.items)}
                        className="inline-flex items-center gap-1.5 bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold px-3.5 py-1.5 rounded-lg transition cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reorder
                      </button>
                    </div>
                  </div>

                  {!isCancelled && (
                    <div className="px-4 sm:px-6 pt-4 pb-3 bg-orange-50/40 border-b border-gray-100 space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {TRACKING_STEPS.map((step, idx) => {
                          const done = idx <= activeStepIndex;
                          const isCurrent = idx === activeStepIndex;
                          const stageTime =
                            order.stageTimestamps?.[step.key] || "";

                          return (
                            <div
                              key={`${orderCardKey}-step-${step.key}`}
                              className={`rounded-xl border px-3 py-2 text-xs transition ${
                                isCurrent
                                  ? "bg-white border-orange-500 text-gray-900 ring-1 ring-orange-500/25 shadow-2xs"
                                  : done
                                  ? "bg-white border-emerald-200 text-gray-900 shadow-2xs"
                                  : "bg-gray-50 border-gray-200 text-gray-400"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <p className="font-extrabold text-xs truncate">
                                  {step.title}
                                </p>
                                {done && (
                                  <CheckCircle2
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      isCurrent
                                        ? "text-orange-600"
                                        : "text-emerald-600"
                                    }`}
                                  />
                                )}
                              </div>
                              <p
                                className={`text-[11px] mt-0.5 truncate tabular-nums ${
                                  done
                                    ? isCurrent
                                      ? "font-semibold text-orange-700"
                                      : "text-gray-600"
                                    : "text-gray-400"
                                }`}
                              >
                                {done
                                  ? stageTime || order.createdAt
                                  : step.pendingDesc}
                              </p>
                            </div>
                          );
                        })}
                      </div>

                      {(hasTracking ||
                        order.courierPartner ||
                        isOutForDelivery) && (
                        <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white border border-orange-200/80 rounded-xl px-3.5 py-2 text-xs">
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                            <span className="inline-flex items-center gap-1.5 font-extrabold text-gray-900">
                              <Truck className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                              <span>
                                {isOutForDelivery
                                  ? "Out for Delivery"
                                  : "Shipment Tracking"}
                              </span>
                            </span>

                            {order.trackingNumber ? (
                              <span className="text-gray-700">
                                Tracking No.:{" "}
                                <strong className="font-black text-gray-900 tabular-nums">
                                  {order.trackingNumber}
                                </strong>
                              </span>
                            ) : (
                              <span className="text-amber-700 font-semibold">
                                Tracking number is being updated
                              </span>
                            )}

                            {order.courierPartner && (
                              <span className="text-gray-700">
                                Courier:{" "}
                                <strong className="font-extrabold text-orange-700">
                                  {order.courierPartner}
                                </strong>
                              </span>
                            )}
                          </div>

                          {order.trackingNumber && (
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyTracking(
                                  order.id,
                                  order.trackingNumber
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-[11px] font-bold text-gray-800 transition cursor-pointer"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3 text-gray-600" />
                                  <span>Copy No.</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <div className="lg:col-span-8 space-y-3">
                      {(order.items || []).map((item, idx) => {
                        const qty = Math.max(
                          1,
                          Math.floor(toSafeNumber(item.qty, 1) || 1)
                        );
                        const unitPrice = Math.max(
                          0,
                          toSafeNumber(item.price, 0)
                        );
                        const lineTotal = unitPrice * qty;
                        const itemTargetId = item.productId || item._id;

                        return (
                          <div
                            key={`${orderCardKey}-item-${item._id || item.productId || "it"}-${idx}`}
                            className="border border-gray-200/80 rounded-xl p-3 bg-gray-50/60 hover:bg-white transition space-y-2.5"
                          >
                            <div className="flex items-center gap-3.5">
                              <Link
                                to={`/product/${itemTargetId}`}
                                className="w-16 h-16 sm:w-20 sm:h-20 bg-white rounded-xl p-1.5 border border-gray-200 flex items-center justify-center shrink-0"
                              >
                                <img
                                  src={item.image}
                                  alt={item.title}
                                  className="w-full h-full object-contain"
                                />
                              </Link>

                              <div className="min-w-0 flex-1">
                                <span className="text-[10px] font-extrabold uppercase text-orange-600">
                                  {item.brand || "ZD Mobile"}
                                </span>
                                <Link
                                  to={`/product/${itemTargetId}`}
                                  className="block text-xs sm:text-sm font-extrabold text-gray-900 hover:text-orange-600 truncate"
                                >
                                  {item.title}
                                </Link>
                                {(item.color || item.variant) && (
                                  <p className="text-[11px] text-gray-600 font-semibold mt-0.5">
                                    {[item.color, item.variant]
                                      .filter(Boolean)
                                      .join(" • ")}
                                  </p>
                                )}
                                <p className="text-[11px] text-gray-500 mt-0.5">
                                  Unit Price: ₹
                                  {unitPrice.toLocaleString("en-IN")} &bull;
                                  Qty: <strong>{qty}</strong>
                                </p>
                              </div>

                              <div className="text-right shrink-0">
                                <span className="text-[10px] text-gray-400 block">
                                  Subtotal
                                </span>
                                <span className="text-xs sm:text-sm font-black text-gray-900 tabular-nums">
                                  ₹{lineTotal.toLocaleString("en-IN")}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="lg:col-span-4 bg-orange-50/50 border border-orange-200/70 rounded-xl p-4 space-y-3 text-xs text-gray-700">
                      <div className="flex items-center justify-between border-b border-orange-200/60 pb-2">
                        <div className="flex items-center gap-2 font-extrabold text-gray-900">
                          {isPickup ? (
                            <>
                              <Store className="w-4 h-4 text-orange-600" />
                              <span>
                                {order.pickupBranchLabel || "Store Pickup"}
                              </span>
                            </>
                          ) : (
                            <>
                              <Truck className="w-4 h-4 text-orange-600" />
                              <span>All-India Delivery</span>
                            </>
                          )}
                        </div>
                        <Clock className="w-3.5 h-3.5 text-orange-600" />
                      </div>

                      <div className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <span>
                            {order.address}
                            {!isPickup &&
                            order.pincode &&
                            !String(order.address || "").includes(order.pincode)
                              ? ` (PIN: ${order.pincode})`
                              : ""}
                          </span>
                          {!isPickup && order.landmark && (
                            <p className="text-[11px] text-gray-600">
                              <strong>Landmark:</strong> {order.landmark}
                            </p>
                          )}
                          {!isPickup && order.deliveryPlace && (
                            <p className="text-[11px] text-gray-600">
                              <strong>Place:</strong> {order.deliveryPlace}
                            </p>
                          )}
                          {!isPickup && order.deliveryZone && (
                            <p className="text-[11px] text-gray-600">
                              <strong>Zone:</strong> {order.deliveryZone}
                            </p>
                          )}
                          {isPickup && order.pickupSlot && (
                            <p className="text-[11px] text-gray-600">
                              <strong>Slot:</strong> {order.pickupSlot}
                            </p>
                          )}
                        </div>
                      </div>

                      {(order.trackingNumber || order.courierPartner) &&
                        !isCancelled && (
                          <div className="bg-white border border-orange-200 rounded-lg p-2.5 space-y-1 text-[11px]">
                            <p className="font-extrabold uppercase tracking-wider text-orange-700 text-[10px]">
                              Tracking &amp; Courier
                            </p>
                            {order.trackingNumber && (
                              <p className="font-bold text-gray-900">
                                Tracking No.: {order.trackingNumber}
                              </p>
                            )}
                            {order.courierPartner && (
                              <p className="font-bold text-gray-800">
                                Courier Partner: {order.courierPartner}
                              </p>
                            )}
                          </div>
                        )}

                      {order.estimatedDelivery &&
                        !isCancelled &&
                        !isDelivered && (
                          <div className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                            Estimated: {order.estimatedDelivery}
                          </div>
                        )}

                      <div className="flex items-center gap-2">
                        <Package className="w-4 h-4 text-orange-600 shrink-0" />
                        <span>
                          <strong>{order.customerName}</strong> (
                          {order.customerPhone})
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-orange-600 shrink-0" />
                        <span>{formatPaymentMode(order)}</span>
                      </div>

                      {toSafeNumber(order.couponDiscount, 0) > 0 && (
                        <div className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                          Coupon Saved: ₹
                          {toSafeNumber(order.couponDiscount, 0).toLocaleString(
                            "en-IN"
                          )}
                        </div>
                      )}

                      {toSafeNumber(order.prepaidDiscount, 0) > 0 && (
                        <div className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                          Prepaid Discount: ₹
                          {toSafeNumber(
                            order.prepaidDiscount,
                            0
                          ).toLocaleString("en-IN")}
                        </div>
                      )}

                      {(toSafeNumber(order.couponDiscount, 0) > 0 ||
                        toSafeNumber(order.prepaidDiscount, 0) > 0) && (
                        <div className="text-[11px] font-semibold text-gray-700 bg-white border border-orange-100 rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                          <span>Discounted Subtotal</span>
                          <strong className="tabular-nums text-gray-900">
                            ₹
                            {toSafeNumber(
                              order.discountedSubtotal,
                              0
                            ).toLocaleString("en-IN")}
                          </strong>
                        </div>
                      )}

                      {order.orderNote && (
                        <p className="text-[11px] text-gray-600 bg-white/80 rounded-lg p-2 border border-orange-100">
                          <strong>Note:</strong> {order.orderNote}
                        </p>
                      )}

                      {isCancelled && (
                        <div className="space-y-2">
                          {order.cancelReason && (
                            <div className="text-[11px] text-red-800 bg-red-50 border border-red-200 rounded-lg p-2.5">
                              <strong className="block text-[10px] uppercase tracking-wider text-red-600">
                                Cancellation Reason
                              </strong>
                              <span>{order.cancelReason}</span>
                            </div>
                          )}

                          {showOnlineRefundNotice && (
                            <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                              <strong className="block text-[10px] uppercase tracking-wider text-amber-700">
                                Online Refund Timeline
                              </strong>
                              <span>
                                {String(
                                  order.paymentStatus || ""
                                ).toLowerCase() === "refunded"
                                  ? "Refund has been initiated via Razorpay and is typically credited within 5–7 working days."
                                  : "For cancelled online payments, refunds (once initiated) typically take 5–7 working days to credit to your original payment method."}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {!isCancelled && !isDelivered && (
                        <div className="pt-1 space-y-2">
                          <button
                            type="button"
                            disabled={!canEditShipping}
                            onClick={() => openEditShippingModal(order)}
                            className={`w-full py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                              canEditShipping
                                ? "border border-orange-300 bg-white text-orange-700 hover:bg-orange-100/70 cursor-pointer"
                                : "border border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed opacity-80"
                            }`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>
                              {canEditShipping
                                ? isPickup
                                  ? "Edit Phone / Pickup Slot"
                                  : "Edit Address / Phone"
                                : `Shipping Locked (${order.status})`}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={!canCancel}
                            onClick={() => openCancelModal(order)}
                            className={`w-full py-2 rounded-lg text-xs font-bold transition ${
                              canCancel
                                ? "border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                                : "border border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed opacity-80"
                            }`}
                          >
                            {canCancel
                              ? "Cancel Order"
                              : `Cannot Cancel (${order.status})`}
                          </button>

                          {!canCancel && (
                            <p className="text-[11px] text-gray-500 text-center">
                              This order is {order.status} and can no longer be
                              edited or cancelled.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Address / Phone Modal */}
      {editTargetOrder && (
        <div
          onClick={closeEditShippingModal}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
        >
          <form
            onSubmit={handleSaveShipping}
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg max-h-[90vh] rounded-2xl border border-gray-200 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div>
                <h2 className="text-sm sm:text-base font-black">
                  {editTargetOrder.fulfillmentMode === "pickup"
                    ? "Edit Phone / Pickup Details"
                    : "Edit Address / Phone"}{" "}
                  #{editTargetOrder.id}
                </h2>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Updates are allowed only before your order is shipped
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditShippingModal}
                disabled={submittingShipping}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
                aria-label="Close edit shipping modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-3 flex-1 text-xs sm:text-sm">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-gray-800">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={shippingForm.customerPhone}
                  onChange={(e) =>
                    setShippingForm((prev) => ({
                      ...prev,
                      customerPhone: e.target.value,
                    }))
                  }
                  placeholder="Enter 10-digit mobile number"
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs sm:text-sm text-gray-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                />
              </div>

              {editTargetOrder.fulfillmentMode === "pickup" ? (
                <>
                  <div className="rounded-xl bg-orange-50/70 border border-orange-200 p-3 text-[11px] text-orange-900">
                    Store pickup branch address cannot be changed online. To
                    switch pickup branch, please contact support.
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-gray-800">
                      Pickup Slot
                    </label>
                    <input
                      type="text"
                      value={shippingForm.pickupSlot}
                      onChange={(e) =>
                        setShippingForm((prev) => ({
                          ...prev,
                          pickupSlot: e.target.value,
                        }))
                      }
                      placeholder="e.g. Today 4 PM - 7 PM"
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs sm:text-sm text-gray-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-gray-800">
                      Delivery Address *
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={shippingForm.address}
                      onChange={(e) =>
                        setShippingForm((prev) => ({
                          ...prev,
                          address: e.target.value,
                        }))
                      }
                      placeholder="House/Flat No., Society, Street, Area"
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs sm:text-sm text-gray-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-gray-800">
                        Landmark
                      </label>
                      <input
                        type="text"
                        value={shippingForm.landmark}
                        onChange={(e) =>
                          setShippingForm((prev) => ({
                            ...prev,
                            landmark: e.target.value,
                          }))
                        }
                        placeholder="Near masjid, school, circle..."
                        className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs sm:text-sm text-gray-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-gray-800">
                        Pincode
                      </label>
                      <input
                        type="text"
                        maxLength={6}
                        value={shippingForm.pincode}
                        onChange={(e) =>
                          setShippingForm((prev) => ({
                            ...prev,
                            pincode: e.target.value
                              .replace(/\D/g, "")
                              .slice(0, 6),
                          }))
                        }
                        placeholder="e.g. 380021"
                        className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs sm:text-sm text-gray-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-gray-800">
                        Delivery Place / City
                      </label>
                      <input
                        type="text"
                        value={shippingForm.deliveryPlace}
                        onChange={(e) =>
                          setShippingForm((prev) => ({
                            ...prev,
                            deliveryPlace: e.target.value,
                          }))
                        }
                        placeholder="e.g. Ahmedabad"
                        className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs sm:text-sm text-gray-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-gray-800">
                        Delivery Zone / State
                      </label>
                      <input
                        type="text"
                        value={shippingForm.deliveryZone}
                        onChange={(e) =>
                          setShippingForm((prev) => ({
                            ...prev,
                            deliveryZone: e.target.value,
                          }))
                        }
                        placeholder="e.g. Gujarat"
                        className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs sm:text-sm text-gray-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="space-y-1">
                <label className="block text-xs font-bold text-gray-800">
                  Order Note
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={shippingForm.orderNote}
                  onChange={(e) =>
                    setShippingForm((prev) => ({
                      ...prev,
                      orderNote: e.target.value,
                    }))
                  }
                  placeholder="Optional delivery instructions..."
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs sm:text-sm text-gray-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                />
              </div>

              {shippingError && (
                <div className="flex items-center gap-2 text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{shippingError}</span>
                </div>
              )}

              {shippingSuccess && (
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{shippingSuccess}</span>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={closeEditShippingModal}
                disabled={submittingShipping}
                className="px-4 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-100 text-xs sm:text-sm font-bold text-gray-700 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingShipping}
                className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition cursor-pointer"
              >
                {submittingShipping ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {invoiceOrder &&
        invoiceMeta &&
        String(invoiceOrder.status || "").trim().toLowerCase() ===
          "delivered" &&
        createPortal(
          <div
            onClick={() => setInvoiceOrder(null)}
            className="zd-invoice-portal-root fixed inset-0 z-[999] bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="zd-invoice-print-sheet bg-white w-full max-w-3xl max-h-[92vh] rounded-2xl border border-gray-200 shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="zd-no-print px-5 py-3 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-orange-400">
                    ZD Mobile &amp; Accessories • Tax Invoice
                  </p>
                  <p className="text-xs text-slate-300">
                    Order #{invoiceMeta.orderNum} • Delivered Receipt
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(null)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
                  aria-label="Close invoice modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="zd-invoice-print-body p-4 sm:p-6 overflow-y-auto flex-1 bg-white text-black font-sans text-xs">
                <div className="text-center font-bold text-base leading-tight">
                  Tax Invoice
                </div>
                <div className="text-center text-[11px] mb-1">
                  Customer Copy
                </div>

                <table className="w-full border-collapse border border-black text-left">
                  <tbody>
                    <tr>
                      <td
                        rowSpan={3}
                        className="border border-black p-2 align-top w-1/2"
                      >
                        <div className="relative">
                          <img
                            src={SELLER_INFO.logoSrc}
                            alt={SELLER_INFO.name}
                            className="w-[45px] h-[28px] object-contain block float-left mb-1.5"
                          />
                          <div className="ml-[60px]">
                            <div className="font-bold text-sm leading-snug">
                              {SELLER_INFO.name}
                            </div>
                            {SELLER_INFO.addressLines.map((ln) => (
                              <div key={ln} className="leading-snug">
                                {ln}
                              </div>
                            ))}
                            <div className="leading-snug">
                              GSTIN/UIN: {SELLER_INFO.gstin}
                            </div>
                            <div className="leading-snug">
                              State Name : {SELLER_INFO.state}, Code :{" "}
                              {SELLER_INFO.stateCode}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="border border-black px-2 py-1 align-top text-[11px] w-1/4">
                        Invoice No.
                        <div className="text-[13px] font-bold">
                          {invoiceMeta.orderNum}
                        </div>
                      </td>
                      <td className="border border-black px-2 py-1 align-top text-[11px] w-1/4">
                        Dated
                        <div className="text-[13px] font-bold">
                          {invoiceMeta.invoiceDate}
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black px-2 py-1 align-top text-[11px]">
                        Mode/Terms of Payment
                        <div className="text-[13px] font-bold">
                          {formatPaymentMode(invoiceOrder) === "-"
                            ? ""
                            : formatPaymentMode(invoiceOrder)}
                        </div>
                      </td>
                      <td className="border border-black px-2 py-1 align-top text-[11px]">
                        Delivery Note
                        <div className="text-[13px] font-bold" />
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black px-2 py-1 align-top text-[11px]">
                        Buyer&apos;s Order No.
                        <div className="text-[13px] font-bold" />
                      </td>
                      <td className="border border-black px-2 py-1 align-top text-[11px]">
                        Destination
                        <div className="text-[13px] font-bold" />
                      </td>
                    </tr>
                    <tr>
                      <td
                        colSpan={3}
                        className="border border-black p-2 align-top"
                      >
                        <div className="text-[11px]">Consignee (Ship to)</div>
                        <div className="font-bold">
                          {String(
                            invoiceOrder.customerName || "-"
                          ).toUpperCase()}
                        </div>
                        <div>{invoiceOrder.customerPhone || ""}</div>
                        {invoiceMeta.addressLines.map((ln) => (
                          <div key={ln} className="text-[11px]">
                            {ln}
                          </div>
                        ))}
                        <div>
                          State Name : {SELLER_INFO.state}, Code :{" "}
                          {SELLER_INFO.stateCode}
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td
                        colSpan={3}
                        className="border border-black p-2 align-top"
                      >
                        <div className="text-[11px]">Buyer (Bill to)</div>
                        <div className="font-bold">
                          {String(
                            invoiceOrder.customerName || "-"
                          ).toUpperCase()}
                        </div>
                        <div>{invoiceOrder.customerPhone || ""}</div>
                        {invoiceMeta.addressLines.map((ln) => (
                          <div key={ln} className="text-[11px]">
                            {ln}
                          </div>
                        ))}
                        <div>
                          State Name : {SELLER_INFO.state}, Code :{" "}
                          {SELLER_INFO.stateCode}
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-black border-t-0 min-w-[560px]">
                    <thead>
                      <tr className="bg-gray-100 text-xs">
                        <th className="border border-black p-1.5 text-center">
                          SI No.
                        </th>
                        <th className="border border-black p-1.5 text-left">
                          Description of Goods
                        </th>
                        <th className="border border-black p-1.5 text-left">
                          HSN/SAC
                        </th>
                        <th className="border border-black p-1.5 text-right">
                          Quantity
                        </th>
                        <th className="border border-black p-1.5 text-right">
                          Rate
                        </th>
                        <th className="border border-black p-1.5 text-center">
                          per
                        </th>
                        <th className="border border-black p-1.5 text-center">
                          Disc. %
                        </th>
                        <th className="border border-black p-1.5 text-right">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoiceMeta.rows.map((r, idx) => (
                        <tr key={r.key}>
                          <td className="border border-black p-1.5 text-center align-top">
                            {idx + 1}
                          </td>
                          <td className="border border-black p-1.5 align-top">
                            <div className="font-bold">{r.title}</div>
                            {r.spec && (
                              <div className="text-[11px] text-gray-700">
                                {r.spec}
                              </div>
                            )}
                            {r.batchLines.map((b) => (
                              <div
                                key={b}
                                className="text-[11px] text-gray-700"
                              >
                                {b}
                              </div>
                            ))}
                          </td>
                          <td className="border border-black p-1.5 align-top">
                            {SELLER_INFO.hsn}
                          </td>
                          <td className="border border-black p-1.5 text-right align-top font-bold">
                            {r.qty} PC
                          </td>
                          <td className="border border-black p-1.5 text-right align-top">
                            {fmtAmount(r.price)}
                          </td>
                          <td className="border border-black p-1.5 text-center align-top">
                            PC
                          </td>
                          <td className="border border-black p-1.5 text-center align-top" />
                          <td className="border border-black p-1.5 text-right align-top font-bold">
                            {fmtAmount(r.lineTotal)}
                          </td>
                        </tr>
                      ))}

                      {invoiceMeta.deliveryFee > 0 && (
                        <tr>
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5 font-bold">
                            Delivery Fee
                          </td>
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5 text-right font-bold">
                            {fmtAmount(invoiceMeta.deliveryFee)}
                          </td>
                        </tr>
                      )}

                      {invoiceMeta.couponDiscount > 0 && (
                        <tr>
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5 font-bold">
                            Less: Coupon (
                            {invoiceOrder.couponCode || "Coupon"})
                          </td>
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5 text-right font-bold">
                            -{fmtAmount(invoiceMeta.couponDiscount)}
                          </td>
                        </tr>
                      )}

                      {invoiceMeta.prepaidDiscount > 0 && (
                        <tr>
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5 font-bold">
                            Less: Prepaid Discount
                          </td>
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5" />
                          <td className="border border-black p-1.5 text-right font-bold">
                            -{fmtAmount(invoiceMeta.prepaidDiscount)}
                          </td>
                        </tr>
                      )}

                      <tr>
                        <td
                          colSpan={3}
                          className="border border-black p-1.5 text-right"
                        >
                          Total
                        </td>
                        <td className="border border-black p-1.5 text-right font-bold">
                          {invoiceMeta.totalQty} PC
                        </td>
                        <td colSpan={3} className="border border-black p-1.5" />
                        <td className="border border-black p-1.5 text-right font-bold text-sm">
                          ₹{fmtAmount(invoiceMeta.grandTotal)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <table className="w-full border-collapse border border-black border-t-0">
                  <tbody>
                    <tr>
                      <td className="border border-black px-2 py-1.5 align-top">
                        <div className="text-[11px]">
                          Amount Chargeable (in words)
                        </div>
                        <div className="font-bold text-[13px]">
                          {amountInWords(invoiceMeta.grandTotal)}
                        </div>
                      </td>
                      <td className="border border-black px-2 py-1.5 text-right text-[11px] align-top">
                        E. &amp; O.E
                      </td>
                    </tr>
                  </tbody>
                </table>

                <table className="w-full border-collapse border border-black border-t-0">
                  <thead>
                    <tr className="text-xs">
                      <th className="border border-black p-1.5 text-left">
                        HSN/SAC
                      </th>
                      <th className="border border-black p-1.5 text-right">
                        Taxable Value
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-black p-1.5">
                        {SELLER_INFO.hsn}
                      </td>
                      <td className="border border-black p-1.5 text-right">
                        {fmtAmount(invoiceMeta.grandTotal)}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black p-1.5 text-right font-bold">
                        Total
                      </td>
                      <td className="border border-black p-1.5 text-right font-bold">
                        {fmtAmount(invoiceMeta.grandTotal)}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="border border-black border-t-0 p-2">
                  <div>
                    Tax Amount (in words) : <strong>NIL</strong>
                  </div>
                  <div className="mt-2 font-bold">Declaration</div>
                  <div className="font-bold">Terms &amp; Conditions</div>
                  <ul className="mt-1 mb-0 pl-4 list-disc text-[11px] leading-relaxed">
                    {INVOICE_TERMS.map((term) => (
                      <li key={term}>{term}</li>
                    ))}
                  </ul>
                  <div className="text-right mt-3.5">
                    <div className="font-bold">for {SELLER_INFO.name}</div>
                    <div className="mt-7 text-[11px]">Authorised Signatory</div>
                  </div>
                </div>

                <p className="text-center text-xs mt-2.5 mb-0">
                  This is a Computer Generated Invoice
                </p>
              </div>

              <div className="zd-no-print px-5 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(null)}
                  className="px-4 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-100 text-xs sm:text-sm font-bold text-gray-700 transition cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs sm:text-sm font-bold transition cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print / Save Bill</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {cancelTargetOrder && (
        <div
          onClick={closeCancelModal}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
        >
          <form
            onSubmit={handlePrepareCancel}
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg max-h-[90vh] rounded-2xl border border-gray-200 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div>
                <h2 className="text-sm sm:text-base font-black">
                  Cancel Order #{cancelTargetOrder.id}
                </h2>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Please select a reason for cancelling this order
                </p>
              </div>
              <button
                type="button"
                onClick={closeCancelModal}
                disabled={submittingCancel}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
                aria-label="Close cancel modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-2.5 flex-1">
              {isOnlinePaidOrder(cancelTargetOrder) && (
                <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
                  <strong className="block text-[10px] uppercase tracking-wider text-amber-700">
                    Online Payment Refund Info
                  </strong>
                  <span>
                    If paid online, any refund initiated will typically be
                    credited to your original payment source within 5–7 working
                    days.
                  </span>
                </div>
              )}

              <div className="space-y-2">
                {CANCEL_REASONS.map((reason) => {
                  const active = selectedReason === reason;
                  return (
                    <label
                      key={reason}
                      className={`flex items-start gap-3 p-3 rounded-xl border text-xs sm:text-sm cursor-pointer transition ${
                        active
                          ? "border-orange-500 bg-orange-50/70 text-gray-900 font-bold"
                          : "border-gray-200 hover:border-gray-300 bg-white text-gray-700 font-medium"
                      }`}
                    >
                      <input
                        type="radio"
                        name="cancelReason"
                        value={reason}
                        checked={active}
                        onChange={() => {
                          setSelectedReason(reason);
                          setReasonError("");
                        }}
                        className="mt-0.5 accent-orange-600 cursor-pointer"
                      />
                      <span className="leading-snug">{reason}</span>
                    </label>
                  );
                })}
              </div>

              {selectedReason === OTHER_REASON_OPTION && (
                <div className="pt-1 space-y-1.5">
                  <label
                    htmlFor="custom-cancel-reason"
                    className="block text-xs font-bold text-gray-800"
                  >
                    Enter your reason
                  </label>
                  <textarea
                    id="custom-cancel-reason"
                    rows={3}
                    maxLength={300}
                    value={customReason}
                    onChange={(e) => {
                      setCustomReason(e.target.value);
                      setReasonError("");
                    }}
                    placeholder="For example: No one will be available to receive the parcel, or I want to change the model..."
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs sm:text-sm text-gray-900 placeholder:text-gray-400 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                  />
                </div>
              )}

              {reasonError && (
                <div className="flex items-center gap-2 text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{reasonError}</span>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={closeCancelModal}
                disabled={submittingCancel}
                className="px-4 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-100 text-xs sm:text-sm font-bold text-gray-700 transition cursor-pointer"
              >
                Keep Order
              </button>

              <button
                type="submit"
                disabled={submittingCancel}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition cursor-pointer"
              >
                Continue to Confirm
              </button>
            </div>
          </form>
        </div>
      )}

      {pendingCancelPayload && (
        <div
          onClick={() => !submittingCancel && setPendingCancelPayload(null)}
          className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-md rounded-2xl border border-gray-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 bg-red-600 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="text-sm sm:text-base font-black">
                  Confirm Cancellation
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingCancelPayload(null)}
                disabled={submittingCancel}
                className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition cursor-pointer"
                aria-label="Close confirmation popup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs sm:text-sm text-gray-700">
              <p>
                Are you sure you want to mark{" "}
                <strong className="text-gray-900">
                  Order #{pendingCancelPayload.order.id}
                </strong>{" "}
                as{" "}
                <strong className="text-red-600">
                  {pendingCancelPayload.newStatus}
                </strong>
                ?
              </p>

              <div className="rounded-xl bg-gray-50 border border-gray-200 p-3 text-xs">
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
                  Selected Reason
                </span>
                <span className="font-bold text-gray-900 mt-0.5 block">
                  {pendingCancelPayload.reason}
                </span>
              </div>

              {isOnlinePaidOrder(pendingCancelPayload.order) && (
                <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                  Online payment refunds (once initiated via Razorpay) typically
                  take 5–7 working days to reflect in your account.
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingCancelPayload(null)}
                disabled={submittingCancel}
                className="px-4 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-100 text-xs sm:text-sm font-bold text-gray-700 transition cursor-pointer"
              >
                No, Go Back
              </button>

              <button
                type="button"
                onClick={handleConfirmedStatusUpdate}
                disabled={submittingCancel}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition cursor-pointer"
              >
                {submittingCancel ? "Updating..." : "Yes, Cancel Order"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Orders;