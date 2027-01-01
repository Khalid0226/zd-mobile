import crypto from "crypto";
import mongoose from "mongoose";
import Razorpay from "razorpay";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Cart from "../models/Cart.js";
import {
  sendInvoiceEmail,
  sendOrderCancelledEmail,
  sendOrderPlacedEmail,
} from "../utils/sendInvoiceEmail.js";

const toNonNegNumber = (val, fallback = 0) => {
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
};

const toSignedNumber = (val, fallback = 0) => {
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
};

const toNonNegInt = (val, fallback = 0) => {
  const num = Number(val);
  return Number.isFinite(num) ? Math.max(0, Math.floor(num)) : fallback;
};

const normalizePhone = (phone = "") => String(phone || "").replace(/\D/g, "");

const FREE_DELIVERY_THRESHOLD = 999;
const COD_MAX_ITEM_PRICE = 999;

const ALLOWED_ORDER_STATUSES = [
  "Pending",
  "Confirmed",
  "Shipped",
  "Out for Delivery",
  "Ready for Pickup",
  "Delivered",
  "Cancelled",
];

const ALLOWED_PAYMENT_STATUSES = ["Pending", "Paid", "Failed", "Refunded"];

const NON_CANCELLABLE_FOR_CUSTOMER = new Set([
  "shipped",
  "out for delivery",
  "out_for_delivery",
  "delivered",
  "picked up",
  "picked_up",
  "cancelled",
  "canceled",
]);

const getRazorpayClient = () => {
  const keyId = String(process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = String(process.env.RAZORPAY_KEY_SECRET || "").trim();

  if (!keyId || !keySecret) {
    return null;
  }

  return {
    keyId,
    keySecret,
    client: new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    }),
  };
};

const isOfflinePaymentMethod = (method = "") => {
  const m = String(method || "").toLowerCase().trim();
  return (
    m.includes("cod") ||
    m.includes("cash on delivery") ||
    m.includes("pay at store") ||
    m.includes("store pickup") ||
    m.includes("pickup")
  );
};

const isCodPaymentMethod = (method = "") => {
  const m = String(method || "").toLowerCase().trim();
  return m === "cod" || m.includes("cash on delivery") || /\bcod\b/.test(m);
};

const isPrepaidPaymentMethod = (method = "") => {
  const m = String(method || "").toLowerCase().trim();
  if (!m || isOfflinePaymentMethod(m)) return false;
  return (
    m.includes("prepaid") ||
    m.includes("razorpay") ||
    m.includes("upi") ||
    m.includes("card") ||
    m.includes("debit") ||
    m.includes("credit") ||
    m.includes("netbanking") ||
    m.includes("net banking") ||
    m.includes("wallet") ||
    m.includes("online")
  );
};

const getCodEligibilityForItems = (
  items = [],
  couponDiscount = 0,
  subtotal = 0
) => {
  const list = Array.isArray(items) ? items : [];
  const safeSub =
    subtotal > 0
      ? subtotal
      : list.reduce(
          (sum, it) =>
            sum +
            toNonNegNumber(
              it?.lineTotal,
              toNonNegNumber(it?.price ?? it?.sellingPrice, 0) *
                Math.max(1, toNonNegInt(it?.qty, 1))
            ),
          0
        );
  const safeDisc = Math.max(
    0,
    Math.min(safeSub, toNonNegNumber(couponDiscount, 0))
  );

  let remaining = safeDisc;
  const blockedItems = [];

  list.forEach((it, idx) => {
    const qty = Math.max(1, toNonNegInt(it?.qty, 1));
    const lineTotal = toNonNegNumber(
      it?.lineTotal,
      toNonNegNumber(it?.price ?? it?.sellingPrice, 0) * qty
    );
    const share =
      safeSub <= 0 || safeDisc <= 0
        ? 0
        : idx === list.length - 1
        ? remaining
        : Math.min(lineTotal, Math.round((lineTotal / safeSub) * safeDisc));
    remaining = Math.max(0, remaining - share);

    const effectiveUnitPrice = Math.max(0, lineTotal - share) / qty;
    if (effectiveUnitPrice > COD_MAX_ITEM_PRICE) {
      blockedItems.push({
        ...it,
        effectiveUnitPrice: Math.ceil(effectiveUnitPrice),
      });
    }
  });

  return {
    eligible: blockedItems.length === 0,
    blockedItems,
  };
};

const normalizeUnitsForQty = (rawUnits = [], qty = 1, existingUnits = []) => {
  const safeQty = Math.max(1, toNonNegInt(qty, 1));
  const incoming = Array.isArray(rawUnits) ? rawUnits : [];
  const fallback = Array.isArray(existingUnits) ? existingUnits : [];

  const result = [];
  for (let i = 0; i < safeQty; i += 1) {
    const src = incoming[i] || fallback[i] || {};
    result.push({
      unitNumber: i + 1,
      imei1: String(src?.imei1 ?? "").trim(),
      imei2: String(src?.imei2 ?? "").trim(),
      serialNumber: String(
        src?.serialNumber ?? src?.serialNo ?? src?.serial ?? ""
      ).trim(),
    });
  }
  return result;
};

const parseVariantAndSmellFromItem = (item = {}) => {
  const rawVariant = String(
    item?.variant || item?.storage || item?.ram || item?.selectedVariant || ""
  ).trim();
  let smellVariant = String(
    item?.smellVariant || item?.scentVariant || item?.smell || ""
  ).trim();
  let volumeLabel = String(
    item?.volumeLabel || item?.bottleSize || item?.volume || ""
  ).trim();

  if (!smellVariant || !volumeLabel) {
    const parenMatch = rawVariant.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
    if (parenMatch) {
      if (!smellVariant) smellVariant = parenMatch[1].trim();
      if (!volumeLabel) volumeLabel = parenMatch[2].trim();
    } else {
      const bulletMatch = rawVariant.match(/^(.+?)\s*[•|]\s*(.+)$/);
      if (bulletMatch) {
        if (!smellVariant) smellVariant = bulletMatch[1].trim();
        if (!volumeLabel) volumeLabel = bulletMatch[2].trim();
      }
    }
  }

  const color = String(
    item?.color || item?.colour || item?.selectedColor || ""
  ).trim();

  return {
    color,
    variant: rawVariant,
    smellVariant,
    volumeLabel,
  };
};

const toPlainItem = (item = {}) => {
  const obj = item?.toObject ? item.toObject() : item;
  const qty = Math.max(1, toNonNegInt(obj?.qty ?? obj?.quantity, 1));
  const parsed = parseVariantAndSmellFromItem(obj);
  return {
    ...obj,
    color: parsed.color,
    variant: parsed.variant,
    smellVariant: parsed.smellVariant,
    volumeLabel: parsed.volumeLabel,
    qty,
    units: Array.isArray(obj?.units) ? obj.units : [],
  };
};

const formatOrderResponse = (ord) => {
  const obj = ord.toObject ? ord.toObject() : ord;
  const isPickup = obj.fulfillmentMode === "pickup";
  const trackingNumber = isPickup
    ? ""
    : String(obj.trackingNumber || obj.trackingNo || "").trim();
  const courierPartner = isPickup
    ? ""
    : String(obj.courierPartner || obj.courierName || obj.courier || "").trim();

  const statusLower = String(obj.status || "").toLowerCase().trim();
  const canShowDeviceUnits =
    statusLower === "delivered" ||
    statusLower === "picked up" ||
    statusLower === "picked_up";

  const formattedItems = Array.isArray(obj.items)
    ? obj.items.map((it) => {
        const qty = Math.max(1, toNonNegInt(it?.qty, 1));
        const price = toNonNegNumber(it?.price, 0);
        const lineTotal =
          it?.lineTotal !== undefined
            ? toNonNegNumber(it.lineTotal, price * qty)
            : price * qty;
        return {
          ...it,
          qty,
          price,
          lineTotal,
          prepaidDiscount: toNonNegNumber(it?.prepaidDiscount, 0),
          units: canShowDeviceUnits && Array.isArray(it?.units) ? it.units : [],
        };
      })
    : [];

  const subtotal = toNonNegNumber(obj.subtotal, 0);
  const couponDiscount = toNonNegNumber(obj.couponDiscount, 0);
  const prepaidDiscount = toNonNegNumber(obj.prepaidDiscount, 0);
  const discountedSubtotal =
    obj.discountedSubtotal !== undefined
      ? toNonNegNumber(obj.discountedSubtotal, 0)
      : Math.max(0, subtotal - couponDiscount - prepaidDiscount);

  return {
    ...obj,
    landmark: String(obj.landmark || "").trim(),
    items: formattedItems,
    id: obj.orderNumber || String(obj._id),
    total: toNonNegNumber(obj.totalAmount, 0),
    isPrepaidPayment: Boolean(obj.isPrepaidPayment),
    prepaidDiscount,
    discountedSubtotal,
    trackingNumber,
    courierPartner,
    shippedAt: obj.shippedAt || null,
    deliveredAt: obj.deliveredAt || null,
    cancelledAt: obj.cancelledAt || null,
    invoiceSentAt: obj.invoiceSentAt || null,
  };
};

