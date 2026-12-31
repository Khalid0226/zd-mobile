import React, { useState, useEffect, useMemo, useRef } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import {
  Trash2,
  Plus,
  Minus,
  ShoppingBag,
  Store,
  Truck,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Tag,
  Bookmark,
  Clock,
  BadgePercent,
  ShoppingCart,
  CreditCard,
  Smartphone,
  Banknote,
  Building2,
  Receipt,
  MapPin,
  LogIn,
  X,
  Sparkles,
} from "lucide-react";
import api, { setStoredAuthToken } from "../api/axios";

const DEFAULT_PINCODE = "380021";
const RAZORPAY_SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
const COD_MAX_ITEM_PRICE = 999;

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;
const isValidObjectId = (val) => OBJECT_ID_REGEX.test(String(val || "").trim());

const PICKUP_BRANCHES = [
  {
    id: "gomtipur",
    label: "Gomtipur Branch, Ahmedabad",
    shortLabel: "Gomtipur Pickup",
    storeName: "ZD Mobile Store, Gomtipur (Ahmedabad)",
    address: "Gomtipur, Ahmedabad, Gujarat",
  },
  {
    id: "kheda",
    label: "Kheda Branch",
    shortLabel: "Kheda Pickup",
    storeName: "ZD Mobile Store, Kheda",
    address: "Kheda, Gujarat",
  },
];

const PAYMENT_OPTIONS = [
  {
    id: "UPI (GPay / PhonePe / Paytm)",
    title: "UPI Apps (GPay, PhonePe, Paytm, BHIM)",
    subtitle: "Instant online payment via Razorpay UPI • Eligible for Prepaid Offer",
    icon: Smartphone,
    isOnlineRazorpay: true,
    razorpayMethod: "upi",
    isCod: false,
  },
  {
    id: "Cash on Delivery / Pickup",
    title: "Pay on Delivery / Store Pickup",
    subtitle:
      "Available only for orders up to ₹999 (incl. delivery) • No Prepaid Discount",
    icon: Banknote,
    isOnlineRazorpay: false,
    isCod: true,
  },
  {
    id: "Credit / Debit Card",
    title: "Credit or Debit Card",
    subtitle: "Visa, Mastercard, RuPay • Eligible for Prepaid Offer",
    icon: CreditCard,
    isOnlineRazorpay: true,
    razorpayMethod: "card",
    isCod: false,
  },
  {
    id: "Net Banking",
    title: "Net Banking",
    subtitle: "Major Indian banks supported • Eligible for Prepaid Offer",
    icon: Building2,
    isOnlineRazorpay: true,
    razorpayMethod: "netbanking",
    isCod: false,
  },
];

const CHECKOUT_STEPS = [
  { step: 1, label: "Summary" },
  { step: 2, label: "Delivery" },
  { step: 3, label: "Payment" },
];

const REGION_BY_FIRST_DIGIT = {
  "1": { place: "North India", zone: "North Zone", days: "4–6 days", fee: 99 },
  "2": { place: "UP / North India", zone: "North Zone", days: "4–6 days", fee: 99 },
  "3": { place: "Gujarat / West India", zone: "West Zone", days: "3–5 days", fee: 89 },
  "4": { place: "Maharashtra / West India", zone: "West Zone", days: "4–6 days", fee: 99 },
  "5": { place: "South India", zone: "South Zone", days: "4–6 days", fee: 99 },
  "6": { place: "South India", zone: "South Zone", days: "4–6 days", fee: 99 },
  "7": { place: "East / North-East India", zone: "East Zone", days: "5–7 days", fee: 99 },
  "8": { place: "Bihar / Jharkhand", zone: "East Zone", days: "4–6 days", fee: 99 },
  "9": { place: "Special Postal Zone", zone: "Special Zone", days: "5–7 days", fee: 99 },
};

const toNonNegInt = (val, fallback = 0) => {
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? Math.floor(num) : fallback;
};

const getItemPrice = (item) =>
  Number(item?.price ?? item?.sellingPrice ?? item?.offerPrice ?? 0) || 0;

const getItemMrp = (item) => {
  const price = getItemPrice(item);
  const mrp = Number(item?.mrp ?? item?.originalPrice ?? price) || price;
  return mrp > price ? mrp : price;
};

const isPrepaidPaymentOption = (option) => {
  if (!option) return false;
  if (option.isCod) return false;
  if (option.isOnlineRazorpay) return true;
  const id = String(option.id || option || "").toLowerCase();
  return (
    id.includes("upi") ||
    id.includes("card") ||
    id.includes("net banking") ||
    id.includes("netbanking") ||
    id.includes("razorpay") ||
    id.includes("prepaid")
  );
};

const resolvePrepaidConfig = (line, catalogList = []) => {
  const pid = String(line?._itemId || line?.productId || line?._id || "").trim();
  const matchedCatalog = Array.isArray(catalogList)
    ? catalogList.find((p) => String(p?._id || p?.id || "") === pid)
    : null;

  const raw =
    line?.prepaidDiscount && typeof line.prepaidDiscount === "object"
      ? line.prepaidDiscount
      : matchedCatalog?.prepaidDiscount &&
        typeof matchedCatalog.prepaidDiscount === "object"
        ? matchedCatalog.prepaidDiscount
        : null;

  if (!raw || !raw.enabled) return null;

  const discountType = raw.discountType === "percent" ? "percent" : "flat";
  const rawVal = Math.max(0, Number(raw.discountValue) || 0);
  const discountValue =
    discountType === "percent" ? Math.min(100, rawVal) : rawVal;

  if (discountValue <= 0) return null;

  return {
    enabled: true,
    discountType,
    discountValue,
    minOrderValue: Math.max(0, Number(raw.minOrderValue) || 0),
    maxDiscount: Math.max(0, Number(raw.maxDiscount) || 0),
  };
};

const computeLinePrepaidDiscount = (cfg, lineSubtotal) => {
  if (!cfg || !cfg.enabled || lineSubtotal <= 0) return 0;
  if (cfg.minOrderValue > 0 && lineSubtotal < cfg.minOrderValue) return 0;

  let discount =
    cfg.discountType === "percent"
      ? (lineSubtotal * cfg.discountValue) / 100
      : cfg.discountValue;

  if (cfg.maxDiscount > 0) {
    discount = Math.min(discount, cfg.maxDiscount);
  }

  return Math.max(0, Math.min(lineSubtotal, Math.round(discount)));
};

const isPcOrLaptopItem = (item) => {
  const metaText = [
    item?.category,
    item?.subCategory,
    item?.type,
    item?.title,
    item?.name,
    item?.processor,
    item?.ssd,
    item?.gpu,
  ]
    .filter((v) => typeof v === "string")
    .join(" ")
    .toLowerCase();

  return /\b(laptop|pc|desktop|macbook|thinkpad|ideapad|pavilion|rog|nitro|predator|vivobook|zenbook|inspiron|latitude|ssd|rtx|gtx|ryzen|core i[3579])\b/.test(
    metaText
  );
};

const getItemColorValue = (item) =>
  String(item?.color || item?.colour || item?.selectedColor || "").trim();

const getItemRawVariantValue = (item) => {
  const explicit = String(
    item?.variant || item?.selectedVariant || item?.storage || item?.ram || ""
  ).trim();
  if (explicit) return explicit;
  const ram = String(item?.ram || "").trim();
  const rom = String(item?.rom || item?.storage || "").trim();
  return [ram, rom].filter(Boolean).join(" + ");
};

const getItemVariantLabel = (item) => {
  const storageOrRam = [item?.ram, item?.ssd || item?.storage || item?.rom]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean)
    .join(" / ");

  const rawList = [
    item?.variant || item?.selectedVariant,
    item?.processor,
    storageOrRam,
    item?.gpu,
    item?.screen || item?.display,
    item?.color || item?.colour || item?.selectedColor,
    item?.smellVariant,
    item?.volumeLabel,
  ];

  const uniqueParts = [];
  const seen = new Set();

  for (const val of rawList) {
    if (typeof val !== "string") continue;
    const clean = val.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      uniqueParts.push(clean);
    }
  }

  return uniqueParts.join(" • ");
};

const getCanonicalLineKey = (item, idx = 0) => {
  if (item?._lineKey) return String(item._lineKey).trim();
  if (item?.lineKey) return String(item.lineKey).trim();
  const baseId = String(item?.productId || item?._id || `item_${idx}`).trim();
  const variant = [
    item?.variant || item?.storage || item?.ram || item?.selectedVariant || "",
    item?.color ||
      item?.colour ||
      item?.selectedColor ||
      item?.smellVariant ||
      item?.volumeLabel ||
      "",
  ]
    .map((s) => String(s || "").trim().toLowerCase())
    .filter(Boolean)
    .join("|");
  const price = getItemPrice(item);
  return `${baseId}__${variant}__${price}`;
};