const extractObjectIdString = (rawVal) => {
  if (!rawVal) return "";
  if (typeof rawVal === "object") {
    const nested = rawVal._id || rawVal.id || rawVal.$oid || "";
    return String(nested || "").trim();
  }
  return String(rawVal || "").trim();
};

const findProductDocByItem = async (item = {}) => {
  const plain = toPlainItem(item);
  const candidates = [
    extractObjectIdString(plain.productId),
    extractObjectIdString(plain._id),
    extractObjectIdString(plain.id),
    extractObjectIdString(plain.product?._id),
    extractObjectIdString(plain.product?.id),
  ].filter(Boolean);

  for (const cand of candidates) {
    if (mongoose.Types.ObjectId.isValid(cand)) {
      const doc = await Product.findById(cand);
      if (doc) return doc;
    }
  }

  const cleanTitle = String(plain.title || plain.name || "").trim();
  const cleanBrand = String(plain.brand || "").trim();
  if (cleanTitle) {
    const query = cleanBrand
      ? { title: cleanTitle, brand: cleanBrand }
      : { title: cleanTitle };
    const byTitle = await Product.findOne(query);
    if (byTitle) return byTitle;
  }

  return null;
};

const hasExplicitStock = (obj) =>
  obj &&
  obj.stock !== undefined &&
  obj.stock !== null &&
  String(obj.stock).trim() !== "" &&
  Number.isFinite(Number(obj.stock));

const getRamRomLabel = (opt) => {
  if (!opt) return "";
  const ram = String(opt.ram || "").trim();
  const rom = String(opt.rom || opt.storage || "").trim();
  return (
    String(opt.label || opt.name || "").trim() ||
    [ram, rom].filter(Boolean).join(" + ")
  );
};

const findMatchingColorIndex = (colorOptions = [], rawColor = "") => {
  const target = String(rawColor || "")
    .trim()
    .toLowerCase();
  if (!target || !Array.isArray(colorOptions) || colorOptions.length === 0) {
    return -1;
  }

  const exactIdx = colorOptions.findIndex(
    (c) =>
      String(c?.name || c?.color || c?.label || "")
        .trim()
        .toLowerCase() === target
  );
  if (exactIdx !== -1) return exactIdx;

  return colorOptions.findIndex((c) => {
    const cName = String(c?.name || c?.color || c?.label || "")
      .trim()
      .toLowerCase();
    return cName && (target.includes(cName) || cName.includes(target));
  });
};

const normalizeCompact = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[+/|,()-]/g, "");

const extractSpecTokens = (s) => {
  const matches = String(s || "")
    .toLowerCase()
    .match(/\d+\s*(gb|tb|mb)/g);
  return matches ? matches.map((m) => m.replace(/\s+/g, "")) : [];
};

const findMatchingRamRomIndex = (ramRomList = [], rawVariantLabel = "") => {
  const target = String(rawVariantLabel || "")
    .trim()
    .toLowerCase();
  if (!target || !Array.isArray(ramRomList) || ramRomList.length === 0) {
    return -1;
  }

  const targetCompact = normalizeCompact(target);

  const exactIdx = ramRomList.findIndex((opt) => {
    const lbl = getRamRomLabel(opt).toLowerCase();
    return (
      lbl === target ||
      (targetCompact && normalizeCompact(lbl) === targetCompact)
    );
  });
  if (exactIdx !== -1) return exactIdx;

  const partialIdx = ramRomList.findIndex((opt) => {
    const lbl = getRamRomLabel(opt).toLowerCase();
    return lbl && (target.includes(lbl) || lbl.includes(target));
  });
  if (partialIdx !== -1) return partialIdx;

  const targetTokens = extractSpecTokens(target);
  if (targetTokens.length > 0) {
    return ramRomList.findIndex((opt) => {
      const optTokens = extractSpecTokens(getRamRomLabel(opt));
      return (
        optTokens.length > 0 &&
        targetTokens.every((tok) => optTokens.includes(tok))
      );
    });
  }

  return -1;
};

const findMatchingSmellIndex = (smellVariants = [], plain = {}) => {
  if (!Array.isArray(smellVariants) || smellVariants.length === 0) return -1;

  const candidates = [plain?.smellVariant, plain?.color, plain?.variant]
    .map((s) => String(s || "").trim().toLowerCase())
    .filter(Boolean);

  for (const target of candidates) {
    const exactIdx = smellVariants.findIndex(
      (sv) => String(sv?.name || "").trim().toLowerCase() === target
    );
    if (exactIdx !== -1) return exactIdx;
  }

  for (const target of candidates) {
    const partialIdx = smellVariants.findIndex((sv) => {
      const svName = String(sv?.name || "").trim().toLowerCase();
      return svName && (target.includes(svName) || svName.includes(target));
    });
    if (partialIdx !== -1) return partialIdx;
  }

  return -1;
};

const findMatchingVolumeIndex = (volumeOptions = [], plain = {}) => {
  if (!Array.isArray(volumeOptions) || volumeOptions.length === 0) return -1;

  const rawLabel = String(plain?.volumeLabel || plain?.variant || "")
    .trim()
    .toLowerCase();
  const rawCompact = normalizeCompact(rawLabel);

  if (rawLabel) {
    const exactIdx = volumeOptions.findIndex((v) => {
      const lbl = String(v?.label || "").trim().toLowerCase();
      const mlLbl = v?.volumeMl ? `${v.volumeMl}ml` : "";
      return (
        lbl === rawLabel ||
        mlLbl === rawLabel ||
        (rawCompact && normalizeCompact(lbl) === rawCompact)
      );
    });
    if (exactIdx !== -1) return exactIdx;

    const partialIdx = volumeOptions.findIndex((v) => {
      const lbl = String(v?.label || "").trim().toLowerCase();
      const mlLbl = v?.volumeMl ? `${v.volumeMl}ml` : "";
      return (
        (lbl && rawLabel.includes(lbl)) || (mlLbl && rawLabel.includes(mlLbl))
      );
    });
    if (partialIdx !== -1) return partialIdx;
  }

  const numericMatch = rawLabel.match(/(\d+)\s*ml/);
  if (numericMatch) {
    const ml = Number(numericMatch[1]);
    return volumeOptions.findIndex((v) => Number(v?.volumeMl) === ml);
  }

  return -1;
};

const syncSmellVariantsStock = (productDoc) => {
  if (!Array.isArray(productDoc?.smellVariants)) return;
  productDoc.smellVariants.forEach((sv) => {
    const vols = Array.isArray(sv?.volumeOptions) ? sv.volumeOptions : [];
    if (vols.length > 0) {
      let sum = 0;
      vols.forEach((v) => {
        const s = toNonNegInt(v.stock, 0);
        v.stock = s;
        v.inStock = s > 0;
        sum += s;
      });
      sv.stock = sum;
    } else {
      sv.stock = toNonNegInt(sv.stock, 0);
    }
  });
};

const syncVariantInStockFlags = (productDoc) => {
  if (Array.isArray(productDoc?.variants)) {
    productDoc.variants.forEach((v) => {
      if (hasExplicitStock(v)) {
        v.stock = toNonNegInt(v.stock, 0);
        v.inStock = v.stock > 0;
      }
    });
  }
  if (Array.isArray(productDoc?.colorOptions)) {
    productDoc.colorOptions.forEach((c) => {
      if (Array.isArray(c?.ramRomOptions)) {
        c.ramRomOptions.forEach((r) => {
          if (hasExplicitStock(r)) {
            r.stock = toNonNegInt(r.stock, 0);
            r.inStock = r.stock > 0;
          }
        });
      }
    });
  }
  syncSmellVariantsStock(productDoc);
};

const computeProductAvailableStock = (productDoc) => {
  if (
    Array.isArray(productDoc?.smellVariants) &&
    productDoc.smellVariants.length > 0
  ) {
    syncSmellVariantsStock(productDoc);
    return productDoc.smellVariants.reduce(
      (sum, sv) => sum + toNonNegInt(sv.stock, 0),
      0
    );
  }

  if (
    Array.isArray(productDoc?.colorOptions) &&
    productDoc.colorOptions.length > 0
  ) {
    let totalFromColors = 0;
    let hasAnyColorStock = false;

    for (const col of productDoc.colorOptions) {
      if (Array.isArray(col?.ramRomOptions) && col.ramRomOptions.length > 0) {
        const hasRamStock = col.ramRomOptions.some((r) => hasExplicitStock(r));
        if (hasRamStock) {
          hasAnyColorStock = true;
          const colRamSum = col.ramRomOptions.reduce(
            (sum, r) =>
              sum + (hasExplicitStock(r) ? toNonNegInt(r.stock, 0) : 0),
            0
          );
          col.stock = colRamSum;
          totalFromColors += colRamSum;
        } else if (hasExplicitStock(col)) {
          hasAnyColorStock = true;
          totalFromColors += toNonNegInt(col.stock, 0);
        }
      } else if (hasExplicitStock(col)) {
        hasAnyColorStock = true;
        totalFromColors += toNonNegInt(col.stock, 0);
      }
    }

    if (hasAnyColorStock) {
      return totalFromColors;
    }
  }

  if (Array.isArray(productDoc?.variants) && productDoc.variants.length > 0) {
    const hasVariantStock = productDoc.variants.some((v) =>
      hasExplicitStock(v)
    );
    if (hasVariantStock) {
      return productDoc.variants.reduce(
        (sum, v) => sum + (hasExplicitStock(v) ? toNonNegInt(v.stock, 0) : 0),
        0
      );
    }
  }

  return toNonNegInt(productDoc?.stock, 0);
};

const computeServerDeliveryFee = (
  fulfillmentMode,
  pincode = "",
  subtotal = 0
) => {
  if (fulfillmentMode !== "delivery") return 0;
  if (subtotal >= FREE_DELIVERY_THRESHOLD) return 0;

  const pin = String(pincode || "")
    .replace(/\D/g, "")
    .slice(0, 6);
  if (!/^[1-9]\d{5}$/.test(pin)) return 49;
  if (pin.startsWith("380")) return 49;
  if (pin.startsWith("387")) return 59;
  if (/^(36|37|38|39)/.test(pin)) return 69;
  if (
    ["110", "400", "560", "500", "600", "700"].some((p) => pin.startsWith(p))
  ) {
    return 79;
  }
  return 99;
};

const computeServerCouponDiscount = async (
  rawCode = "",
  items = [],
  subtotal = 0
) => {
  const code = String(rawCode || "")
    .trim()
    .toUpperCase();
  if (!code || subtotal <= 0) return { couponCode: "", couponDiscount: 0 };

  const itemList = Array.isArray(items) ? items : [];
  let matchedCoupon = null;
  let eligibleSubtotal = subtotal;

  for (const it of itemList) {
    const doc = await findProductDocByItem(it);
    const coupons = Array.isArray(doc?.coupons) ? doc.coupons : [];
    const found = coupons.find(
      (c) =>
        c &&
        c.isActive !== false &&
        String(c.code || "").trim().toUpperCase() === code
    );
    if (found) {
      matchedCoupon = found;
      const itemTotal = toNonNegNumber(
        it?.lineTotal,
        toNonNegNumber(it?.price, 0) * Math.max(1, toNonNegInt(it?.qty, 1))
      );
      eligibleSubtotal = Math.max(itemTotal, subtotal);
      break;
    }
  }

  if (!matchedCoupon) {
    return { couponCode: "", couponDiscount: 0 };
  }

  const minOrder = Math.max(0, toNonNegNumber(matchedCoupon.minOrderValue, 0));
  if (eligibleSubtotal < minOrder) {
    return { couponCode: "", couponDiscount: 0 };
  }

  const value = Math.max(0, toNonNegNumber(matchedCoupon.discountValue, 0));
  if (value <= 0) {
    return { couponCode: "", couponDiscount: 0 };
  }

  let discount =
    matchedCoupon.discountType === "percent"
      ? (eligibleSubtotal * value) / 100
      : value;

  const maxDiscount = Math.max(0, toNonNegNumber(matchedCoupon.maxDiscount, 0));
  if (maxDiscount > 0) {
    discount = Math.min(discount, maxDiscount);
  }

  discount = Math.max(0, Math.min(subtotal, Math.round(discount)));
  return discount > 0
    ? { couponCode: code, couponDiscount: discount }
    : { couponCode: "", couponDiscount: 0 };
};

const computeServerPrepaidDiscount = (
  productDoc,
  lineTotal = 0,
  isPrepaid = false
) => {
  if (!isPrepaid || !productDoc || lineTotal <= 0) return 0;

  const cfg = productDoc.prepaidDiscount;
  if (!cfg || !cfg.enabled) return 0;

  const minOrderValue = Math.max(0, toNonNegNumber(cfg.minOrderValue, 0));
  if (minOrderValue > 0 && lineTotal < minOrderValue) return 0;

  const rawVal = Math.max(0, toNonNegNumber(cfg.discountValue, 0));
  if (rawVal <= 0) return 0;

  const discountType = cfg.discountType === "percent" ? "percent" : "flat";
  let discount =
    discountType === "percent"
      ? (lineTotal * Math.min(100, rawVal)) / 100
      : rawVal;

  const maxDiscount = Math.max(0, toNonNegNumber(cfg.maxDiscount, 0));
  if (maxDiscount > 0) {
    discount = Math.min(discount, maxDiscount);
  }

  return Math.max(0, Math.min(lineTotal, Math.round(discount)));
};

const applyStockDeltaToProduct = (prod, entry, direction) => {
  const plain = toPlainItem(entry);
  const qty = Math.max(1, toNonNegInt(plain?.qty, 1));
  const delta = direction * qty;

  const sIdx = findMatchingSmellIndex(prod.smellVariants, plain);
  if (sIdx !== -1) {
    const sv = prod.smellVariants[sIdx];
    const vols = Array.isArray(sv?.volumeOptions) ? sv.volumeOptions : [];
    const vIdx = findMatchingVolumeIndex(vols, plain);

    if (vIdx !== -1) {
      const nextVStock = Math.max(0, toNonNegInt(vols[vIdx].stock, 0) + delta);
      vols[vIdx].stock = nextVStock;
      vols[vIdx].inStock = nextVStock > 0;
      syncSmellVariantsStock(prod);
      return { mode: "smellVolume", qty };
    }

    sv.stock = Math.max(0, toNonNegInt(sv.stock, 0) + delta);
    syncSmellVariantsStock(prod);
    return { mode: "smell", qty };
  }

  const cIdx = findMatchingColorIndex(prod.colorOptions, plain?.color);
  const colObj = cIdx !== -1 ? prod.colorOptions[cIdx] : null;
  const ramList = Array.isArray(colObj?.ramRomOptions)
    ? colObj.ramRomOptions
    : [];
  const rIdx = findMatchingRamRomIndex(ramList, plain?.variant);

  if (cIdx !== -1 && rIdx !== -1) {
    const nextRStock = Math.max(0, toNonNegInt(ramList[rIdx].stock, 0) + delta);
    ramList[rIdx].stock = nextRStock;
    ramList[rIdx].inStock = nextRStock > 0;
    return { mode: "ramRom", qty };
  }

  if (cIdx !== -1) {
    colObj.stock = Math.max(0, toNonNegInt(colObj.stock, 0) + delta);
    return { mode: "color", qty };
  }

  const vIdx = findMatchingRamRomIndex(prod.variants, plain?.variant);
  if (vIdx !== -1) {
    const nextVStock = Math.max(
      0,
      toNonNegInt(prod.variants[vIdx].stock, 0) + delta
    );
    prod.variants[vIdx].stock = nextVStock;
    prod.variants[vIdx].inStock = nextVStock > 0;
    return { mode: "variant", qty };
  }

  return { mode: "direct", qty };
};