const resolveItemMaxStock = (item, catalogList = []) => {
  const pid = String(item?.productId || item?._id || item?.id || "").trim();
  const matchedCatalog = Array.isArray(catalogList)
    ? catalogList.find((p) => String(p?._id || p?.id || "") === pid)
    : null;

  const source = matchedCatalog || item;
  const hasStockField =
    source?.stock !== undefined &&
    source?.stock !== null &&
    String(source?.stock).trim() !== "";

  if (!hasStockField) return null;

  let stockLimit = Math.max(0, toNonNegInt(source.stock, 0));

  const smellName = String(item?.smellVariant || item?.color || "")
    .trim()
    .toLowerCase();
  const volumeLabel = String(item?.volumeLabel || item?.variant || "")
    .trim()
    .toLowerCase();

  if (
    smellName &&
    Array.isArray(source?.smellVariants) &&
    source.smellVariants.length > 0
  ) {
    const matchedSmell = source.smellVariants.find(
      (sv) => String(sv?.name || "").trim().toLowerCase() === smellName
    );
    if (matchedSmell) {
      if (
        Array.isArray(matchedSmell.volumeOptions) &&
        matchedSmell.volumeOptions.length > 0
      ) {
        const matchedVol = matchedSmell.volumeOptions.find(
          (v) => String(v?.label || "").trim().toLowerCase() === volumeLabel
        );
        if (
          matchedVol &&
          matchedVol.stock !== undefined &&
          matchedVol.stock !== null
        ) {
          return Math.max(0, toNonNegInt(matchedVol.stock, 0));
        }
      }
      if (matchedSmell.stock !== undefined && matchedSmell.stock !== null) {
        return Math.max(0, toNonNegInt(matchedSmell.stock, 0));
      }
    }
  }

  const colorName = getItemColorValue(item).toLowerCase();
  const variantLabel = getItemRawVariantValue(item).toLowerCase();

  if (colorName && Array.isArray(source?.colorOptions)) {
    const matchedCol = source.colorOptions.find(
      (c) =>
        String(c?.name || c?.color || "")
          .trim()
          .toLowerCase() === colorName
    );
    if (matchedCol) {
      if (
        matchedCol.stock !== undefined &&
        matchedCol.stock !== null &&
        String(matchedCol.stock).trim() !== ""
      ) {
        stockLimit = Math.min(
          stockLimit,
          Math.max(0, toNonNegInt(matchedCol.stock, 0))
        );
      }
      if (variantLabel && Array.isArray(matchedCol.ramRomOptions)) {
        const matchedRam = matchedCol.ramRomOptions.find((r) => {
          const rLbl = String(
            r?.label || [r?.ram, r?.rom].filter(Boolean).join(" + ") || ""
          )
            .trim()
            .toLowerCase();
          return rLbl === variantLabel;
        });
        if (
          matchedRam &&
          matchedRam.stock !== undefined &&
          matchedRam.stock !== null &&
          String(matchedRam.stock).trim() !== ""
        ) {
          stockLimit = Math.min(
            stockLimit,
            Math.max(0, toNonNegInt(matchedRam.stock, 0))
          );
        }
      }
      return stockLimit;
    }
  }

  if (variantLabel && Array.isArray(source?.variants)) {
    const matchedVariant = source.variants.find(
      (v) =>
        v &&
        typeof v === "object" &&
        String(v.label || v.name || "")
          .trim()
          .toLowerCase() === variantLabel
    );
    if (
      matchedVariant &&
      matchedVariant.stock !== undefined &&
      matchedVariant.stock !== null &&
      String(matchedVariant.stock).trim() !== ""
    ) {
      stockLimit = Math.min(
        stockLimit,
        Math.max(0, toNonNegInt(matchedVariant.stock, 0))
      );
    }
  }

  return stockLimit;
};

const extractProductsList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.products)) return data.products;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.products)) return data.data.products;
  return [];
};

const computeCouponDiscount = (coupon, eligibleSubtotal) => {
  if (!coupon || eligibleSubtotal <= 0) return 0;
  const minOrder = Math.max(0, Number(coupon.minOrderValue) || 0);
  if (eligibleSubtotal < minOrder) return 0;

  const value = Math.max(0, Number(coupon.discountValue) || 0);
  if (value <= 0) return 0;

  if (coupon.discountType === "percent") {
    const raw = (eligibleSubtotal * value) / 100;
    const cap = Math.max(0, Number(coupon.maxDiscount) || 0);
    const capped = cap > 0 ? Math.min(raw, cap) : raw;
    return Math.min(eligibleSubtotal, Math.round(capped));
  }

  return Math.min(eligibleSubtotal, Math.round(value));
};

const getAllIndiaDeliveryEstimate = (rawPincode = "") => {
  const pin = String(rawPincode).replace(/\D/g, "").slice(0, 6);
  const isComplete = pin.length === 6 && !pin.startsWith("0");

  if (!isComplete) {
    const baseFee = 49;
    return {
      pin,
      isComplete: false,
      place: "",
      zone: "All India",
      daysLabel: "Enter a 6-digit pincode",
      fee: baseFee,
      baseFee,
    };
  }

  let matched = {
    place: `All India (${pin})`,
    zone: "All India",
    days: "4–6 days",
    fee: 99,
  };

  if (pin.startsWith("380")) {
    matched = { place: "Ahmedabad", zone: "Ahmedabad Zone", days: "Same-day / 1–2 days", fee: 49 };
  } else if (pin.startsWith("387")) {
    matched = { place: "Kheda", zone: "Kheda / Gujarat", days: "1–2 days", fee: 59 };
  } else if (/^(36|37|38|39)/.test(pin)) {
    matched = { place: "Gujarat", zone: "Gujarat Zone", days: "2–3 days", fee: 69 };
  } else if (pin.startsWith("110")) {
    matched = { place: "New Delhi", zone: "Delhi NCR", days: "3–5 days", fee: 79 };
  } else if (pin.startsWith("400")) {
    matched = { place: "Mumbai", zone: "Maharashtra", days: "3–5 days", fee: 79 };
  } else if (pin.startsWith("560")) {
    matched = { place: "Bengaluru", zone: "Karnataka", days: "3–5 days", fee: 79 };
  } else if (pin.startsWith("500")) {
    matched = { place: "Hyderabad", zone: "Telangana", days: "3–5 days", fee: 79 };
  } else if (pin.startsWith("600")) {
    matched = { place: "Chennai", zone: "Tamil Nadu", days: "3–5 days", fee: 79 };
  } else if (pin.startsWith("700")) {
    matched = { place: "Kolkata", zone: "West Bengal", days: "4–5 days", fee: 79 };
  } else if (REGION_BY_FIRST_DIGIT[pin[0]]) {
    matched = REGION_BY_FIRST_DIGIT[pin[0]];
  }

  return {
    pin,
    isComplete: true,
    place: matched.place,
    zone: matched.zone,
    daysLabel: matched.days,
    fee: matched.fee,
    baseFee: matched.fee,
  };
};

const isUserLoggedIn = (u) => {
  if (!u || typeof u !== "object") return false;
  return Boolean(u._id || u.id || u.email || u.phone || u.name);
};

const resolveSessionUser = async () => {
  const endpoints = ["/auth/me", "/me", "/users/me"];
  for (const url of endpoints) {
    try {
      const { data } = await api.get(url);
      if (data?.token) {
        setStoredAuthToken(data.token);
      }
      const candidate = data?.user || data?.data || data;
      if (isUserLoggedIn(candidate)) {
        return candidate;
      }
    } catch {
      // Try next endpoint
    }
  }
  return null;
};

const loadRazorpayCheckoutScript = () =>
  new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }

    const existing = document.querySelector(
      `script[src="${RAZORPAY_SCRIPT_SRC}"]`
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)), {
        once: true,
      });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = RAZORPAY_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