const deductStockForItems = async (normalizedItems) => {
  const groupedByProduct = new Map();

  for (const item of normalizedItems) {
    const plain = toPlainItem(item);
    const docKey = String(plain?._resolvedDocId || "").trim();
    if (!docKey || !mongoose.Types.ObjectId.isValid(docKey)) continue;

    if (!groupedByProduct.has(docKey)) {
      groupedByProduct.set(docKey, { totalQty: 0, entries: [] });
    }
    const bucket = groupedByProduct.get(docKey);
    const qty = Math.max(1, toNonNegInt(plain.qty, 1));
    bucket.totalQty += qty;
    bucket.entries.push({ ...plain, qty });
  }

  const loadedProducts = new Map();

  for (const [docKey, bucket] of groupedByProduct.entries()) {
    const prod = await Product.findById(docKey);
    if (!prod) continue;

    const currentTotalStock = computeProductAvailableStock(prod);
    if (bucket.totalQty > currentTotalStock) {
      return {
        ok: false,
        message: `Only ${currentTotalStock} unit(s) available in stock for "${prod.title}" (requested: ${bucket.totalQty}).`,
      };
    }

    const perSmellVolumeRequested = new Map();
    const perSmellRequested = new Map();
    const perRamRomRequested = new Map();
    const perColorRequested = new Map();
    const perTopVariantRequested = new Map();
    let directProductRequested = 0;

    for (const entry of bucket.entries) {
      const sIdx = findMatchingSmellIndex(prod.smellVariants, entry);
      if (sIdx !== -1) {
        const sv = prod.smellVariants[sIdx];
        const vols = Array.isArray(sv?.volumeOptions) ? sv.volumeOptions : [];
        const vIdx = findMatchingVolumeIndex(vols, entry);

        if (vIdx !== -1 && hasExplicitStock(vols[vIdx])) {
          const key = `${sIdx}:${vIdx}`;
          const nextReq = (perSmellVolumeRequested.get(key) || 0) + entry.qty;
          const avail = toNonNegInt(vols[vIdx].stock, 0);
          if (nextReq > avail) {
            return {
              ok: false,
              message: `Only ${avail} unit(s) available for "${prod.title}" (${sv.name} - ${vols[vIdx].label}).`,
            };
          }
          perSmellVolumeRequested.set(key, nextReq);
        } else if (hasExplicitStock(sv)) {
          const key = `${sIdx}`;
          const nextReq = (perSmellRequested.get(key) || 0) + entry.qty;
          const avail = toNonNegInt(sv.stock, 0);
          if (nextReq > avail) {
            return {
              ok: false,
              message: `Only ${avail} unit(s) available for "${prod.title}" (${sv.name}).`,
            };
          }
          perSmellRequested.set(key, nextReq);
        } else {
          directProductRequested += entry.qty;
        }
        continue;
      }

      const cIdx = findMatchingColorIndex(prod.colorOptions, entry.color);
      const colObj = cIdx !== -1 ? prod.colorOptions[cIdx] : null;
      const ramList = Array.isArray(colObj?.ramRomOptions)
        ? colObj.ramRomOptions
        : [];
      const rIdx = findMatchingRamRomIndex(ramList, entry.variant);

      if (cIdx !== -1 && rIdx !== -1 && hasExplicitStock(ramList[rIdx])) {
        const key = `${cIdx}:${rIdx}`;
        const nextReq = (perRamRomRequested.get(key) || 0) + entry.qty;
        const avail = toNonNegInt(ramList[rIdx].stock, 0);
        if (nextReq > avail) {
          return {
            ok: false,
            message: `Only ${avail} unit(s) available for "${prod.title}" (${colObj.name} - ${getRamRomLabel(
              ramList[rIdx]
            )}).`,
          };
        }
        perRamRomRequested.set(key, nextReq);
      } else if (cIdx !== -1 && hasExplicitStock(colObj)) {
        const key = `${cIdx}`;
        const nextReq = (perColorRequested.get(key) || 0) + entry.qty;
        const avail = toNonNegInt(colObj.stock, 0);
        if (nextReq > avail) {
          return {
            ok: false,
            message: `Only ${avail} unit(s) available for "${prod.title}" (${colObj.name}).`,
          };
        }
        perColorRequested.set(key, nextReq);
      } else {
        const vIdx = findMatchingRamRomIndex(prod.variants, entry.variant);
        if (vIdx !== -1 && hasExplicitStock(prod.variants[vIdx])) {
          const key = `${vIdx}`;
          const nextReq = (perTopVariantRequested.get(key) || 0) + entry.qty;
          const avail = toNonNegInt(prod.variants[vIdx].stock, 0);
          if (nextReq > avail) {
            return {
              ok: false,
              message: `Only ${avail} unit(s) available for "${prod.title}" (${getRamRomLabel(
                prod.variants[vIdx]
              )}).`,
            };
          }
          perTopVariantRequested.set(key, nextReq);
        } else {
          directProductRequested += entry.qty;
        }
      }
    }

    if (directProductRequested > currentTotalStock) {
      return {
        ok: false,
        message: `Only ${currentTotalStock} unit(s) available in stock for "${prod.title}" (requested: ${directProductRequested}).`,
      };
    }

    loadedProducts.set(docKey, {
      prod,
      currentTotalStock,
      entries: bucket.entries,
      prevStock: toNonNegInt(prod.stock, 0),
      prevVariants: prod.variants
        ? JSON.parse(JSON.stringify(prod.variants))
        : [],
      prevColorOptions: prod.colorOptions
        ? JSON.parse(JSON.stringify(prod.colorOptions))
        : [],
      prevSmellVariants: prod.smellVariants
        ? JSON.parse(JSON.stringify(prod.smellVariants))
        : [],
    });
  }

  const savedSnapshots = [];
  try {
    for (const [, state] of loadedProducts.entries()) {
      const { prod, currentTotalStock, entries } = state;
      let touchedStructuredStock = false;
      let directDeductQty = 0;

      for (const entry of entries) {
        const res = applyStockDeltaToProduct(prod, entry, -1);
        if (res.mode === "direct") {
          directDeductQty += res.qty;
        } else {
          touchedStructuredStock = true;
        }
      }

      if (touchedStructuredStock) {
        prod.stock = computeProductAvailableStock(prod);
        syncVariantInStockFlags(prod);
      } else if (directDeductQty > 0) {
        prod.stock = Math.max(0, currentTotalStock - directDeductQty);
        syncVariantInStockFlags(prod);
      }

      if (typeof prod.markModified === "function") {
        prod.markModified("smellVariants");
        prod.markModified("colorOptions");
        prod.markModified("variants");
      }

      await prod.save();
      savedSnapshots.push(state);
    }

    return { ok: true };
  } catch (err) {
    for (const snap of savedSnapshots) {
      try {
        snap.prod.stock = snap.prevStock;
        snap.prod.variants = snap.prevVariants;
        snap.prod.colorOptions = snap.prevColorOptions;
        snap.prod.smellVariants = snap.prevSmellVariants;
        await snap.prod.save();
      } catch {
        // Best-effort rollback
      }
    }
    throw err;
  }
};

const restoreStockForOrder = async (orderDoc) => {
  const items = Array.isArray(orderDoc?.items) ? orderDoc.items : [];
  if (items.length === 0) return;

  const groupedByProduct = new Map();

  for (const rawItem of items) {
    const plain = toPlainItem(rawItem);
    const prod = await findProductDocByItem(plain);
    if (!prod) {
      console.warn(
        `[restoreStockForOrder] Product not found for item: ${String(
          plain?.title || plain?.productId || "unknown"
        )}`
      );
      continue;
    }

    const docKey = String(prod._id);
    const qty = Math.max(1, toNonNegInt(plain?.qty, 1));
    if (!groupedByProduct.has(docKey)) {
      groupedByProduct.set(docKey, { prod, entries: [] });
    }
    groupedByProduct.get(docKey).entries.push({ ...plain, qty });
  }

  for (const [, bucket] of groupedByProduct.entries()) {
    const { prod, entries } = bucket;
    let touchedStructuredStock = false;
    let directRestoreQty = 0;

    for (const entry of entries) {
      const res = applyStockDeltaToProduct(prod, entry, +1);
      if (res.mode === "direct") {
        directRestoreQty += res.qty;
      } else {
        touchedStructuredStock = true;
      }
    }

    if (touchedStructuredStock) {
      prod.stock = computeProductAvailableStock(prod);
      syncVariantInStockFlags(prod);
    } else if (directRestoreQty > 0) {
      prod.stock = toNonNegInt(prod.stock, 0) + directRestoreQty;
      syncVariantInStockFlags(prod);
    }

    if (typeof prod.markModified === "function") {
      prod.markModified("smellVariants");
      prod.markModified("colorOptions");
      prod.markModified("variants");
    }

    await prod.save();
  }
};

const buildValidatedOrderPayload = async (
  body = {},
  user = null,
  session = null
) => {
  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) {
    return {
      ok: false,
      status: 400,
      message: "At least 1 item is required in the cart to place an order.",
    };
  }

  const cleanName = String(body.customerName ?? user?.name ?? "").trim();
  const cleanPhone = String(body.customerPhone ?? user?.phone ?? "").trim();
  const cleanEmail = String(body.customerEmail ?? user?.email ?? "")
    .trim()
    .toLowerCase();
  const cleanAddress = String(body.address ?? "").trim();

  if (!cleanName || !cleanPhone || !cleanAddress) {
    return {
      ok: false,
      status: 400,
      message:
        "Customer name, phone number, and delivery/pickup address are required.",
    };
  }

  const paymentMethod = String(
    body.paymentMethod || "UPI (GPay / PhonePe / Paytm)"
  ).trim();
  const isPrepaidPayment = isPrepaidPaymentMethod(paymentMethod);

  const normalizedItems = [];

  for (let idx = 0; idx < rawItems.length; idx += 1) {
    const item = rawItems[idx] || {};
    const qty = Math.max(1, toNonNegInt(item.qty ?? item.quantity, 1));
    const rawPid =
      extractObjectIdString(item.productId) ||
      extractObjectIdString(item._id) ||
      extractObjectIdString(item.id) ||
      "";
    const parsed = parseVariantAndSmellFromItem(item);
    const variant = parsed.variant;
    const color = parsed.color;
    const smellVariant = parsed.smellVariant;
    const volumeLabel = parsed.volumeLabel;

    const dbProd = await findProductDocByItem(item);

    let price = toNonNegNumber(item.price ?? item.sellingPrice, 0);
    let mrp = Math.max(
      price,
      toNonNegNumber(item.mrp ?? item.originalPrice, price)
    );
    let title = String(item.title || item.name || "Store Item").trim();
    let brand = String(item.brand || "ZD Mobile").trim();
    let image = String(item.image || "");

    if (dbProd) {
      const basePrice = toNonNegNumber(
        dbProd.price ?? dbProd.sellingPrice,
        price
      );
      const baseMrp = Math.max(
        basePrice,
        toNonNegNumber(dbProd.mrp ?? dbProd.originalPrice, basePrice)
      );

      const sIdx = findMatchingSmellIndex(dbProd.smellVariants, {
        smellVariant,
        color,
        variant,
      });
      const svObj = sIdx !== -1 ? dbProd.smellVariants[sIdx] : null;
      const vols = Array.isArray(svObj?.volumeOptions) ? svObj.volumeOptions : [];
      const vIdx = findMatchingVolumeIndex(vols, { volumeLabel, variant });
      const matchedVol = vIdx !== -1 ? vols[vIdx] : null;

      const cIdx = findMatchingColorIndex(dbProd.colorOptions, color);
      const colObj = cIdx !== -1 ? dbProd.colorOptions[cIdx] : null;
      const ramList = Array.isArray(colObj?.ramRomOptions)
        ? colObj.ramRomOptions
        : [];
      const rIdx = findMatchingRamRomIndex(ramList, variant);
      const matchedRam = rIdx !== -1 ? ramList[rIdx] : null;

      if (matchedVol) {
        price = Math.max(0, toNonNegNumber(matchedVol.price, basePrice));
        mrp =
          toNonNegNumber(matchedVol.mrp, 0) > price
            ? toNonNegNumber(matchedVol.mrp, price)
            : Math.max(price, baseMrp);
      } else if (matchedRam) {
        const hasExplicitRPrice =
          matchedRam.price !== undefined &&
          matchedRam.price !== null &&
          String(matchedRam.price).trim() !== "";
        price = hasExplicitRPrice
          ? Math.max(0, toNonNegNumber(matchedRam.price, basePrice))
          : Math.max(0, basePrice + toSignedNumber(matchedRam.priceDelta, 0));
        mrp =
          toNonNegNumber(matchedRam.mrp, 0) > price
            ? toNonNegNumber(matchedRam.mrp, price)
            : Math.max(price, baseMrp);
      } else {
        const vIdx2 = findMatchingRamRomIndex(dbProd.variants, variant);
        const matchedVariant = vIdx2 !== -1 ? dbProd.variants[vIdx2] : null;
        const delta = matchedVariant
          ? toSignedNumber(matchedVariant.priceDelta, 0)
          : 0;

        price = Math.max(0, basePrice + delta);
        mrp =
          matchedVariant && toNonNegNumber(matchedVariant.mrp, 0) > price
            ? toNonNegNumber(matchedVariant.mrp, price)
            : Math.max(price, baseMrp + Math.max(0, delta));
      }

      title = String(dbProd.title || dbProd.name || title).trim();
      brand = String(dbProd.brand || brand).trim();
      image =
        image ||
        String(
          svObj?.image ||
            colObj?.image ||
            dbProd.image ||
            (Array.isArray(dbProd.images) ? dbProd.images[0] : "") ||
            ""
        ).trim();
    }

    const lineTotal = price * qty;
    const itemPrepaidDiscount = computeServerPrepaidDiscount(
      dbProd,
      lineTotal,
      isPrepaidPayment
    );

    normalizedItems.push({
      productId: dbProd ? String(dbProd._id) : rawPid || `item_${idx + 1}`,
      _resolvedDocId: dbProd ? String(dbProd._id) : "",
      title,
      brand,
      variant,
      color,
      smellVariant,
      volumeLabel,
      image,
      qty,
      price,
      mrp,
      lineTotal,
      prepaidDiscount: itemPrepaidDiscount,
      units: [],
    });
  }

  const orderItemsPayload = normalizedItems.map(
    ({ _resolvedDocId, ...rest }) => rest
  );

  const computedItemsCount = orderItemsPayload.reduce(
    (sum, it) => sum + it.qty,
    0
  );
  const subtotal = orderItemsPayload.reduce((sum, it) => sum + it.lineTotal, 0);
  const mrpTotal = orderItemsPayload.reduce(
    (sum, it) => sum + it.mrp * it.qty,
    0
  );

  const fulfillmentMode =
    body.fulfillmentMode === "delivery" ? "delivery" : "pickup";
  const cleanLandmark =
    fulfillmentMode === "delivery"
      ? String(body.landmark ?? user?.landmark ?? "").trim()
      : "";
  const cleanPincode =
    String(body.pincode ?? user?.pincode ?? "380021")
      .replace(/\D/g, "")
      .slice(0, 6) || "380021";

  const itemDiscount = Math.max(0, mrpTotal - subtotal);
  const { couponCode, couponDiscount } = await computeServerCouponDiscount(
    body.couponCode,
    orderItemsPayload,
    subtotal
  );

  const rawPrepaidSum = orderItemsPayload.reduce(
    (sum, it) => sum + toNonNegNumber(it.prepaidDiscount, 0),
    0
  );
  const prepaidDiscount = isPrepaidPayment
    ? Math.max(
        0,
        Math.min(Math.max(0, subtotal - couponDiscount), rawPrepaidSum)
      )
    : 0;

  const deliveryFee = computeServerDeliveryFee(
    fulfillmentMode,
    cleanPincode,
    subtotal
  );
  const discountedSubtotal = Math.max(
    0,
    subtotal - couponDiscount - prepaidDiscount
  );
  const totalAmount = Math.max(0, discountedSubtotal + deliveryFee);
  const totalSavings = itemDiscount + couponDiscount + prepaidDiscount;

  return {
    ok: true,
    cleanName,
    cleanPhone,
    cleanEmail,
    cleanAddress,
    cleanLandmark,
    paymentMethod,
    isPrepaidPayment,
    normalizedItems,
    orderItemsPayload,
    computedItemsCount,
    subtotal,
    mrpTotal,
    itemDiscount,
    couponCode,
    couponDiscount,
    prepaidDiscount,
    discountedSubtotal,
    totalSavings,
    deliveryFee,
    totalAmount,
    fulfillmentMode,
    cleanPincode,
    sessionUserId: user?._id || session?.userId || null,
  };
};