const Cart = ({
  cart = [],
  user = null,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onAddToCart,
  onPlaceOrder,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeStep, setActiveStep] = useState(1);
  const [fulfillmentMode, setFulfillmentMode] = useState("pickup");
  const [pickupBranch, setPickupBranch] = useState(PICKUP_BRANCHES[0].id);
  const [pickupSlot, setPickupSlot] = useState("Within 1 Hour (Express)");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [pincode, setPincode] = useState(DEFAULT_PINCODE);
  const [landmark, setLandmark] = useState("");
  const [address, setAddress] = useState("");
  const [orderNote, setOrderNote] = useState("");
  const [paymentMethod, setPaymentMethod] = useState(PAYMENT_OPTIONS[0].id);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCouponCode, setAppliedCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponMessage, setCouponMessage] = useState("");
  const [savedItems, setSavedItems] = useState([]);
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [sessionUser, setSessionUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [addedId, setAddedId] = useState(null);
  const [orderSuccess, setOrderSuccess] = useState(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [pendingQtyKey, setPendingQtyKey] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showPrepaidPromptModal, setShowPrepaidPromptModal] = useState(false);
  const [pendingCodSubmit, setPendingCodSubmit] = useState(false);

  const qtyLockRef = useRef(new Set());

  const effectiveUser = isUserLoggedIn(user) ? user : sessionUser;
  const loggedIn = isUserLoggedIn(effectiveUser);

  useEffect(() => {
    if (!loggedIn || !effectiveUser) return;
    setCustomerName((prev) => prev || effectiveUser.name || "");
    setCustomerPhone((prev) => prev || effectiveUser.phone || "");
    setCustomerEmail((prev) => prev || effectiveUser.email || "");
    setPincode((prev) => {
      if (prev && prev !== DEFAULT_PINCODE) return prev;
      return String(effectiveUser.pincode || DEFAULT_PINCODE)
        .replace(/\D/g, "")
        .slice(0, 6);
    });
    setLandmark((prev) => prev || effectiveUser.landmark || "");
    setAddress((prev) => {
      if (prev) return prev;
      return typeof effectiveUser.address === "string"
        ? effectiveUser.address
        : "";
    });
  }, [loggedIn, effectiveUser]);

  useEffect(() => {
    let active = true;
    const syncSession = async () => {
      if (isUserLoggedIn(user)) {
        if (active) setCheckingSession(false);
        return;
      }
      setCheckingSession(true);
      const fetched = await resolveSessionUser();
      if (active) {
        if (fetched) {
          setSessionUser(fetched);
        }
        setCheckingSession(false);
      }
    };
    syncSession();
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!checkingSession && !loggedIn && activeStep > 1) {
      setActiveStep(1);
    }
  }, [checkingSession, loggedIn, activeStep]);

  useEffect(() => {
    let active = true;
    const fetchAddons = async () => {
      try {
        const { data } = await api.get("/products", {
          params: { _t: Date.now() },
        });
        const list = extractProductsList(data);
        if (active) {
          setCatalogProducts(list);
        }
      } catch {
        if (active) setCatalogProducts([]);
      }
    };
    fetchAddons();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!showLoginModal && !showPrepaidPromptModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [showLoginModal, showPrepaidPromptModal]);

  const selectedBranchObj =
    PICKUP_BRANCHES.find((b) => b.id === pickupBranch) || PICKUP_BRANCHES[0];

  const cartLines = useMemo(
    () =>
      (Array.isArray(cart) ? cart : []).map((item, idx) => {
        const rawQty = Math.max(1, Number(item?.qty || 1));
        const maxStock = resolveItemMaxStock(item, catalogProducts);
        const isOutOfStock = maxStock !== null && maxStock <= 0;
        const effectiveMaxQty =
          maxStock === null ? null : maxStock <= 0 ? 1 : maxStock;
        const qty =
          effectiveMaxQty !== null ? Math.min(rawQty, effectiveMaxQty) : rawQty;
        const unitPrice = getItemPrice(item);
        const unitMrp = getItemMrp(item);
        const variantLabel = getItemVariantLabel(item);
        const rawVariantValue = getItemRawVariantValue(item);
        const colorValue = getItemColorValue(item);
        const lineKey = getCanonicalLineKey(item, idx);
        const rawProductId = String(
          item?.productId || item?._id || item?.id || ""
        ).trim();
        const itemId = rawProductId || lineKey;
        const actionId = lineKey;
        const lineTotal = unitPrice * qty;
        const prepaidCfg = resolvePrepaidConfig(
          { ...item, _itemId: itemId },
          catalogProducts
        );
        const prepaidLineDiscount = computeLinePrepaidDiscount(
          prepaidCfg,
          lineTotal
        );

        return {
          ...item,
          _lineKey: lineKey,
          _itemId: itemId,
          _hasValidProductId: isValidObjectId(rawProductId),
          _actionId: actionId,
          _variantLabel: variantLabel,
          _rawVariantValue: rawVariantValue,
          _colorValue: colorValue,
          _isPcLaptop: isPcOrLaptopItem(item),
          _maxStock: maxStock,
          _isOutOfStock: isOutOfStock,
          _qty: qty,
          _unitPrice: unitPrice,
          _unitMrp: unitMrp,
          _lineTotal: lineTotal,
          _lineMrpTotal: unitMrp * qty,
          _prepaidCfg: prepaidCfg,
          _prepaidLineDiscount: prepaidLineDiscount,
        };
      }),
    [cart, catalogProducts]
  );

  const availableProductCoupons = useMemo(() => {
    const seen = new Set();
    const list = [];

    for (const line of cartLines) {
      const matchedCatalog = catalogProducts.find(
        (p) => String(p?._id || p?.id || "") === line._itemId
      );
      const rawCoupons =
        Array.isArray(line?.coupons) && line.coupons.length > 0
          ? line.coupons
          : Array.isArray(matchedCatalog?.coupons)
            ? matchedCatalog.coupons
            : [];

      for (const c of rawCoupons) {
        if (!c || typeof c !== "object" || c.isActive === false) continue;
        const code = String(c.code || "").trim().toUpperCase();
        if (!code || seen.has(code)) continue;
        seen.add(code);
        list.push({
          code,
          discountType: c.discountType === "percent" ? "percent" : "flat",
          discountValue: Math.max(0, Number(c.discountValue) || 0),
          minOrderValue: Math.max(0, Number(c.minOrderValue) || 0),
          maxDiscount: Math.max(0, Number(c.maxDiscount) || 0),
          eligibleSubtotal: line._lineTotal,
          productTitle: line.title || line.name || "Product",
        });
      }
    }

    return list;
  }, [cartLines, catalogProducts]);

  const totalItems = cartLines.reduce((sum, line) => sum + line._qty, 0);
  const subtotal = cartLines.reduce((sum, line) => sum + line._lineTotal, 0);
  const mrpTotal = cartLines.reduce((sum, line) => sum + line._lineMrpTotal, 0);

  useEffect(() => {
    if (!appliedCouponCode) return;
    const matched = availableProductCoupons.find(
      (c) => c.code === appliedCouponCode
    );
    if (!matched) {
      setAppliedCouponCode("");
      setCouponDiscount(0);
      setCouponMessage("Coupon removed — no longer eligible for current cart.");
      return;
    }
    const eligibleBase = Math.max(matched.eligibleSubtotal, subtotal);
    const nextDiscount = computeCouponDiscount(matched, eligibleBase);
    if (nextDiscount <= 0) {
      setAppliedCouponCode("");
      setCouponDiscount(0);
      setCouponMessage(
        `Minimum order ₹${matched.minOrderValue} required for ${matched.code}.`
      );
    } else {
      setCouponDiscount(nextDiscount);
    }
  }, [appliedCouponCode, availableProductCoupons, subtotal]);

  const safeCouponDiscount = Math.max(0, Math.min(subtotal, couponDiscount));

  const selectedPaymentMeta =
    PAYMENT_OPTIONS.find((opt) => opt.id === paymentMethod) ||
    PAYMENT_OPTIONS[0];

  const isPrepaidSelected = isPrepaidPaymentOption(selectedPaymentMeta);

  const potentialPrepaidDiscount = useMemo(
    () =>
      cartLines.reduce((sum, line) => sum + (line._prepaidLineDiscount || 0), 0),
    [cartLines]
  );

  const prepaidEligibleLines = useMemo(
    () => cartLines.filter((line) => (line._prepaidLineDiscount || 0) > 0),
    [cartLines]
  );

  const activePrepaidDiscount = useMemo(() => {
    if (activeStep !== 3 || !isPrepaidSelected) return 0;
    const afterCoupon = Math.max(0, subtotal - safeCouponDiscount);
    return Math.min(afterCoupon, potentialPrepaidDiscount);
  }, [
    activeStep,
    isPrepaidSelected,
    subtotal,
    safeCouponDiscount,
    potentialPrepaidDiscount,
  ]);

  const hasPrepaidOfferInCart =
    prepaidEligibleLines.length > 0 && potentialPrepaidDiscount > 0;

  const codEvaluationLines = useMemo(() => {
    if (subtotal <= 0 || safeCouponDiscount <= 0) {
      return cartLines.map((line) => ({
        ...line,
        _effectiveLineTotal: line._lineTotal,
        _effectiveUnitPrice: line._unitPrice,
      }));
    }

    let remainingDiscount = safeCouponDiscount;
    return cartLines.map((line, idx) => {
      const isLast = idx === cartLines.length - 1;
      const share = isLast
        ? remainingDiscount
        : Math.min(
          line._lineTotal,
          Math.round((line._lineTotal / subtotal) * safeCouponDiscount)
        );
      remainingDiscount = Math.max(0, remainingDiscount - share);

      const effectiveLineTotal = Math.max(0, line._lineTotal - share);
      const effectiveUnitPrice = effectiveLineTotal / Math.max(1, line._qty);

      return {
        ...line,
        _effectiveLineTotal: effectiveLineTotal,
        _effectiveUnitPrice: effectiveUnitPrice,
      };
    });
  }, [cartLines, subtotal, safeCouponDiscount]);

  const codIneligibleLines = useMemo(
    () =>
      codEvaluationLines.filter(
        (line) => line._effectiveUnitPrice > COD_MAX_ITEM_PRICE
      ),
    [codEvaluationLines]
  );

  const deliveryEstimate = getAllIndiaDeliveryEstimate(pincode);
  const itemDiscount = Math.max(0, mrpTotal - subtotal);
  const totalSavings = itemDiscount + safeCouponDiscount + activePrepaidDiscount;
  const deliveryFee =
    fulfillmentMode === "pickup" ? 0 : deliveryEstimate.baseFee;
  const discountedSubtotal = Math.max(
    0,
    subtotal - safeCouponDiscount - activePrepaidDiscount
  );
  const grandTotal = Math.max(0, discountedSubtotal + deliveryFee);

  const codEligibleTotal =
    Math.max(0, subtotal - safeCouponDiscount) + deliveryFee;
  const isCodTotalEligible = codEligibleTotal <= COD_MAX_ITEM_PRICE;
  const isCodEligible = codIneligibleLines.length === 0 && isCodTotalEligible;

  useEffect(() => {
    const currentOpt = PAYMENT_OPTIONS.find((opt) => opt.id === paymentMethod);
    if (currentOpt?.isCod && !isCodEligible) {
      setPaymentMethod(PAYMENT_OPTIONS[0].id);
    }
  }, [isCodEligible, paymentMethod]);

  const triggerQtyUpdate = async (line, nextQty) => {
    if (!onUpdateQty) return;
    const lockKey = line._actionId;
    if (qtyLockRef.current.has(lockKey)) return;

    qtyLockRef.current.add(lockKey);
    setPendingQtyKey(lockKey);
    setErrorMsg("");
    try {
      await Promise.resolve(onUpdateQty(lockKey, nextQty));
    } finally {
      qtyLockRef.current.delete(lockKey);
      setPendingQtyKey((prev) => (prev === lockKey ? "" : prev));
    }
  };

  const handleIncreaseQty = (line) => {
    if (!onUpdateQty) return;
    if (line._maxStock !== null && line._qty >= line._maxStock) {
      setErrorMsg(
        `Only ${line._maxStock} ${line._maxStock === 1 ? "unit is" : "units are"
        } available in stock for "${line.title}".`
      );
      return;
    }
    triggerQtyUpdate(line, line._qty + 1);
  };

  const handleDecreaseQty = (line) => {
    if (!onUpdateQty) return;
    triggerQtyUpdate(line, line._qty - 1);
  };

  const quickAddons = useMemo(
    () =>
      catalogProducts
        .filter((p) => !cartLines.some((c) => c._itemId === p._id))
        .slice(0, 4),
    [catalogProducts, cartLines]
  );

  const goToLogin = () => {
    setShowLoginModal(false);
    navigate("/login", { state: { from: location.pathname || "/cart" } });
  };

  const ensureLoggedInBeforeProceed = async () => {
    if (loggedIn && effectiveUser) return true;

    const activeUser = await resolveSessionUser();
    if (activeUser) {
      setSessionUser(activeUser);
      return true;
    }

    setActiveStep(1);
    setErrorMsg("Please log in to your account to continue checkout.");
    setShowLoginModal(true);
    return false;
  };

  const validateDeliveryStep = () => {
    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMsg("Full name and mobile number are required.");
      return false;
    }
    if (fulfillmentMode === "delivery") {
      if (!deliveryEstimate.isComplete) {
        setErrorMsg("Please enter a valid 6-digit delivery pincode.");
        return false;
      }
      if (!address.trim()) {
        setErrorMsg("Please enter your delivery address.");
        return false;
      }
    }
    setErrorMsg("");
    return true;
  };

  const goToStep = async (targetStep) => {
    if (targetStep <= 1) {
      setErrorMsg("");
      setActiveStep(1);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const canProceed = await ensureLoggedInBeforeProceed();
    if (!canProceed) return;

    if (targetStep <= activeStep) {
      setErrorMsg("");
      setActiveStep(targetStep);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (activeStep === 2 && targetStep === 3 && !validateDeliveryStep()) {
      return;
    }
    setErrorMsg("");
    setActiveStep(targetStep);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleNextFromDeliveryStep = async () => {
    const canProceed = await ensureLoggedInBeforeProceed();
    if (!canProceed) return;

    if (validateDeliveryStep()) {
      setActiveStep(3);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const applyCoupon = (codeOverride) => {
    const code = String(codeOverride ?? couponInput)
      .trim()
      .toUpperCase();
    setCouponInput(code);

    if (!code) {
      setAppliedCouponCode("");
      setCouponDiscount(0);
      setCouponMessage("Enter a product coupon code.");
      return;
    }

    const matched = availableProductCoupons.find((c) => c.code === code);
    if (!matched) {
      setAppliedCouponCode("");
      setCouponDiscount(0);
      setCouponMessage("Invalid or inactive coupon for items in your cart.");
      return;
    }

    const eligibleBase = Math.max(matched.eligibleSubtotal, subtotal);
    if (eligibleBase < matched.minOrderValue) {
      setAppliedCouponCode("");
      setCouponDiscount(0);
      setCouponMessage(
        `${matched.code} requires minimum order ₹${matched.minOrderValue.toLocaleString(
          "en-IN"
        )}`
      );
      return;
    }

    const disc = computeCouponDiscount(matched, eligibleBase);
    if (disc <= 0) {
      setAppliedCouponCode("");
      setCouponDiscount(0);
      setCouponMessage("Coupon could not be applied to this cart.");
      return;
    }

    setAppliedCouponCode(matched.code);
    setCouponDiscount(disc);
    setCouponMessage(
      `${matched.code} applied • ₹${disc.toLocaleString("en-IN")} off`
    );
  };

  const handleQuickAdd = (product) => {
    if (!onAddToCart) return;
    const stockCap = resolveItemMaxStock(product, catalogProducts);
    if (stockCap !== null && stockCap <= 0) {
      setErrorMsg(`"${product.title}" is currently Out of Stock.`);
      return;
    }
    onAddToCart(
      {
        ...product,
        price: getItemPrice(product),
        mrp: getItemMrp(product),
      },
      1
    );
    setAddedId(product._id);
    setTimeout(() => setAddedId(null), 1500);
  };

  const handleSaveLater = (line) => {
    const key = line._lineKey;
    setSavedItems((prev) =>
      prev.some((s, i) => getCanonicalLineKey(s, i) === key) ? prev : [line, ...prev]
    );
    onRemoveItem && onRemoveItem(line._actionId);
  };

  const handleMoveToCart = (savedItem, idx) => {
    const key = getCanonicalLineKey(savedItem, idx);
    setSavedItems((prev) => prev.filter((s, i) => getCanonicalLineKey(s, i) !== key));
    const stockCap = resolveItemMaxStock(savedItem, catalogProducts);
    const desiredQty = Math.max(1, Number(savedItem?.qty || 1));
    const safeQty =
      stockCap !== null && stockCap > 0 ? Math.min(desiredQty, stockCap) : desiredQty;
    onAddToCart && onAddToCart(savedItem, safeQty);
  };

  const finalizeConfirmedOrder = (savedBackendOrder, fallbackPayload) => {
    const finalOrder =
      savedBackendOrder && typeof savedBackendOrder === "object"
        ? {
          ...fallbackPayload,
          ...savedBackendOrder,
          id:
            savedBackendOrder.orderNumber ||
            savedBackendOrder.id ||
            savedBackendOrder._id ||
            fallbackPayload.id,
        }
        : fallbackPayload;

    onPlaceOrder && onPlaceOrder(finalOrder);
    onClearCart && onClearCart();
    setOrderSuccess(finalOrder);
  };

  const handleCheckoutError = async (err) => {
    if (err?.response?.status === 401) {
      const refreshedUser = await resolveSessionUser();
      if (refreshedUser) {
        setSessionUser(refreshedUser);
        setErrorMsg("Session refreshed — please tap 'Place Order' again.");
      } else {
        setStoredAuthToken("");
        setSessionUser(null);
        setActiveStep(1);
        setErrorMsg(
          "Session expired or you are not logged in. Please log in to place your order."
        );
        setShowLoginModal(true);
      }
      return;
    }

    setErrorMsg(
      err?.response?.data?.message ||
      err?.message ||
      "Failed to place order. Please try again."
    );
  };

  const openRazorpayPaymentModal = async (baseOrderPayload) => {
    const scriptReady = await loadRazorpayCheckoutScript();
    if (!scriptReady || !window.Razorpay) {
      setErrorMsg(
        "Unable to load Razorpay checkout script. Please check your connection and try again."
      );
      setSubmittingOrder(false);
      return;
    }

    let orderResponseData;
    try {
      const { data } = await api.post("/orders/razorpay/create-order", {
        ...baseOrderPayload,
        amount: baseOrderPayload.total,
        payableAmount: baseOrderPayload.total,
        discountedSubtotal: baseOrderPayload.discountedSubtotal,
      });
      orderResponseData = data;
    } catch (err) {
      await handleCheckoutError(err);
      setSubmittingOrder(false);
      return;
    }

    const rzpOrder = orderResponseData?.razorpayOrder;
    const keyId =
      orderResponseData?.keyId || import.meta.env?.VITE_RAZORPAY_KEY_ID || "";

    if (!keyId || !rzpOrder?.id) {
      setErrorMsg(
        orderResponseData?.message ||
        "Razorpay order could not be initialized. Please try again."
      );
      setSubmittingOrder(false);
      return;
    }

    const prefill = {
      name: customerName.trim(),
      email: customerEmail.trim() || undefined,
      contact: customerPhone.trim(),
    };

    let paymentHandled = false;

    const rzpOptions = {
      key: keyId,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency || "INR",
      name: "ZD Mobile Store",
      description: `Order ${baseOrderPayload.id} (${totalItems} ${totalItems === 1 ? "item" : "items"
        })`,
      order_id: rzpOrder.id,
      prefill,
      notes: {
        orderNumber: baseOrderPayload.id,
        fulfillmentMode,
        couponCode: baseOrderPayload.couponCode || "",
        couponDiscount: String(baseOrderPayload.couponDiscount || 0),
        prepaidDiscount: String(baseOrderPayload.prepaidDiscount || 0),
      },
      theme: {
        color: "#f97316",
      },
      handler: async (paymentResponse) => {
        paymentHandled = true;
        setSubmittingOrder(true);
        try {
          const { data: verifyData } = await api.post(
            "/orders/razorpay/verify",
            {
              ...baseOrderPayload,
              amount: baseOrderPayload.total,
              payableAmount: baseOrderPayload.total,
              razorpay_order_id: paymentResponse.razorpay_order_id,
              razorpay_payment_id: paymentResponse.razorpay_payment_id,
              razorpay_signature: paymentResponse.razorpay_signature,
            }
          );

          const savedBackendOrder = verifyData?.order || verifyData?.data || null;
          finalizeConfirmedOrder(savedBackendOrder, {
            ...baseOrderPayload,
            paymentStatus: "Paid",
            razorpayOrderId: paymentResponse.razorpay_order_id,
            razorpayPaymentId: paymentResponse.razorpay_payment_id,
          });
        } catch (verifyErr) {
          await handleCheckoutError(verifyErr);
        } finally {
          setSubmittingOrder(false);
        }
      },
      modal: {
        ondismiss: () => {
          if (!paymentHandled) {
            setErrorMsg(
              "Payment was cancelled before completion. No order was placed."
            );
            setSubmittingOrder(false);
          }
        },
      },
    };

    const rzpInstance = new window.Razorpay(rzpOptions);

    rzpInstance.on("payment.failed", (resp) => {
      paymentHandled = true;
      setErrorMsg(
        resp?.error?.description ||
        resp?.error?.reason ||
        "Payment failed. Please try another method or try again."
      );
      setSubmittingOrder(false);
    });

    setSubmittingOrder(false);
    rzpInstance.open();
  };

  const executeCheckoutWithMethod = async (paymentMeta) => {
    const isPrepaid = isPrepaidPaymentOption(paymentMeta);
    const appliedPrepaidDiscount = isPrepaid
      ? Math.min(
        Math.max(0, subtotal - safeCouponDiscount),
        potentialPrepaidDiscount
      )
      : 0;
    const nextDiscountedSubtotal = Math.max(
      0,
      subtotal - safeCouponDiscount - appliedPrepaidDiscount
    );
    const nextGrandTotal = Math.max(0, nextDiscountedSubtotal + deliveryFee);
    const nextTotalSavings =
      itemDiscount + safeCouponDiscount + appliedPrepaidDiscount;
    const activeCouponCode = safeCouponDiscount > 0 ? appliedCouponCode : "";
    const trimmedLandmark = landmark.trim();
    const trimmedAddress = address.trim();

    const formattedDeliveryAddress = [
      trimmedAddress,
      trimmedLandmark ? `Landmark: ${trimmedLandmark}` : "",
      `(${deliveryEstimate.place}) - ${deliveryEstimate.pin}`,
    ]
      .filter(Boolean)
      .join(", ");

    const baseOrderPayload = {
      id: "ZD-" + Math.floor(100000 + Math.random() * 900000),
      createdAt: new Date().toLocaleString("en-IN"),
      items: cartLines.map((line) => ({
        productId: line._itemId,
        _id: line._itemId,
        title: line.title || line.name || "Store Item",
        brand: line.brand || "ZD Mobile",
        color: line._colorValue || "",
        variant: line._rawVariantValue || line._variantLabel || "",
        image: line.image || "",
        qty: line._qty,
        price: line._unitPrice,
        mrp: line._unitMrp,
        lineTotal: line._lineTotal,
        prepaidDiscount: isPrepaid ? line._prepaidLineDiscount || 0 : 0,
      })),
      totalItems,
      fulfillmentMode,
      pickupBranch: fulfillmentMode === "pickup" ? selectedBranchObj.id : "",
      pickupBranchLabel:
        fulfillmentMode === "pickup" ? selectedBranchObj.label : "",
      pickupSlot: fulfillmentMode === "pickup" ? pickupSlot : "",
      pincode:
        fulfillmentMode === "delivery"
          ? deliveryEstimate.pin
          : String(pincode || DEFAULT_PINCODE)
            .replace(/\D/g, "")
            .slice(0, 6),
      landmark: fulfillmentMode === "delivery" ? trimmedLandmark : "",
      deliveryPlace:
        fulfillmentMode === "delivery" ? deliveryEstimate.place : "",
      deliveryZone: fulfillmentMode === "delivery" ? deliveryEstimate.zone : "",
      estimatedDelivery:
        fulfillmentMode === "delivery"
          ? deliveryEstimate.daysLabel
          : pickupSlot,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerEmail: customerEmail.trim(),
      address:
        fulfillmentMode === "pickup"
          ? `${selectedBranchObj.storeName} (${pickupSlot})`
          : formattedDeliveryAddress,
      orderNote: orderNote.trim(),
      paymentMethod: paymentMeta.id,
      isPrepaidPayment: isPrepaid,
      mrpTotal,
      itemDiscount,
      subtotal,
      couponCode: activeCouponCode,
      couponDiscount: safeCouponDiscount,
      prepaidDiscount: appliedPrepaidDiscount,
      discountedSubtotal: nextDiscountedSubtotal,
      totalSavings: nextTotalSavings,
      deliveryFee,
      total: nextGrandTotal,
      totalAmount: nextGrandTotal,
      status: "Confirmed",
    };

    setSubmittingOrder(true);

    if (paymentMeta.isOnlineRazorpay) {
      await openRazorpayPaymentModal(baseOrderPayload);
      return;
    }

    try {
      const { data } = await api.post("/orders", baseOrderPayload);
      const savedBackendOrder = data?.order || data?.data || null;
      finalizeConfirmedOrder(savedBackendOrder, baseOrderPayload);
    } catch (err) {
      await handleCheckoutError(err);
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    const canProceed = await ensureLoggedInBeforeProceed();
    if (!canProceed) return;

    if (activeStep !== 3) {
      if (activeStep === 1) {
        await goToStep(2);
      } else if (activeStep === 2) {
        await handleNextFromDeliveryStep();
      }
      return;
    }

    const overStockLine = cartLines.find(
      (line) => line._maxStock !== null && line._qty > line._maxStock
    );
    if (overStockLine) {
      setErrorMsg(
        `Only ${overStockLine._maxStock} ${overStockLine._maxStock === 1 ? "unit is" : "units are"
        } available for "${overStockLine.title}". Please reduce the quantity.`
      );
      setActiveStep(1);
      return;
    }

    if (!validateDeliveryStep()) {
      setActiveStep(2);
      return;
    }

    if (selectedPaymentMeta.isCod && !isCodEligible) {
      setPaymentMethod(PAYMENT_OPTIONS[0].id);
      setErrorMsg(
        !isCodTotalEligible
          ? `Cash on Delivery is only available for orders up to ₹${COD_MAX_ITEM_PRICE} including delivery charges.`
          : `Cash on Delivery is only available for products priced up to ₹${COD_MAX_ITEM_PRICE} after discount. Please choose an online payment method.`
      );
      return;
    }

    if (
      selectedPaymentMeta.isCod &&
      potentialPrepaidDiscount > 0 &&
      !pendingCodSubmit
    ) {
      setShowPrepaidPromptModal(true);
      return;
    }

    setPendingCodSubmit(false);
    await executeCheckoutWithMethod(selectedPaymentMeta);
  };

  if (orderSuccess) {
    return (
      <div className="bg-gray-100 min-h-screen py-10 px-4">
        <div className="max-w-lg mx-auto bg-white rounded-xl border border-gray-200 p-6 sm:p-8 text-center space-y-4 shadow-sm">
          <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
          <h1 className="text-xl font-black text-gray-900">
            Order Confirmed ({orderSuccess.id})
          </h1>
          <p className="text-xs sm:text-sm text-gray-600">
            {orderSuccess.address} &bull; Payment:{" "}
            <strong className="text-gray-900">
              {orderSuccess.paymentMethod}
            </strong>{" "}
            &bull; Total:{" "}
            <strong className="text-orange-600">
              ₹{Number(orderSuccess.total).toLocaleString("en-IN")}
            </strong>
          </p>
          {Number(orderSuccess.prepaidDiscount) > 0 && (
            <p className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg py-1 px-3 inline-block">
              Prepaid Discount Saved: ₹
              {Number(orderSuccess.prepaidDiscount).toLocaleString("en-IN")}
            </p>
          )}
          {orderSuccess.fulfillmentMode === "delivery" &&
            orderSuccess.estimatedDelivery && (
              <p className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg py-1.5 px-3 inline-block">
                {orderSuccess.deliveryPlace} &bull; Estimated Delivery:{" "}
                {orderSuccess.estimatedDelivery}
              </p>
            )}
          <div className="flex justify-center gap-3 pt-2">
            <Link
              to="/orders"
              className="bg-[#131921] text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-lg"
            >
              My Orders
            </Link>
            <Link
              to="/shop"
              className="bg-orange-500 hover:bg-orange-600 text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-lg"
            >
              Shop More
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!cartLines.length) {
    return (
      <div className="bg-gray-100 min-h-screen py-14 px-4">
        <div className="max-w-md mx-auto bg-white rounded-xl border border-gray-200 p-8 text-center space-y-4 shadow-sm">
          <ShoppingBag className="w-10 h-10 text-orange-500 mx-auto" />
          <h1 className="text-xl font-black text-gray-900">Your Cart is Empty</h1>
          <Link
            to="/shop"
            className="inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white text-xs sm:text-sm font-bold px-6 py-3 rounded-lg"
          >
            Explore Store <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gray-100 min-h-screen py-5 sm:py-7">
      <div className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 space-y-4">
        {hasPrepaidOfferInCart && (
          <div className="bg-gradient-to-r from-[#131921] via-slate-900 to-[#131921] text-white rounded-xl border border-slate-800 px-3.5 py-2.5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                <Sparkles className="w-4 h-4" />
              </span>
              <div className="min-w-0 text-xs">
                <p className="font-bold text-white">
                  Get ₹{potentialPrepaidDiscount.toLocaleString("en-IN")} instant off on
                  prepaid orders
                </p>
                <p className="text-[11px] text-slate-300 truncate mt-0.5">
                  Pay via UPI, Card, or NetBanking at checkout •{" "}
                  {prepaidEligibleLines.length === 1
                    ? `Applied on: ${prepaidEligibleLines[0].title || prepaidEligibleLines[0].name}`
                    : `${prepaidEligibleLines.length} items eligible`}
                </p>
              </div>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wide text-amber-300 bg-amber-500/15 border border-amber-400/30 rounded-md px-2.5 py-1 self-start sm:self-center shrink-0">
              Prepaid Only
            </span>
          </div>
        )}

        <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h1 className="text-lg sm:text-2xl font-black text-gray-900">
                Shopping <span className="text-orange-600">Cart</span>
              </h1>
              {totalSavings > 0 && (
                <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold px-2.5 py-0.5 rounded-full">
                  <BadgePercent className="w-3.5 h-3.5" />
                  Saved ₹{totalSavings.toLocaleString("en-IN")}
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs">
              <span className="font-extrabold uppercase tracking-wider text-orange-600">
                Step {activeStep} of 3 • {CHECKOUT_STEPS[activeStep - 1]?.label}
              </span>
              <span className="text-gray-500">{totalItems} items</span>
              <button
                type="button"
                onClick={onClearCart}
                className="font-semibold text-red-600 hover:underline cursor-pointer"
              >
                Clear Cart
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {CHECKOUT_STEPS.map((item) => {
              const isCurrent = activeStep === item.step;
              const isDone = loggedIn && activeStep > item.step;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => goToStep(item.step)}
                  className={`py-2 px-3 rounded-lg text-xs font-extrabold border text-center transition cursor-pointer ${isCurrent
                      ? "bg-orange-500 text-white border-orange-500 shadow-2xs"
                      : isDone
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
                    }`}
                >
                  {item.step}. {item.label}
                </button>
              );
            })}
          </div>

          {!checkingSession && !loggedIn && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-3.5 py-2 text-xs">
              <span>
                <strong>Login</strong> is required before proceeding to checkout or
                placing an order.
              </span>
              <button
                type="button"
                onClick={goToLogin}
                className="inline-flex items-center gap-1.5 bg-orange-500 hover:bg-orange-600 text-white font-bold px-3 py-1.5 rounded-lg transition cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login Now</span>
              </button>
            </div>
          )}

          {fulfillmentMode === "delivery" && (
            <div className="space-y-1">
              <p className="text-xs font-semibold text-gray-700">
                All-India Delivery Charges:{" "}
                <span className="text-orange-600 font-bold">
                  ₹{deliveryEstimate.baseFee}
                </span>{" "}
                ({deliveryEstimate.place || "Default Zone"})
              </p>
            </div>
          )}
        </div>

        {activeStep === 1 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 space-y-3">
              {cartLines.map((line) => {
                const isBusy = pendingQtyKey === line._actionId;
                const isIncDisabled =
                  isBusy || (line._maxStock !== null && line._qty >= line._maxStock);
                const lineHref = line._hasValidProductId
                  ? `/product/${line._itemId}`
                  : "/shop";
                const lineState = line._hasValidProductId
                  ? undefined
                  : { product: line };

                return (
                  <div
                    key={line._lineKey}
                    className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col sm:flex-row gap-4 sm:items-center shadow-xs"
                  >
                    <Link
                      to={lineHref}
                      state={lineState}
                      className="w-20 h-20 rounded-lg bg-gray-50 border border-gray-100 p-2 shrink-0 flex items-center justify-center self-center sm:self-auto"
                    >
                      <img
                        src={line.image}
                        alt={line.title}
                        className="w-full h-full object-contain"
                      />
                    </Link>

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold text-orange-600 uppercase">
                          {line.brand || "ZD Mobile"}
                        </span>
                        {line._isPcLaptop && (
                          <span className="text-[10px] font-extrabold text-slate-800 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md uppercase">
                            PC / Laptop
                          </span>
                        )}
                        {line._variantLabel && (
                          <span className="text-[11px] font-bold text-gray-700 bg-gray-100 border border-gray-200 px-2 py-0.5 rounded-md">
                            {line._variantLabel}
                          </span>
                        )}
                        {line._prepaidLineDiscount > 0 && (
                          <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                            Prepaid -₹
                            {line._prepaidLineDiscount.toLocaleString("en-IN")}
                          </span>
                        )}
                        {line._maxStock !== null && (
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${line._maxStock <= 0
                                ? "text-red-700 bg-red-50 border border-red-200"
                                : line._maxStock <= 3
                                  ? "text-amber-700 bg-amber-50 border border-amber-200"
                                  : "text-emerald-700 bg-emerald-50 border border-emerald-200"
                              }`}
                          >
                            {line._maxStock <= 0
                              ? "Out of Stock"
                              : `Max ${line._maxStock} available`}
                          </span>
                        )}
                      </div>

                      <Link
                        to={lineHref}
                        state={lineState}
                        className="block text-sm sm:text-base font-extrabold text-gray-900 hover:text-orange-600 truncate mt-0.5"
                      >
                        {line.title}
                      </Link>

                      <div className="flex flex-wrap items-baseline gap-2 mt-1">
                        <span className="text-base font-black text-gray-900 tabular-nums">
                          ₹{line._unitPrice.toLocaleString("en-IN")}
                        </span>
                        {line._unitMrp > line._unitPrice && (
                          <span className="text-xs text-gray-400 line-through tabular-nums">
                            ₹{line._unitMrp.toLocaleString("en-IN")}
                          </span>
                        )}
                        <span className="text-[11px] text-gray-500">
                          per unit
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 mt-3 pt-2.5 border-t border-gray-100">
                        <div className="inline-flex items-center border border-gray-300 rounded-lg">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDecreaseQty(line)}
                            className="p-1.5 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            aria-label="Decrease cart quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-3 text-xs font-bold tabular-nums">
                            {line._qty}
                          </span>
                          <button
                            type="button"
                            disabled={isIncDisabled}
                            onClick={() => handleIncreaseQty(line)}
                            className="p-1.5 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            aria-label="Increase cart quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-4 text-xs font-semibold">
                          <button
                            type="button"
                            onClick={() => handleSaveLater(line)}
                            className="inline-flex items-center gap-1 text-gray-600 hover:text-orange-600 cursor-pointer"
                          >
                            <Bookmark className="w-3.5 h-3.5" /> Save
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRemoveItem && onRemoveItem(line._actionId)
                            }
                            className="inline-flex items-center gap-1 text-red-600 hover:underline cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Remove
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="sm:text-right shrink-0">
                      <span className="text-[10px] uppercase tracking-wider text-gray-400 block">
                        Item Total
                      </span>
                      <span className="font-black text-gray-900 text-sm sm:text-base tabular-nums">
                        ₹{line._lineTotal.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                );
              })}

              {quickAddons.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-2.5 shadow-xs">
                  <h2 className="text-sm font-extrabold text-gray-900">
                    Frequently Bought Together
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {quickAddons.map((addon) => {
                      const addonId = String(addon?._id || addon?.id || "").trim();
                      const addonPrice = getItemPrice(addon);
                      const addonHref = isValidObjectId(addonId)
                        ? `/product/${addonId}`
                        : "/shop";
                      return (
                        <div
                          key={addonId || addon.title}
                          className="border border-gray-200 rounded-lg p-2 flex flex-col justify-between"
                        >
                          <div>
                            <Link
                              to={addonHref}
                              state={{ product: addon }}
                              className="block"
                            >
                              <img
                                src={addon.image}
                                alt={addon.title}
                                className="w-full h-16 object-contain bg-gray-50 rounded p-1 mb-1.5 hover:opacity-90 transition"
                              />
                              <p className="text-[11px] font-bold text-gray-900 hover:text-orange-600 line-clamp-1 transition">
                                {addon.title}
                              </p>
                            </Link>
                            <p className="text-xs font-black text-gray-900 mt-0.5 tabular-nums">
                              ₹{addonPrice.toLocaleString("en-IN")}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleQuickAdd(addon)}
                            className={`mt-1.5 w-full text-[11px] font-bold py-1 rounded-md inline-flex items-center justify-center gap-1 cursor-pointer ${addedId === addonId
                                ? "bg-emerald-600 text-white"
                                : "bg-orange-500 hover:bg-orange-600 text-white"
                              }`}
                          >
                            <ShoppingCart className="w-3 h-3" />
                            {addedId === addonId ? "Added" : "Add"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {savedItems.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 p-3.5 space-y-2 shadow-xs">
                  <h2 className="text-xs font-extrabold text-gray-900">
                    Saved for Later ({savedItems.length})
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {savedItems.map((s, idx) => {
                      const variantText = getItemVariantLabel(s);
                      return (
                        <div
                          key={getCanonicalLineKey(s, idx)}
                          className="flex items-center justify-between border border-gray-200 rounded-lg p-2 text-xs"
                        >
                          <span className="font-bold text-gray-800 truncate pr-2">
                            {s.title}
                            {variantText ? ` (${variantText})` : ""} — ₹
                            {getItemPrice(s).toLocaleString("en-IN")}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleMoveToCart(s, idx)}
                            className="text-orange-600 font-bold hover:underline shrink-0 cursor-pointer"
                          >
                            Move
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white rounded-xl border border-gray-200 p-4 sm:p-5 space-y-4 shadow-xs">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                <h2 className="text-base sm:text-lg font-black text-gray-900 flex items-center gap-1.5">
                  <Receipt className="w-4 h-4 text-orange-600" />
                  <span>Order Summary</span>
                </h2>
                <span className="text-[11px] font-bold text-gray-500">
                  {totalItems} {totalItems === 1 ? "Item" : "Items"}
                </span>
              </div>

              <div className="bg-orange-50/40 border border-orange-200/70 rounded-xl p-3 space-y-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-gray-700">
                  Item &amp; Spec Summary
                </p>
                <div className="space-y-2 divide-y divide-orange-200/50">
                  {cartLines.map((line) => (
                    <div
                      key={line._lineKey}
                      className="pt-2 first:pt-0 flex items-start justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-gray-900 truncate">
                          {line.title}
                        </p>
                        <p className="text-[11px] text-gray-600 tabular-nums">
                          {line._isPcLaptop ? "PC / Laptop • " : ""}
                          {line._variantLabel ? `${line._variantLabel} • ` : ""}₹
                          {line._unitPrice.toLocaleString("en-IN")} × {line._qty}
                        </p>
                      </div>
                      <span className="font-extrabold text-gray-900 tabular-nums shrink-0">
                        ₹{line._lineTotal.toLocaleString("en-IN")}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2 bg-gray-50/90 border border-gray-200/80 rounded-xl p-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="inline-flex items-center gap-1 text-gray-700">
                    <Tag className="w-3.5 h-3.5 text-orange-600" /> Coupon Code
                  </span>
                  {appliedCouponCode && safeCouponDiscount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCouponCode("");
                        setCouponDiscount(0);
                        setCouponInput("");
                        setCouponMessage("Coupon removed.");
                      }}
                      className="text-[10px] text-red-600 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>

                {availableProductCoupons.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {availableProductCoupons.map((c) => {
                      const eligibleBase = Math.max(c.eligibleSubtotal, subtotal);
                      const meetsMin = eligibleBase >= c.minOrderValue;
                      const label =
                        c.discountType === "percent"
                          ? `${c.discountValue}% off`
                          : `₹${c.discountValue} off`;
                      const isApplied = appliedCouponCode === c.code;

                      return (
                        <button
                          key={c.code}
                          type="button"
                          disabled={!meetsMin}
                          onClick={() => applyCoupon(c.code)}
                          title={
                            meetsMin
                              ? `Apply ${c.code} (${label})`
                              : `Min order ₹${c.minOrderValue.toLocaleString(
                                "en-IN"
                              )} required`
                          }
                          className={`text-[10px] px-2 py-0.5 rounded font-extrabold transition ${isApplied
                              ? "bg-orange-500 text-white cursor-pointer"
                              : meetsMin
                                ? "bg-orange-100 text-orange-800 hover:bg-orange-200 cursor-pointer"
                                : "bg-gray-200/80 text-gray-500 cursor-not-allowed"
                            }`}
                        >
                          {c.code} ({label})
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Enter product coupon code"
                    className="flex-1 px-3 py-1.5 text-xs bg-white border border-gray-300 rounded-lg uppercase focus:outline-none focus:border-orange-500"
                  />
                  <button
                    type="button"
                    onClick={() => applyCoupon()}
                    className="px-3 py-1.5 rounded-lg bg-[#131921] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
                  >
                    Apply
                  </button>
                </div>
                {couponMessage && (
                  <p className="text-[11px] font-semibold text-orange-700">
                    {couponMessage}
                  </p>
                )}
              </div>

              <div className="space-y-1.5 text-xs sm:text-sm">
                <div className="flex justify-between text-gray-600">
                  <span>Items Total (MRP)</span>
                  <span className="font-medium text-gray-700 tabular-nums">
                    ₹{mrpTotal.toLocaleString("en-IN")}
                  </span>
                </div>

                {itemDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Product Discount</span>
                    <span className="tabular-nums">
                      -₹{itemDiscount.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}

                <div className="flex justify-between text-gray-700 font-semibold">
                  <span>Items Subtotal</span>
                  <span className="text-gray-900 tabular-nums">
                    ₹{subtotal.toLocaleString("en-IN")}
                  </span>
                </div>

                {safeCouponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Coupon Discount ({appliedCouponCode})</span>
                    <span className="tabular-nums">
                      -₹{safeCouponDiscount.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}

                {hasPrepaidOfferInCart && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Prepaid Offer (at Step 3)</span>
                    <span className="tabular-nums">
                      Up to ₹{potentialPrepaidDiscount.toLocaleString("en-IN")} off
                    </span>
                  </div>
                )}

                {fulfillmentMode === "delivery" && (
                  <div className="flex justify-between text-gray-600">
                    <span>All-India Delivery Charges</span>
                    <span className="font-bold text-gray-900 tabular-nums">
                      ₹{deliveryFee}
                    </span>
                  </div>
                )}

                <div className="border-t border-gray-200 pt-2 flex items-baseline justify-between">
                  <span className="text-sm sm:text-base font-black text-gray-900">
                    Order Total
                  </span>
                  <span className="text-lg sm:text-xl font-black text-orange-600 tabular-nums">
                    ₹{grandTotal.toLocaleString("en-IN")}
                  </span>
                </div>

                {totalSavings > 0 && (
                  <div className="bg-emerald-50 border border-emerald-200/80 text-emerald-800 rounded-lg px-3 py-1.5 text-xs font-bold flex items-center justify-between">
                    <span>Total Savings on this Order</span>
                    <span className="tabular-nums">
                      ₹{totalSavings.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
              </div>

              {errorMsg && (
                <p className="text-xs text-red-600 font-bold bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {errorMsg}
                </p>
              )}

              <button
                type="button"
                onClick={() => goToStep(2)}
                className="w-full bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-xs sm:text-sm py-3 rounded-xl inline-flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs"
              >
                <span>
                  {!checkingSession && !loggedIn
                    ? "Login to Continue"
                    : "Continue to Delivery"}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {loggedIn && activeStep === 2 && (
          <div className="max-w-xl mx-auto bg-white rounded-xl border border-gray-200 p-4 sm:p-6 space-y-4 shadow-xs">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
              <h2 className="text-base sm:text-lg font-black text-gray-900">
                Step 2: Delivery / Pickup &amp; Customer Info
              </h2>
              <span className="text-xs font-black text-orange-600 tabular-nums">
                ₹{grandTotal.toLocaleString("en-IN")}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFulfillmentMode("pickup")}
                className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${fulfillmentMode === "pickup"
                    ? "border-orange-500 bg-orange-50 text-orange-800 shadow-2xs"
                    : "border-gray-200 text-gray-700 hover:bg-gray-50"
                  }`}
              >
                <Store className="w-3.5 h-3.5" /> Store Pickup
              </button>
              <button
                type="button"
                onClick={() => setFulfillmentMode("delivery")}
                className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${fulfillmentMode === "delivery"
                    ? "border-orange-500 bg-orange-50 text-orange-800 shadow-2xs"
                    : "border-gray-200 text-gray-700 hover:bg-gray-50"
                  }`}
              >
                <Truck className="w-3.5 h-3.5" /> Delivery
              </button>
            </div>

            {fulfillmentMode === "pickup" && (
              <div className="space-y-2.5 bg-orange-50/50 border border-orange-200/70 rounded-xl p-3">
                <div className="space-y-1">
                  <label
                    htmlFor="pickup-branch-dropdown"
                    className="flex items-center gap-1.5 text-[11px] font-extrabold text-gray-800"
                  >
                    <MapPin className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                    <span>Select Pickup Branch</span>
                  </label>
                  <select
                    id="pickup-branch-dropdown"
                    value={pickupBranch}
                    onChange={(e) => setPickupBranch(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold text-gray-900 border border-gray-300 rounded-lg bg-white focus:outline-none focus:border-orange-500 cursor-pointer"
                  >
                    {PICKUP_BRANCHES.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="pickup-slot-dropdown"
                    className="flex items-center gap-1.5 text-[11px] font-bold text-gray-700"
                  >
                    <Clock className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                    <span>Pickup Time Slot</span>
                  </label>
                  <select
                    id="pickup-slot-dropdown"
                    value={pickupSlot}
                    onChange={(e) => setPickupSlot(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold text-gray-900 border border-gray-300 rounded-lg bg-white focus:outline-none focus:border-orange-500 cursor-pointer"
                  >
                    <option value="Within 1 Hour (Express)">
                      Within 1 Hour (Express)
                    </option>
                    <option value="Evening (5 PM - 8 PM)">
                      Evening (5 PM - 8 PM)
                    </option>
                    <option value="Before Closing">Before Closing</option>
                  </select>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer Full Name *"
                className="w-full px-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-orange-500"
              />
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Mobile Number *"
                className="w-full px-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-orange-500"
              />
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="Email for Order Receipt (Optional)"
                className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:border-orange-500"
              />

              {fulfillmentMode === "delivery" && (
                <div className="space-y-2 bg-orange-50/40 border border-orange-200/70 rounded-xl p-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="delivery-pincode-input"
                      className="flex items-center gap-1.5 text-[11px] font-extrabold text-gray-800"
                    >
                      <MapPin className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                      <span>All-India Delivery Pincode *</span>
                    </label>
                    <input
                      id="delivery-pincode-input"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={pincode}
                      onChange={(e) =>
                        setPincode(
                          e.target.value.replace(/\D/g, "").slice(0, 6)
                        )
                      }
                      placeholder="Enter 6-digit Pincode (e.g. 380021, 110001)"
                      className="w-full px-3 py-2 text-xs sm:text-sm font-bold text-gray-900 bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-orange-500 tabular-nums"
                    />
                    <p className="text-[11px] text-gray-600">
                      {deliveryEstimate.isComplete ? (
                        <>
                          Location:{" "}
                          <strong className="text-gray-900">
                            {deliveryEstimate.place}
                          </strong>{" "}
                          &bull; Est. Delivery:{" "}
                          <strong className="text-emerald-700">
                            {deliveryEstimate.daysLabel}
                          </strong>{" "}
                          &bull; Charge:{" "}
                          <strong className="text-gray-900">
                            ₹{deliveryEstimate.baseFee}
                          </strong>
                        </>
                      ) : (
                        <span>
                          Enter a 6-digit pincode to see location, delivery
                          days, and charges.
                        </span>
                      )}
                    </p>
                  </div>

                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="Landmark (Near Temple, School, Chowk - Optional)"
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-orange-500"
                  />

                  <textarea
                    rows="2"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Full Delivery Address with House/Flat No., Street & City *"
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-orange-500"
                  />
                </div>
              )}

              <input
                type="text"
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder="Delivery / Pickup Note (Optional)"
                className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:border-orange-500"
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-red-600 font-bold bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {errorMsg}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="px-3 py-3 rounded-xl border border-gray-300 text-xs sm:text-sm font-bold text-gray-700 hover:bg-gray-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleNextFromDeliveryStep}
                className="px-3 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-xs sm:text-sm font-extrabold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <span>Continue to Payment</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {loggedIn && activeStep === 3 && (
          <form
            onSubmit={handleCheckout}
            className="max-w-xl mx-auto bg-white rounded-xl border border-gray-200 p-4 sm:p-6 space-y-4 shadow-xs"
          >
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase text-gray-400">
                  {fulfillmentMode === "pickup"
                    ? "Store Pickup"
                    : "Home Delivery"}{" "}
                  - {customerName || "Customer"}
                </p>
                <p className="font-bold text-gray-900 truncate">
                  {fulfillmentMode === "pickup"
                    ? `${selectedBranchObj.shortLabel} • ${pickupSlot}`
                    : `${address || "Address pending"}${landmark ? ` • ${landmark}` : ""
                    } (${pincode})`}
                </p>
              </div>
              <span className="font-black text-orange-600 tabular-nums shrink-0 text-sm">
                ₹{grandTotal.toLocaleString("en-IN")}
              </span>
            </div>

            {hasPrepaidOfferInCart && (
              <div
                className={`rounded-xl border p-3 text-xs flex items-center justify-between gap-2 ${isPrepaidSelected
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                  }`}
              >
                <span className="font-bold">
                  {isPrepaidSelected
                    ? `Prepaid Discount Applied: -₹${activePrepaidDiscount.toLocaleString(
                      "en-IN"
                    )}`
                    : `COD selected: Prepaid discount ₹0. Switch to UPI/Card/NetBanking to save ₹${potentialPrepaidDiscount.toLocaleString(
                      "en-IN"
                    )}.`}
                </span>
                {!isPrepaidSelected && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod(PAYMENT_OPTIONS[0].id)}
                    className="shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-2.5 py-1 rounded-lg cursor-pointer"
                  >
                    Switch to UPI
                  </button>
                )}
              </div>
            )}

            {!isCodEligible && (
              <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-3 text-xs space-y-1">
                <p className="font-extrabold">
                  {!isCodTotalEligible
                    ? `COD unavailable for orders above ₹${COD_MAX_ITEM_PRICE} (including delivery charges)`
                    : `COD unavailable for products priced above ₹${COD_MAX_ITEM_PRICE} after discount`}
                </p>
                {codIneligibleLines.length > 0 && (
                  <p className="text-[11px] text-amber-800">
                    {codIneligibleLines
                      .map(
                        (line) =>
                          `${line.title} (₹${Math.ceil(
                            line._effectiveUnitPrice
                          ).toLocaleString("en-IN")})`
                      )
                      .join(", ")}
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-gray-800">
                Step 3: Select a Payment Method
              </h2>
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                100% Genuine
              </span>
            </div>

            <div className="space-y-2">
              {PAYMENT_OPTIONS.map((option) => {
                const disabled = option.isCod && !isCodEligible;
                const active = paymentMethod === option.id && !disabled;
                const Icon = option.icon;

                return (
                  <label
                    key={option.id}
                    aria-disabled={disabled}
                    onClick={(e) => {
                      if (disabled) {
                        e.preventDefault();
                        return;
                      }
                      setPaymentMethod(option.id);
                    }}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border transition select-none ${disabled
                        ? "border-gray-200 bg-gray-100/90 opacity-55 cursor-not-allowed pointer-events-none"
                        : active
                          ? "border-orange-500 bg-orange-50/70 shadow-2xs cursor-pointer"
                          : "border-gray-200 hover:bg-gray-50 cursor-pointer"
                      }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={active}
                      disabled={disabled}
                      onChange={() => {
                        if (!disabled) setPaymentMethod(option.id);
                      }}
                      className="mt-1 accent-orange-600 disabled:cursor-not-allowed cursor-pointer"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-extrabold text-gray-900">
                          {option.title}
                        </span>
                        <Icon
                          className={`w-4 h-4 shrink-0 ${active ? "text-orange-600" : "text-gray-500"
                            }`}
                        />
                      </div>
                      <p className="text-[11px] text-gray-500 leading-snug mt-0.5">
                        {option.subtitle}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>

            {errorMsg && (
              <p className="text-xs text-red-600 font-bold bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {errorMsg}
              </p>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="px-3.5 py-3 rounded-xl border border-gray-300 text-xs sm:text-sm font-bold text-gray-700 hover:bg-gray-50 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>

              <button
                type="submit"
                disabled={submittingOrder}
                className="flex-1 bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white font-extrabold text-xs sm:text-sm py-3 rounded-xl transition cursor-pointer shadow-sm"
              >
                {submittingOrder
                  ? selectedPaymentMeta.isOnlineRazorpay
                    ? "Opening Razorpay..."
                    : "Placing Order..."
                  : selectedPaymentMeta.isOnlineRazorpay
                    ? `Pay with Razorpay • ₹${grandTotal.toLocaleString("en-IN")}`
                    : `Place Order • ₹${grandTotal.toLocaleString("en-IN")}`}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* COD-to-Prepaid Offer Popup */}
      {showPrepaidPromptModal && (
        <div
          onClick={() => setShowPrepaidPromptModal(false)}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-sm rounded-2xl border border-emerald-200 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <BadgePercent className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-gray-900">
                    Save ₹{potentialPrepaidDiscount.toLocaleString("en-IN")} with
                    Prepaid
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    COD orders do not include Prepaid Discount
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPrepaidPromptModal(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
                aria-label="Close prepaid offer modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-gray-600 leading-relaxed">
              Switch to <strong>UPI / Card / Net Banking</strong> to get{" "}
              <strong className="text-emerald-700">
                ₹{potentialPrepaidDiscount.toLocaleString("en-IN")} off
              </strong>
              , or continue with Cash on Delivery at ₹0 prepaid discount.
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowPrepaidPromptModal(false);
                  setPendingCodSubmit(true);
                  executeCheckoutWithMethod(selectedPaymentMeta);
                }}
                className="px-3 py-2 rounded-lg border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Continue COD
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod(PAYMENT_OPTIONS[0].id);
                  setShowPrepaidPromptModal(false);
                  setPendingCodSubmit(false);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-extrabold text-white cursor-pointer shadow-xs"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Switch to UPI</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showLoginModal && (
        <div
          onClick={() => setShowLoginModal(false)}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-sm rounded-2xl border border-gray-200 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                  <LogIn className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-gray-900">
                    Login Required
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    Please sign in to your account to place an order
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLoginModal(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
                aria-label="Close login modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-gray-600 leading-relaxed">
              Your cart items are safe. Sign in to continue with delivery and
              payment.
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowLoginModal(false)}
                className="px-3.5 py-2 rounded-lg border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={goToLogin}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-xs font-extrabold text-white cursor-pointer shadow-xs"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login to Continue</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Cart;