const persistOrderWithStockAndEmail = async ({
  body,
  pricing,
  paymentMethod,
  paymentStatus,
  razorpayOrderId = "",
  razorpayPaymentId = "",
  razorpaySignature = "",
}) => {
  const stockCheck = await deductStockForItems(pricing.normalizedItems);
  if (!stockCheck.ok) {
    return {
      ok: false,
      status: 400,
      message: stockCheck.message,
    };
  }

  const providedOrderNum = String(body.id || body.orderNumber || "").trim();
  let orderNumber =
    providedOrderNum ||
    `ZD-${Math.floor(100000 + Math.random() * 900000)}`;

  const existingOrder = await Order.findOne({ orderNumber }).lean();
  if (existingOrder) {
    orderNumber = `ZD-${Math.floor(100000 + Math.random() * 900000)}-${Date.now()
      .toString()
      .slice(-3)}`;
  }

  let created;
  try {
    created = await Order.create({
      orderNumber,
      user: pricing.sessionUserId,
      customerName: pricing.cleanName,
      customerPhone: pricing.cleanPhone,
      customerEmail: pricing.cleanEmail,
      fulfillmentMode: pricing.fulfillmentMode,
      pickupBranch: String(body.pickupBranch || "").trim(),
      pickupBranchLabel: String(body.pickupBranchLabel || "").trim(),
      pickupSlot: String(body.pickupSlot || "").trim(),
      pincode: pricing.cleanPincode,
      landmark: pricing.cleanLandmark,
      deliveryPlace: String(body.deliveryPlace || "").trim(),
      deliveryZone: String(body.deliveryZone || "").trim(),
      estimatedDelivery: String(body.estimatedDelivery || "").trim(),
      address: pricing.cleanAddress,
      orderNote: String(body.orderNote || "").trim(),
      paymentMethod,
      isPrepaidPayment: Boolean(pricing.isPrepaidPayment),
      paymentStatus,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      paidAt: paymentStatus === "Paid" ? new Date() : null,
      upiId: String(body.upiId || "").trim(),
      items: pricing.orderItemsPayload,
      totalItems: pricing.computedItemsCount,
      mrpTotal: pricing.mrpTotal,
      itemDiscount: pricing.itemDiscount,
      subtotal: pricing.subtotal,
      couponCode: pricing.couponCode,
      couponDiscount: pricing.couponDiscount,
      prepaidDiscount: pricing.prepaidDiscount,
      discountedSubtotal: pricing.discountedSubtotal,
      totalSavings: pricing.totalSavings,
      deliveryFee: pricing.deliveryFee,
      totalAmount: pricing.totalAmount,
      status: "Confirmed",
      trackingNumber:
        pricing.fulfillmentMode === "pickup"
          ? ""
          : String(body.trackingNumber || body.trackingNo || "").trim(),
      courierPartner:
        pricing.fulfillmentMode === "pickup"
          ? ""
          : String(
              body.courierPartner || body.courierName || body.courier || ""
            ).trim(),
      shippedAt: null,
      deliveredAt: null,
      cancelledAt: null,
      invoiceSentAt: null,
    });
  } catch (createErr) {
    try {
      await restoreStockForOrder({ items: pricing.orderItemsPayload });
    } catch (rollbackErr) {
      console.error("Order.create stock rollback failed:", rollbackErr);
    }
    throw createErr;
  }

  if (pricing.sessionUserId) {
    try {
      await Cart.deleteOne({ user: pricing.sessionUserId });
    } catch (cartErr) {
      console.error("Failed to clear user cart after order:", cartErr);
    }
  }

  if (pricing.cleanEmail) {
    try {
      await sendOrderPlacedEmail(created);
    } catch (mailErr) {
      console.error("Order placed email failed:", mailErr);
    }
  }

  return {
    ok: true,
    status: 201,
    order: formatOrderResponse(created),
  };
};

// POST /api/orders/razorpay/create-order
export const createRazorpayOrder = async (req, res) => {
  try {
    const rzp = getRazorpayClient();
    if (!rzp) {
      return res.status(500).json({
        ok: false,
        message: "Razorpay keys are not configured on the server.",
      });
    }

    const body = req.body || {};
    const pricing = await buildValidatedOrderPayload(
      body,
      req.user,
      req.session
    );
    if (!pricing.ok) {
      return res.status(pricing.status || 400).json({
        ok: false,
        message: pricing.message,
      });
    }

    const amountInPaise = Math.round(pricing.totalAmount * 100);
    if (amountInPaise <= 0) {
      return res.status(400).json({
        ok: false,
        message: "Order total must be greater than zero for online payment.",
      });
    }

    const receiptId = `rcpt_${Date.now()}_${Math.floor(
      1000 + Math.random() * 9000
    )}`;

    const razorpayOrder = await rzp.client.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: receiptId,
      notes: {
        customerName: pricing.cleanName,
        customerPhone: pricing.cleanPhone,
        fulfillmentMode: pricing.fulfillmentMode,
        couponCode: pricing.couponCode || "",
        couponDiscount: String(pricing.couponDiscount || 0),
        prepaidDiscount: String(pricing.prepaidDiscount || 0),
      },
    });

    return res.status(200).json({
      ok: true,
      keyId: rzp.keyId,
      razorpayOrder,
      amount: pricing.totalAmount,
      couponCode: pricing.couponCode,
      couponDiscount: pricing.couponDiscount,
      prepaidDiscount: pricing.prepaidDiscount,
      amountInPaise,
      currency: "INR",
    });
  } catch (error) {
    console.error("createRazorpayOrder error:", error);
    return res.status(500).json({
      ok: false,
      message: error.message || "Failed to initialize Razorpay payment.",
    });
  }
};

// POST /api/orders/razorpay/verify
export const verifyRazorpayPayment = async (req, res) => {
  try {
    const rzp = getRazorpayClient();
    if (!rzp) {
      return res.status(500).json({
        ok: false,
        message: "Razorpay keys are not configured on the server.",
      });
    }

    const body = req.body || {};
    const razorpayOrderId = String(body.razorpay_order_id || "").trim();
    const razorpayPaymentId = String(body.razorpay_payment_id || "").trim();
    const razorpaySignature = String(body.razorpay_signature || "").trim();

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({
        ok: false,
        message: "Missing Razorpay payment verification details.",
      });
    }

    const expectedSignature = crypto
      .createHmac("sha256", rzp.keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest("hex");

    const isSignatureValid =
      expectedSignature.length === razorpaySignature.length &&
      crypto.timingSafeEqual(
        Buffer.from(expectedSignature),
        Buffer.from(razorpaySignature)
      );

    if (!isSignatureValid) {
      return res.status(400).json({
        ok: false,
        message: "Payment signature verification failed. Order was not placed.",
      });
    }

    const existingPaidOrder = await Order.findOne({ razorpayPaymentId });
    if (existingPaidOrder) {
      return res.status(200).json({
        ok: true,
        message: "Payment already verified and order placed.",
        order: formatOrderResponse(existingPaidOrder),
      });
    }

    const pricing = await buildValidatedOrderPayload(
      body,
      req.user,
      req.session
    );
    if (!pricing.ok) {
      return res.status(pricing.status || 400).json({
        ok: false,
        message: pricing.message,
      });
    }

    const paymentMethod = pricing.paymentMethod;

    const saved = await persistOrderWithStockAndEmail({
      body,
      pricing,
      paymentMethod,
      paymentStatus: "Paid",
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });

    if (!saved.ok) {
      return res.status(saved.status || 400).json({
        ok: false,
        message: saved.message,
      });
    }

    return res.status(201).json({
      ok: true,
      message: "Payment verified and order placed successfully.",
      order: saved.order,
    });
  } catch (error) {
    console.error("verifyRazorpayPayment error:", error);
    return res.status(500).json({
      ok: false,
      message: error.message || "Failed to verify payment and place order.",
    });
  }
};

// POST /api/orders (Offline / Pay-at-store / COD orders)
export const createOrder = async (req, res) => {
  try {
    const body = req.body || {};
    const paymentMethod = String(
      body.paymentMethod || "UPI (GPay / PhonePe / Paytm)"
    ).trim();

    if (!isOfflinePaymentMethod(paymentMethod)) {
      return res.status(400).json({
        ok: false,
        message:
          "Online payment methods must be completed and verified through Razorpay checkout.",
      });
    }

    const pricing = await buildValidatedOrderPayload(
      body,
      req.user,
      req.session
    );
    if (!pricing.ok) {
      return res.status(pricing.status || 400).json({
        ok: false,
        message: pricing.message,
      });
    }

    if (isCodPaymentMethod(paymentMethod)) {
      const codCheck = getCodEligibilityForItems(
        pricing.orderItemsPayload,
        pricing.couponDiscount,
        pricing.subtotal
      );
      const codEligibleTotal =
        Math.max(0, pricing.subtotal - pricing.couponDiscount) +
        pricing.deliveryFee;

      if (!codCheck.eligible || codEligibleTotal > COD_MAX_ITEM_PRICE) {
        const titles = codCheck.blockedItems
          .map((it) => `${it.title} (₹${it.effectiveUnitPrice})`)
          .join(", ");
        return res.status(400).json({
          ok: false,
          code: "COD_NOT_AVAILABLE_ABOVE_999",
          message:
            codEligibleTotal > COD_MAX_ITEM_PRICE
              ? `Cash on Delivery is only available for orders up to ₹${COD_MAX_ITEM_PRICE} including delivery charges.`
              : `Cash on Delivery is only available for products priced up to ₹${COD_MAX_ITEM_PRICE} after discount. Not eligible: ${titles}.`,
        });
      }
    }

    const saved = await persistOrderWithStockAndEmail({
      body,
      pricing,
      paymentMethod,
      paymentStatus: "Pending",
    });

    if (!saved.ok) {
      return res.status(saved.status || 400).json({
        ok: false,
        message: saved.message,
      });
    }

    return res.status(201).json({
      ok: true,
      message: "Order placed successfully",
      order: saved.order,
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      message: error.message || "Failed to create order",
    });
  }
};

// GET /api/orders/my
export const getMyOrders = async (req, res) => {
  try {
    const cleanUserPhone = normalizePhone(req.user?.phone);
    const orConditions = [];

    if (req.user?._id) {
      orConditions.push({ user: req.user._id });
    }
    if (req.user?.phone) {
      orConditions.push({ customerPhone: req.user.phone });
    }
    if (cleanUserPhone.length >= 10) {
      const last10 = cleanUserPhone.slice(-10);
      orConditions.push({
        customerPhone: { $regex: `${last10}$` },
      });
    }

    const orders =
      orConditions.length > 0
        ? await Order.find({ $or: orConditions }).sort({ createdAt: -1 })
        : [];

    return res.status(200).json({
      ok: true,
      orders: orders.map(formatOrderResponse),
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      message: error.message || "Failed to fetch orders",
    });
  }
};

// GET /api/orders (Admin)
export const getAllOrders = async (req, res) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 });
    return res.status(200).json({
      ok: true,
      orders: orders.map(formatOrderResponse),
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      message: error.message || "Failed to fetch all orders",
    });
  }
};

// PATCH /api/orders/:id/status (Admin & Customer Cancel)
export const updateOrderStatus = async (req, res) => {
  try {
    const {
      status,
      paymentStatus: incomingPaymentStatus,
      cancelReason,
      trackingNumber,
      trackingNo,
      courierPartner,
      courierName,
      courier,
      items: incomingItems,
    } = req.body || {};

    if (!ALLOWED_ORDER_STATUSES.includes(status)) {
      return res.status(400).json({
        ok: false,
        message: "Invalid order status",
      });
    }

    if (
      incomingPaymentStatus !== undefined &&
      incomingPaymentStatus !== null &&
      String(incomingPaymentStatus).trim() !== "" &&
      !ALLOWED_PAYMENT_STATUSES.includes(incomingPaymentStatus)
    ) {
      return res.status(400).json({
        ok: false,
        message: "Invalid payment status",
      });
    }

    const orderIdParam = String(req.params.id || "").trim();
    const order =
      (mongoose.Types.ObjectId.isValid(orderIdParam) &&
        (await Order.findById(orderIdParam))) ||
      (await Order.findOne({ orderNumber: orderIdParam }));

    if (!order) {
      return res.status(404).json({
        ok: false,
        message: `Order not found (${orderIdParam})`,
      });
    }

    const role = String(req.user?.role || "").toLowerCase();
    const isAdmin = role === "admin";

    const orderPhoneDigits = normalizePhone(order.customerPhone);
    const userPhoneDigits = normalizePhone(req.user?.phone);
    const isOwner =
      (order.user &&
        req.user?._id &&
        String(order.user) === String(req.user._id)) ||
      (orderPhoneDigits.length >= 10 &&
        userPhoneDigits.length >= 10 &&
        orderPhoneDigits.slice(-10) === userPhoneDigits.slice(-10));

    if (!isAdmin && !isOwner) {
      return res.status(403).json({
        ok: false,
        message: "You are not authorized to update this order's status",
      });
    }

    const prevStatus = String(order.status || "");
    const prevStatusLower = prevStatus.toLowerCase().trim();
    const nextStatusLower = String(status || "").toLowerCase().trim();
    const wasAlreadyCancelled = prevStatusLower === "cancelled";
    const wasAlreadyDelivered = prevStatusLower === "delivered";

    if (wasAlreadyCancelled && nextStatusLower !== "cancelled") {
      return res.status(400).json({
        ok: false,
        message: "Cannot update the status of a cancelled order",
      });
    }

    if (wasAlreadyDelivered && nextStatusLower !== "delivered") {
      return res.status(400).json({
        ok: false,
        message: "Cannot update the status of a delivered order",
      });
    }

    if (!isAdmin && status !== "Cancelled") {
      return res.status(403).json({
        ok: false,
        message: "Customers can only cancel an order",
      });
    }

    if (!isAdmin && status === "Cancelled") {
      if (NON_CANCELLABLE_FOR_CUSTOMER.has(prevStatusLower)) {
        return res.status(400).json({
          ok: false,
          message: `Order is already "${order.status}" and cannot be cancelled.`,
        });
      }
    }

    const isPickupOrder = order.fulfillmentMode === "pickup";
    const cleanTracking = isPickupOrder
      ? ""
      : String(trackingNumber ?? trackingNo ?? "").trim();
    const cleanCourier = isPickupOrder
      ? ""
      : String(courierPartner ?? courierName ?? courier ?? "").trim();

    if (
      isAdmin &&
      !isPickupOrder &&
      status === "Out for Delivery" &&
      !cleanTracking
    ) {
      return res.status(400).json({
        ok: false,
        message: "Tracking number is required for Out for Delivery status",
      });
    }

    const cleanReason =
      typeof cancelReason === "string" ? cancelReason.trim().slice(0, 300) : "";

    if (!isAdmin && status === "Cancelled" && !cleanReason) {
      return res.status(400).json({
        ok: false,
        message: "Cancellation reason is required to cancel an order",
      });
    }

    if (isAdmin && status === "Shipped" && Array.isArray(order.items)) {
      const reqItemsMap = new Map();
      if (Array.isArray(incomingItems)) {
        incomingItems.forEach((inc, idx) => {
          const keyByPid = extractObjectIdString(inc?.productId);
          if (keyByPid) {
            reqItemsMap.set(`${keyByPid}__${idx}`, inc);
          }
          reqItemsMap.set(`idx_${idx}`, inc);
        });
      }

      order.items = order.items.map((ordItem, idx) => {
        const plain = toPlainItem(ordItem);
        const pidStr = extractObjectIdString(plain.productId);
        const matchedReq =
          (pidStr && reqItemsMap.get(`${pidStr}__${idx}`)) ||
          reqItemsMap.get(`idx_${idx}`) ||
          (Array.isArray(incomingItems)
            ? incomingItems.find(
                (it) =>
                  extractObjectIdString(it?.productId) &&
                  extractObjectIdString(it?.productId) === pidStr
              )
            : null);

        const nextUnits = normalizeUnitsForQty(
          matchedReq?.units,
          plain.qty,
          plain.units
        );

        return {
          ...plain,
          units: nextUnits,
        };
      });

      if (typeof order.markModified === "function") {
        order.markModified("items");
      }
    }

    if (!wasAlreadyCancelled && status === "Cancelled") {
      await restoreStockForOrder(order);
    }

    order.status = status;

    if (isAdmin && incomingPaymentStatus) {
      order.paymentStatus = incomingPaymentStatus;
      if (incomingPaymentStatus === "Paid" && !order.paidAt) {
        order.paidAt = new Date();
      }
    } else if (
      isAdmin &&
      status === "Delivered" &&
      String(order.paymentStatus || "").toLowerCase() !== "refunded"
    ) {
      order.paymentStatus = "Paid";
      if (!order.paidAt) {
        order.paidAt = new Date();
      }
    }

    if (isPickupOrder) {
      order.trackingNumber = "";
      order.courierPartner = "";
    } else if (status === "Out for Delivery") {
      order.trackingNumber = cleanTracking;
      if (cleanCourier) {
        order.courierPartner = cleanCourier;
      }
    } else if (cleanTracking) {
      order.trackingNumber = cleanTracking;
      if (cleanCourier) {
        order.courierPartner = cleanCourier;
      }
    }

    if (status === "Shipped") {
      order.shippedAt = order.shippedAt || new Date();
    }

    if (status === "Delivered") {
      order.deliveredAt = order.deliveredAt || new Date();
      order.cancelledAt = null;
      order.cancelReason = "";
    } else if (status === "Cancelled") {
      if (cleanReason) {
        order.cancelReason = cleanReason;
      }
      order.cancelledAt = order.cancelledAt || new Date();
      order.deliveredAt = null;
    } else {
      order.cancelReason = "";
      order.cancelledAt = null;
      order.deliveredAt = null;
    }

    let updatedOrder = await order.save();

    let cancellationEmailResult = null;
    if (
      !wasAlreadyCancelled &&
      status === "Cancelled" &&
      updatedOrder.customerEmail
    ) {
      try {
        cancellationEmailResult = await sendOrderCancelledEmail(updatedOrder);
      } catch (mailErr) {
        console.error("sendOrderCancelledEmail failed:", mailErr);
        cancellationEmailResult = {
          sent: false,
          error: mailErr?.message || "Cancellation email send failed",
        };
      }
    }

    let invoiceEmailResult = null;
    if (status === "Delivered" && !updatedOrder.invoiceSentAt) {
      try {
        invoiceEmailResult = await sendInvoiceEmail(updatedOrder);
        if (invoiceEmailResult?.sent) {
          updatedOrder.invoiceSentAt = new Date();
          updatedOrder = await updatedOrder.save();
        }
      } catch (mailErr) {
        console.error("sendInvoiceEmail failed:", mailErr);
        invoiceEmailResult = {
          sent: false,
          error: mailErr?.message || "Invoice email send failed",
        };
      }
    }

    return res.status(200).json({
      ok: true,
      message: "Order status updated",
      order: formatOrderResponse(updatedOrder),
      invoiceEmail: invoiceEmailResult,
      cancellationEmail: cancellationEmailResult,
    });
  } catch (error) {
    console.error("updateOrderStatus error:", error);
    return res.status(500).json({
      ok: false,
      message: error.message || "Failed to update order status",
    });
  }
};



// PATCH /api/orders/:id/shipping (Customer only - only before Shipped)
export const updateOrderShipping = async (req, res) => {
  try {
    const orderIdParam = String(req.params.id || "").trim();
    const order =
      (mongoose.Types.ObjectId.isValid(orderIdParam) &&
        (await Order.findById(orderIdParam))) ||
      (await Order.findOne({ orderNumber: orderIdParam }));

    if (!order) {
      return res.status(404).json({
        ok: false,
        message: `Order not found (${orderIdParam})`,
      });
    }

    const role = String(req.user?.role || "").toLowerCase();
    if (role === "admin") {
      return res.status(403).json({
        ok: false,
        message: "Admins are not allowed to modify customer shipping details",
      });
    }

    const orderPhoneDigits = normalizePhone(order.customerPhone);
    const userPhoneDigits = normalizePhone(req.user?.phone);
    const isOwner =
      (order.user &&
        req.user?._id &&
        String(order.user) === String(req.user._id)) ||
      (orderPhoneDigits.length >= 10 &&
        userPhoneDigits.length >= 10 &&
        orderPhoneDigits.slice(-10) === userPhoneDigits.slice(-10));

    if (!isOwner) {
      return res.status(403).json({
        ok: false,
        message: "You are not authorized to update this order's shipping details",
      });
    }

    const currentStatusLower = String(order.status || "").toLowerCase().trim();
    if (NON_CANCELLABLE_FOR_CUSTOMER.has(currentStatusLower)) {
      return res.status(400).json({
        ok: false,
        message: `Order is already "${order.status}" and shipping details cannot be changed.`,
      });
    }

    const {
      customerPhone,
      address,
      landmark,
      pincode,
      deliveryPlace,
      deliveryZone,
      orderNote,
      pickupSlot,
    } = req.body || {};

    let hasAnyChange = false;

    if (customerPhone !== undefined) {
      const cleanPhone = normalizePhone(customerPhone);
      if (cleanPhone.length < 10 || cleanPhone.length > 13) {
        return res.status(400).json({
          ok: false,
          message: "Please enter a valid 10-digit phone number.",
        });
      }
      order.customerPhone = cleanPhone;
      hasAnyChange = true;
    }

    if (orderNote !== undefined) {
      order.orderNote = String(orderNote).trim().slice(0, 500);
      hasAnyChange = true;
    }

    const isPickupOrder = order.fulfillmentMode === "pickup";

    if (isPickupOrder) {
      if (pickupSlot !== undefined) {
        order.pickupSlot = String(pickupSlot).trim();
        hasAnyChange = true;
      }
    } else {
      if (address !== undefined) {
        const cleanAddress = String(address).trim();
        if (!cleanAddress) {
          return res.status(400).json({
            ok: false,
            message: "Delivery address cannot be empty.",
          });
        }
        order.address = cleanAddress;
        hasAnyChange = true;
      }

      if (landmark !== undefined) {
        order.landmark = String(landmark).trim();
        hasAnyChange = true;
      }

      if (pincode !== undefined && String(pincode).trim() !== "") {
        const cleanPin = String(pincode).replace(/\D/g, "").slice(0, 6);
        if (!/^[1-9]\d{5}$/.test(cleanPin)) {
          return res.status(400).json({
            ok: false,
            message: "Please enter a valid 6-digit pincode.",
          });
        }
        order.pincode = cleanPin;
        hasAnyChange = true;
      }

      if (deliveryPlace !== undefined) {
        order.deliveryPlace = String(deliveryPlace).trim();
        hasAnyChange = true;
      }

      if (deliveryZone !== undefined) {
        order.deliveryZone = String(deliveryZone).trim();
        hasAnyChange = true;
      }
    }

    if (!hasAnyChange) {
      return res.status(400).json({
        ok: false,
        message: "No valid shipping fields provided to update.",
      });
    }

    const updatedOrder = await order.save();

    return res.status(200).json({
      ok: true,
      message: "Shipping details updated successfully.",
      order: formatOrderResponse(updatedOrder),
    });
  } catch (error) {
    console.error("updateOrderShipping error:", error);
    return res.status(500).json({
      ok: false,
      message: error.message || "Failed to update shipping details",
    });
  }
};