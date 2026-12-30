import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useParams, useNavigate, Link, useLocation } from "react-router-dom";
import {
  Star,
  ShoppingCart,
  Zap,
  ShieldCheck,
  Store,
  Truck,
  ArrowLeft,
  Minus,
  Plus,
  CheckCircle2,
  Maximize2,
  Tag,
  Copy,
  Check,
  Sparkles,
} from "lucide-react";
import api from "../api/axios";
import ProductCard from "../components/ProductCard";
import ImageLightboxModal from "../components/ImageLightboxModal";

const COLOR_DOT_MAP = {
  burgundy: "#581c24",
  black: "#27272a",
  "onyx black": "#18181b",
  "midnight black": "#0f172a",
  white: "#f8fafc",
  silver: "#cbd5e1",
  titanium: "#71717a",
  blue: "#2563eb",
  "deep blue": "#1d4ed8",
  ultramarine: "#3b82f6",
  green: "#16a34a",
  teal: "#0d9488",
  purple: "#9333ea",
  violet: "#8b5cf6",
  red: "#dc2626",
  orange: "#f97316",
  gold: "#eab308",
  pink: "#ec4899",
  grey: "#6b7280",
  gray: "#6b7280",
};

const ZOOM_SCALE = 2.4;

const parseStrictNumber = (val, fallback = 0) => {
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : fallback;
  }
  if (val === undefined || val === null || String(val).trim() === "") {
    return fallback;
  }
  const num = Number(String(val).trim());
  return Number.isFinite(num) ? num : fallback;
};

const formatSpecLabel = (key) =>
  String(key || "")
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]+/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());

const isPlaceholderValue = (val = "") => {
  const clean = String(val || "")
    .trim()
    .toLowerCase();
  return !clean || clean === "standard" || clean === "n/a" || clean === "none";
};

const canonicalSpecKey = (label = "") => {
  const k = String(label)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

  if (k === "batterymah" || k === "battery") return "battery";
  if (
    k === "displaypixel" ||
    k === "displayresolution" ||
    k === "pixel" ||
    k === "resolution"
  ) {
    return "display";
  }
  if (
    k === "colorvariant" ||
    k === "availablecolors" ||
    k === "colour" ||
    k === "color"
  ) {
    return "color";
  }
  if (k === "connectivitypower" || k === "connectivity") {
    return "connectivity";
  }
  if (k === "ramstorage" || k === "storage" || k === "ram") {
    return "storage";
  }
  if (k === "modeltitle" || k === "title" || k === "name") {
    return "title";
  }
  if (k === "modelnumber" || k === "model") {
    return "model";
  }
  return k;
};

const getColorSwatch = (label = "", customHex = "") => {
  const cleanHex = String(customHex || "").trim();
  if (cleanHex) return cleanHex;

  const lower = String(label).toLowerCase();
  for (const [key, hex] of Object.entries(COLOR_DOT_MAP)) {
    if (lower.includes(key)) return hex;
  }
  return "#ea580c";
};

const extractColorFromTitle = (title = "") => {
  const match = String(title).match(
    /\(([^,)]+),\s*(?:[^)]*(?:GB|TB|RAM|ROM)[^)]*)\)/i
  );
  if (match && match[1]) return match[1].trim();
  return "";
};

const getColorImageLookup = (colorImages, colorName) => {
  if (!colorImages || !colorName) return "";
  const target = String(colorName).trim().toLowerCase();

  if (colorImages instanceof Map) {
    for (const [k, v] of colorImages.entries()) {
      if (String(k).trim().toLowerCase() === target) {
        return String(v || "").trim();
      }
    }
    return "";
  }

  if (typeof colorImages === "object") {
    for (const [k, v] of Object.entries(colorImages)) {
      if (String(k).trim().toLowerCase() === target) {
        return String(v || "").trim();
      }
    }
  }

  return "";
};

const getNormalizedSmellVariants = (product, basePrice = 0, baseMrp = 0) => {
  if (!product || !Array.isArray(product.smellVariants)) return [];
  const seen = new Set();
  const list = [];

  product.smellVariants.forEach((sv) => {
    if (!sv || typeof sv !== "object") return;
    const name = String(sv.name || "").trim();
    if (!name) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);

    const rawVols = Array.isArray(sv.volumeOptions) ? sv.volumeOptions : [];
    const volumeOptions = rawVols
      .map((v) => {
        if (!v || typeof v !== "object") return null;
        const ml = Math.max(0, Math.floor(parseStrictNumber(v.volumeMl, 0)));
        const label = String(v.label || (ml > 0 ? `${ml}ml` : "")).trim();
        if (!label) return null;
        const price = Math.max(0, parseStrictNumber(v.price, basePrice));
        const mrp = Math.max(price, parseStrictNumber(v.mrp, baseMrp || price));
        const hasStock =
          v.stock !== undefined &&
          v.stock !== null &&
          String(v.stock).trim() !== "";
        const stock = hasStock
          ? Math.max(0, Math.floor(parseStrictNumber(v.stock, 0)))
          : null;
        return {
          volumeMl: ml,
          label,
          price,
          mrp,
          stock,
          inStock:
            v.inStock !== undefined
              ? Boolean(v.inStock) && (stock === null || stock > 0)
              : stock === null
              ? true
              : stock > 0,
        };
      })
      .filter(Boolean);

    const numericVols = volumeOptions.filter((v) => v.stock !== null);
    const totalVolStock = numericVols.reduce((sum, v) => sum + v.stock, 0);
    const hasSmellStock =
      sv.stock !== undefined &&
      sv.stock !== null &&
      String(sv.stock).trim() !== "";
    const stock =
      numericVols.length > 0
        ? totalVolStock
        : hasSmellStock
        ? Math.max(0, Math.floor(parseStrictNumber(sv.stock, 0)))
        : Math.max(0, Math.floor(parseStrictNumber(product.stock, 0)));

    const toNotes = (arr) =>
      Array.isArray(arr)
        ? arr.map((n) => String(n || "").trim()).filter(Boolean)
        : [];

    list.push({
      name,
      family: String(sv.family || "").trim(),
      concentration: String(sv.concentration || "EDP").trim(),
      hex: String(sv.hex || "").trim(),
      image: String(sv.image || "").trim(),
      topNotes: toNotes(sv.topNotes),
      heartNotes: toNotes(sv.heartNotes),
      baseNotes: toNotes(sv.baseNotes),
      stock,
      volumeOptions,
    });
  });

  return list;
};

const getNormalizedColorItems = (product) => {
  if (!product) return [];

  if (Array.isArray(product.colorOptions) && product.colorOptions.length > 0) {
    const seen = new Set();
    const list = [];

    product.colorOptions.forEach((col) => {
      if (!col || typeof col !== "object") return;
      const name = String(col.name || col.color || col.label || "").trim();
      if (!name) return;
      const key = name.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);

      const mappedImg = getColorImageLookup(product.colorImages, name);
      list.push({
        name,
        hex: String(col.hex || "").trim(),
        image: String(col.image || mappedImg || "").trim(),
        stock:
          col.stock !== undefined &&
          col.stock !== null &&
          String(col.stock).trim() !== ""
            ? Math.max(0, Math.floor(parseStrictNumber(col.stock, 0)))
            : null,
        ramRomOptions: Array.isArray(col.ramRomOptions)
          ? col.ramRomOptions
          : Array.isArray(col.variants)
          ? col.variants
          : [],
      });
    });

    if (list.length > 0) return list;
  }

  const rawColors = Array.isArray(product.colors)
    ? product.colors.map((c) => String(c).trim()).filter(Boolean)
    : typeof product.colors === "string"
    ? product.colors
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean)
    : [];

  const titleColor = extractColorFromTitle(product.title || product.name || "");
  const primary = product.color ? String(product.color).trim() : titleColor;
  const uniqueNames = Array.from(
    new Set([primary, ...rawColors].filter(Boolean))
  );

  return uniqueNames.map((name) => ({
    name,
    hex: "",
    image: getColorImageLookup(product.colorImages, name),
    stock: null,
    ramRomOptions: [],
  }));
};

const getVariantsForColor = (
  product,
  activeColorObj,
  basePrice = 0,
  baseMrp = 0,
  fallbackStockVal = 0
) => {
  const colStockLimit =
    activeColorObj &&
    activeColorObj.stock !== null &&
    activeColorObj.stock !== undefined
      ? activeColorObj.stock
      : fallbackStockVal;

  if (
    activeColorObj &&
    Array.isArray(activeColorObj.ramRomOptions) &&
    activeColorObj.ramRomOptions.length > 0
  ) {
    const mappedRows = activeColorObj.ramRomOptions
      .map((opt) => {
        if (!opt || typeof opt !== "object") return null;
        const ram = String(opt.ram || "").trim();
        const rom = String(opt.rom || opt.storage || "").trim();
        const label =
          String(opt.label || "").trim() ||
          [ram, rom].filter(Boolean).join(" + ");
        if (!label) return null;

        const hasExplicitPrice =
          opt.price !== undefined &&
          opt.price !== null &&
          String(opt.price).trim() !== "";
        const optPrice = hasExplicitPrice
          ? Math.max(0, parseStrictNumber(opt.price, basePrice))
          : Math.max(0, basePrice + parseStrictNumber(opt.priceDelta, 0));

        const priceDelta = optPrice - basePrice;

        const hasExplicitMrp =
          opt.mrp !== undefined &&
          opt.mrp !== null &&
          String(opt.mrp).trim() !== "";
        const optMrp = hasExplicitMrp
          ? Math.max(0, parseStrictNumber(opt.mrp, 0))
          : baseMrp > basePrice
          ? Math.max(0, baseMrp + priceDelta)
          : 0;

        const hasExplicitStock =
          opt.stock !== undefined &&
          opt.stock !== null &&
          String(opt.stock).trim() !== "";
        const rawStock = hasExplicitStock
          ? Math.max(0, Math.floor(parseStrictNumber(opt.stock, 0)))
          : colStockLimit;

        const finalRowStock =
          activeColorObj.stock !== null && activeColorObj.stock !== undefined
            ? Math.min(colStockLimit, rawStock)
            : rawStock;

        return {
          label,
          ram,
          rom,
          price: optPrice,
          priceDelta,
          mrp: optMrp,
          stock: finalRowStock,
          inStock: finalRowStock > 0,
          image: String(opt.image || "").trim(),
        };
      })
      .filter(Boolean);

    if (mappedRows.length > 0) return mappedRows;
  }

  if (!product || !Array.isArray(product.variants)) return [];

  return product.variants
    .map((v) => {
      if (!v) return null;
      if (typeof v === "string") {
        const clean = v.trim();
        if (!clean) return null;
        return {
          label: clean,
          price: basePrice,
          priceDelta: 0,
          mrp: baseMrp,
          stock: colStockLimit,
          inStock: colStockLimit > 0,
          image: "",
        };
      }
      const label = String(v.label || v.name || "").trim();
      if (!label) return null;

      const delta =
        v.priceDelta !== undefined && v.priceDelta !== ""
          ? parseStrictNumber(v.priceDelta, 0)
          : v.price !== undefined && v.price !== ""
          ? parseStrictNumber(v.price, basePrice) - basePrice
          : 0;

      const vPrice = Math.max(0, basePrice + delta);

      const vMrp =
        v.mrp !== undefined && v.mrp !== ""
          ? Math.max(0, parseStrictNumber(v.mrp, 0))
          : baseMrp > basePrice
          ? Math.max(0, baseMrp + delta)
          : 0;

      const hasExplicitStock =
        v.stock !== undefined &&
        v.stock !== null &&
        String(v.stock).trim() !== "";
      const vStock = hasExplicitStock
        ? Math.max(0, Math.floor(parseStrictNumber(v.stock, 0)))
        : v.inStock !== undefined
        ? Boolean(v.inStock)
          ? colStockLimit
          : 0
        : colStockLimit;

      const finalStock = Math.min(colStockLimit, vStock);

      return {
        label,
        price: vPrice,
        priceDelta: delta,
        mrp: vMrp,
        stock: finalStock,
        inStock: finalStock > 0,
        image: String(v.image || "").trim(),
      };
    })
    .filter(Boolean);
};

const getProductDescriptionPoints = (product) => {
  const customDesc = product?.description || product?.desc;
  const rawText =
    typeof customDesc === "string" && customDesc.trim()
      ? customDesc.trim()
      : `${product?.title || product?.name || "This product"} by ${
          product?.brand || "ZD Mobile"
        } is available under ${
          product?.category || "Accessories"
        } at ZD Mobile & Accessories, Gomtipur, Ahmedabad.\nVerified quality, transparent pricing, GST invoice option, and fast local pickup or delivery.`;

  return rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/^[•\-*]\s*/, "").trim())
    .filter(Boolean);
};

const getProductHighlights = (product) => {
  const rawList = Array.isArray(product?.highlights)
    ? product.highlights
    : Array.isArray(product?.features)
    ? product.features
    : [];

  return rawList
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
};

const getActiveCoupons = (product) => {
  if (!Array.isArray(product?.coupons)) return [];
  const seen = new Set();
  const list = [];

  for (const c of product.coupons) {
    if (!c || typeof c !== "object" || c.isActive === false) continue;
    const code = String(c.code || "")
      .trim()
      .toUpperCase();
    if (!code || seen.has(code)) continue;
    seen.add(code);
    list.push({
      code,
      discountType: c.discountType === "percent" ? "percent" : "flat",
      discountValue: Math.max(0, parseStrictNumber(c.discountValue, 0)),
      minOrderValue: Math.max(0, parseStrictNumber(c.minOrderValue, 0)),
      maxDiscount: Math.max(0, parseStrictNumber(c.maxDiscount, 0)),
    });
    if (list.length >= 3) break;
  }
  return list;
};

const computeCouponDiscount = (coupon, subtotal) => {
  if (!coupon || subtotal <= 0) return { eligible: false, amount: 0 };
  if (coupon.minOrderValue > 0 && subtotal < coupon.minOrderValue) {
    return { eligible: false, amount: 0 };
  }
  let rawDiscount =
    coupon.discountType === "percent"
      ? (subtotal * coupon.discountValue) / 100
      : coupon.discountValue;

  if (coupon.maxDiscount > 0) {
    rawDiscount = Math.min(rawDiscount, coupon.maxDiscount);
  }
  const amount = Math.max(0, Math.min(subtotal, Math.round(rawDiscount)));
  return { eligible: amount > 0, amount };
};

const getDetailRows = (
  product,
  effectivePrice,
  mrpPrice,
  selectedColor,
  selectedVariantLabel,
  selectedSmellObj,
  stockNum,
  activeCoupons = [],
  isPerfumeProduct = false
) => {
  if (!product) return [];

  const rows = [];
  const seenKeys = new Set();

  const pushRow = (label, value, { allowPlaceholder = false } = {}) => {
    if (value === undefined || value === null) return;
    const strVal = String(value).trim();
    if (!strVal) return;
    if (!allowPlaceholder && isPlaceholderValue(strVal)) return;

    const key = canonicalSpecKey(label);
    if (!key || seenKeys.has(key)) return;
    seenKeys.add(key);
    rows.push({ label, value: strVal });
  };

  if (
    product.specs &&
    typeof product.specs === "object" &&
    !Array.isArray(product.specs)
  ) {
    Object.entries(product.specs).forEach(([k, v]) => {
      if (v === null || v === undefined || typeof v === "object") return;
      const rawKey = String(k).toLowerCase().replace(/[^a-z0-9]/g, "");
      if (
        rawKey === "batterymah" ||
        rawKey === "connectivitypower" ||
        rawKey === "displaypixel" ||
        rawKey === "colorvariant" ||
        rawKey === "availablecolors" ||
        rawKey === "smellvariantslist"
      ) {
        return;
      }

      const cleanKey = formatSpecLabel(k);
      if (
        isPerfumeProduct &&
        /ram|rom|storage|color|colour|connectivity|battery|processor|camera|pixel|wattage/i.test(
          cleanKey
        )
      ) {
        return;
      }
      pushRow(cleanKey, v);
    });
  }

  pushRow("Product ID / SKU", product._id || product.id, {
    allowPlaceholder: true,
  });
  pushRow("Brand", product.brand);
  pushRow("Category", product.category);
  pushRow("Title", product.title || product.name);
  pushRow("Model", product.model);
  pushRow("Offer Tag", product.offerTag);
  pushRow(
    "Coupons",
    activeCoupons.length > 0 ? activeCoupons.map((c) => c.code).join(", ") : ""
  );

  if (selectedSmellObj) {
    pushRow("Scent Variant", selectedSmellObj.name);
    pushRow("Fragrance Family", selectedSmellObj.family);
    pushRow("Concentration", selectedSmellObj.concentration);
    if (selectedSmellObj.topNotes?.length) {
      pushRow("Top Notes", selectedSmellObj.topNotes.join(", "));
    }
    if (selectedSmellObj.heartNotes?.length) {
      pushRow("Heart Notes", selectedSmellObj.heartNotes.join(", "));
    }
    if (selectedSmellObj.baseNotes?.length) {
      pushRow("Base Notes", selectedSmellObj.baseNotes.join(", "));
    }
    pushRow("Bottle Size", selectedVariantLabel);
  } else {
    pushRow("Processor", product.processor);
    pushRow(
      "Battery",
      product.batteryMah && Number(product.batteryMah) > 0
        ? `${product.batteryMah} mAh`
        : ""
    );
    pushRow("Camera", product.camera);
    pushRow("Display Resolution", product.displayPixel);
    pushRow("Colour", selectedColor || product.color);
    pushRow("RAM / Storage", selectedVariantLabel || product.storage);
    pushRow("Connectivity", product.connectivity);
  }

  if (effectivePrice > 0) {
    pushRow("Selling Price", `₹${effectivePrice.toLocaleString("en-IN")}`, {
      allowPlaceholder: true,
    });
  }
  if (mrpPrice > effectivePrice) {
    pushRow("M.R.P.", `₹${mrpPrice.toLocaleString("en-IN")}`, {
      allowPlaceholder: true,
    });
    pushRow(
      "You Save",
      `₹${(mrpPrice - effectivePrice).toLocaleString("en-IN")} (${Math.round(
        ((mrpPrice - effectivePrice) / mrpPrice) * 100
      )}%)`,
      { allowPlaceholder: true }
    );
  }
  pushRow(
    "Availability",
    stockNum === 0 ? "Out of Stock" : `In Stock (${stockNum} units)`,
    { allowPlaceholder: true }
  );
  pushRow("Badge", product.badge);
  pushRow("Warranty", product.warranty);
  pushRow("In The Box", product.inTheBox);

  return rows;
};

const extractProductsList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.products)) return data.products;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.products)) return data.data.products;
  return [];
};

const syncCatalogCache = (list = []) => {
  try {
    const serialized = JSON.stringify(Array.isArray(list) ? list : []);
    sessionStorage.setItem("zd_home_products_cache_v1", serialized);
    sessionStorage.setItem("zd_shop_products_cache_v1", serialized);
  } catch {
    // Ignore storage quota errors
  }
};

const ProductDetail = ({ onAddToCart }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [catalog, setCatalog] = useState([]);
  const [product, setProduct] = useState(() => location.state?.product || null);
  const [loadingProduct, setLoadingProduct] = useState(!location.state?.product);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState("");
  const [appliedCouponCode, setAppliedCouponCode] = useState("");

  const fetchLiveProduct = useCallback(
    async (isActiveRef = { current: true }) => {
      const noCacheHeaders = {
        "Cache-Control": "no-cache, no-store, must-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      };

      try {
        const { data } = await api.get("/products", {
          params: { _t: Date.now() },
          headers: noCacheHeaders,
        });
        const list = extractProductsList(data);

        if (!isActiveRef.current) return;
        setCatalog(list);
        syncCatalogCache(list);

        const found = list.find(
          (item) => String(item._id || item.id) === String(id)
        );
        if (found) {
          setProduct(found);
          return;
        }

        const singleRes = await api.get(`/products/${id}`, {
          params: { _t: Date.now() },
          headers: noCacheHeaders,
        });
        if (!isActiveRef.current) return;
        const singleProd =
          singleRes?.data?.product || singleRes?.data?.data || singleRes?.data || null;
        setProduct(
          singleProd && (singleProd._id || singleProd.id) ? singleProd : null
        );
      } catch {
        // Keep current product state if request fails
      } finally {
        if (isActiveRef.current) setLoadingProduct(false);
      }
    },
    [id]
  );

  useEffect(() => {
    const activeRef = { current: true };
    setLoadingProduct((prev) => (product ? prev : true));
    fetchLiveProduct(activeRef);

    const handleRefresh = () => {
      if (document.visibilityState === "hidden") return;
      fetchLiveProduct(activeRef);
    };

    const handleStorage = (e) => {
      if (
        e.key === "zd_home_products_cache_v1" ||
        e.key === "zd_shop_products_cache_v1" ||
        e.key === "zd_stock_updated_at"
      ) {
        fetchLiveProduct(activeRef);
      }
    };

    window.addEventListener("focus", handleRefresh);
    window.addEventListener("pageshow", handleRefresh);
    document.addEventListener("visibilitychange", handleRefresh);
    window.addEventListener("storage", handleStorage);

    return () => {
      activeRef.current = false;
      window.removeEventListener("focus", handleRefresh);
      window.removeEventListener("pageshow", handleRefresh);
      document.removeEventListener("visibilitychange", handleRefresh);
      window.removeEventListener("storage", handleStorage);
    };
  }, [fetchLiveProduct]);

  const basePrice = Math.max(
    0,
    parseStrictNumber(
      product?.price ?? product?.sellingPrice ?? product?.offerPrice,
      0
    )
  );
  const baseMrp = Math.max(
    0,
    parseStrictNumber(product?.mrp ?? product?.originalPrice, basePrice)
  );
  const overallStockNum = Math.max(
    0,
    Math.floor(parseStrictNumber(product?.stock, 0))
  );

  const smellVariants = useMemo(
    () => getNormalizedSmellVariants(product, basePrice, baseMrp),
    [product, basePrice, baseMrp]
  );

  const isPerfumeProduct = useMemo(() => {
    if (smellVariants.length > 0) return true;
    const cat = String(product?.category || "").toLowerCase();
    return /perfume|fragrance|attar|scent|cologne|oud/.test(cat);
  }, [smellVariants.length, product?.category]);

  const colorItems = useMemo(
    () => getNormalizedColorItems(product),
    [product]
  );
  const productColors = useMemo(
    () => colorItems.map((c) => c.name),
    [colorItems]
  );

  const [selectedSmellIdx, setSelectedSmellIdx] = useState(0);
  const [selectedVolumeIdx, setSelectedVolumeIdx] = useState(0);
  const [selectedColor, setSelectedColor] = useState("");
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [selectedImage, setSelectedImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [addedToast, setAddedToast] = useState(false);

  const imgBoxRef = useRef(null);
  const zoomPanelRef = useRef(null);
  const [isZooming, setIsZooming] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [boxSize, setBoxSize] = useState({ width: 400, height: 400 });
  const [cursorPos, setCursorPos] = useState({ x: 200, y: 200 });
  const [panelSize, setPanelSize] = useState({ width: 680, height: 460 });

  const touchStartX = useRef(null);
  const touchStartY = useRef(null);
  const touchDeltaX = useRef(0);
  const didSwipeRef = useRef(false);

  useEffect(() => {
    if (!productColors.length) {
      setSelectedColor("");
      return;
    }
    setSelectedColor((prev) => {
      const match = productColors.find(
        (c) => c.toLowerCase() === String(prev || "").toLowerCase()
      );
      return match || productColors[0];
    });
  }, [id, productColors]);

  useEffect(() => {
    setSelectedSmellIdx(0);
    setSelectedVolumeIdx(0);
    setSelectedVariantIdx(0);
    setSelectedImage(0);
    setQuantity(1);
    setIsZooming(false);
    setZoomOrigin({ x: 50, y: 50 });
    setLightboxOpen(false);
    setCopiedCode("");
    setAppliedCouponCode("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [id]);

  const activeSmellObj = useMemo(() => {
    if (!smellVariants.length) return null;
    return smellVariants[selectedSmellIdx] || smellVariants[0];
  }, [smellVariants, selectedSmellIdx]);

  const activeVolumeObj = useMemo(() => {
    if (!activeSmellObj?.volumeOptions?.length) return null;
    return (
      activeSmellObj.volumeOptions[selectedVolumeIdx] ||
      activeSmellObj.volumeOptions[0]
    );
  }, [activeSmellObj, selectedVolumeIdx]);

  const activeColorObj = useMemo(() => {
    if (!colorItems.length) return null;
    const target = String(selectedColor || "").trim().toLowerCase();
    return (
      colorItems.find((c) => c.name.toLowerCase() === target) || colorItems[0]
    );
  }, [colorItems, selectedColor]);

  const productVariants = useMemo(
    () =>
      getVariantsForColor(
        product,
        activeColorObj,
        basePrice,
        baseMrp,
        overallStockNum
      ),
    [product, activeColorObj, basePrice, baseMrp, overallStockNum]
  );

  const activeVariant = productVariants[selectedVariantIdx] || null;

  const availableStockForSelection = useMemo(() => {
    if (activeSmellObj) {
      if (
        activeVolumeObj &&
        activeVolumeObj.stock !== null &&
        activeVolumeObj.stock !== undefined
      ) {
        return Math.max(
          0,
          Math.floor(parseStrictNumber(activeVolumeObj.stock, 0))
        );
      }
      if (
        activeSmellObj.stock !== null &&
        activeSmellObj.stock !== undefined
      ) {
        return Math.max(
          0,
          Math.floor(parseStrictNumber(activeSmellObj.stock, 0))
        );
      }
      return overallStockNum;
    }
    if (activeVariant) {
      return Math.max(0, Math.floor(parseStrictNumber(activeVariant.stock, 0)));
    }
    if (
      activeColorObj &&
      activeColorObj.stock !== null &&
      activeColorObj.stock !== undefined
    ) {
      return Math.max(0, Math.floor(parseStrictNumber(activeColorObj.stock, 0)));
    }
    return overallStockNum;
  }, [
    activeSmellObj,
    activeVolumeObj,
    activeVariant,
    activeColorObj,
    overallStockNum,
  ]);

  const isOutOfStock =
    availableStockForSelection <= 0 ||
    (!activeSmellObj && activeVariant ? !activeVariant.inStock : false);

  const maxAllowedQty = isOutOfStock
    ? 0
    : Math.max(1, Math.min(10, availableStockForSelection));

  useEffect(() => {
    if (selectedVariantIdx >= productVariants.length) {
      setSelectedVariantIdx(0);
    }
  }, [productVariants.length, selectedVariantIdx]);

  useEffect(() => {
    const volLen = activeSmellObj?.volumeOptions?.length || 0;
    if (volLen > 0 && selectedVolumeIdx >= volLen) {
      setSelectedVolumeIdx(0);
    }
  }, [activeSmellObj, selectedVolumeIdx]);

  useEffect(() => {
    if (isOutOfStock) {
      setQuantity(1);
      return;
    }
    setQuantity((prev) => Math.max(1, Math.min(maxAllowedQty, prev)));
  }, [maxAllowedQty, isOutOfStock]);

  useEffect(() => {
    if (!isZooming || !zoomPanelRef.current) return;
    const rect = zoomPanelRef.current.getBoundingClientRect();
    if (rect.width && rect.height) {
      setPanelSize({ width: rect.width, height: rect.height });
    }
  }, [isZooming]);

  const gallery = useMemo(() => {
    if (!product) return [];

    const baseImages = [
      ...(Array.isArray(product.images) ? product.images : []),
      product.image,
    ]
      .map((img) => (typeof img === "string" ? img.trim() : img?.url || ""))
      .filter(Boolean);

    const uniqueBase = Array.from(new Set(baseImages));
    const priorityImg =
      activeSmellObj?.image ||
      activeColorObj?.image ||
      getColorImageLookup(product.colorImages, selectedColor);

    if (priorityImg) {
      return [
        priorityImg,
        ...uniqueBase.filter((img) => img !== priorityImg),
      ];
    }

    return uniqueBase;
  }, [product, activeSmellObj, activeColorObj, selectedColor]);

  useEffect(() => {
    if (selectedImage >= gallery.length && gallery.length > 0) {
      setSelectedImage(0);
    }
  }, [gallery.length, selectedImage]);

  const effectivePrice = useMemo(() => {
    if (activeSmellObj && activeVolumeObj) {
      return Math.max(0, parseStrictNumber(activeVolumeObj.price, basePrice));
    }
    if (
      activeVariant &&
      activeVariant.price !== undefined &&
      activeVariant.price !== null
    ) {
      return Math.max(0, parseStrictNumber(activeVariant.price, basePrice));
    }
    return Math.max(
      0,
      basePrice + parseStrictNumber(activeVariant?.priceDelta, 0)
    );
  }, [activeSmellObj, activeVolumeObj, activeVariant, basePrice]);

  const mrpPrice = useMemo(() => {
    if (activeSmellObj && activeVolumeObj) {
      const vMrp = parseStrictNumber(activeVolumeObj.mrp, 0);
      if (vMrp > effectivePrice) return vMrp;
    }
    const vMrp = parseStrictNumber(activeVariant?.mrp, 0);
    if (vMrp > effectivePrice) return vMrp;
    return baseMrp;
  }, [activeSmellObj, activeVolumeObj, activeVariant, effectivePrice, baseMrp]);

  const discountPercent =
    mrpPrice > effectivePrice && mrpPrice > 0
      ? Math.round(((mrpPrice - effectivePrice) / mrpPrice) * 100)
      : parseStrictNumber(product?.discount, 0);

  const activeCoupons = useMemo(() => getActiveCoupons(product), [product]);
  const appliedCoupon = useMemo(
    () => activeCoupons.find((c) => c.code === appliedCouponCode) || null,
    [activeCoupons, appliedCouponCode]
  );

  const subtotalPrice = effectivePrice * (isOutOfStock ? 1 : quantity);
  const couponEval = useMemo(
    () => computeCouponDiscount(appliedCoupon, subtotalPrice),
    [appliedCoupon, subtotalPrice]
  );
  const finalPayablePrice = Math.max(0, subtotalPrice - couponEval.amount);

  const offerTag = String(product?.offerTag || "").trim();
  const offerNote = String(product?.offerNote || "").trim();

  const descriptionPoints = useMemo(
    () => getProductDescriptionPoints(product),
    [product]
  );

  const highlightsList = useMemo(
    () => getProductHighlights(product),
    [product]
  );

  const selectedVariantSummary =
    activeSmellObj && activeVolumeObj
      ? `${activeSmellObj.name} • ${activeVolumeObj.label}`
      : activeVariant?.label || product?.storage || product?.ram || "";

  const detailRows = useMemo(
    () =>
      getDetailRows(
        product,
        effectivePrice,
        mrpPrice,
        selectedColor,
        selectedVariantSummary,
        activeSmellObj,
        availableStockForSelection,
        activeCoupons,
        isPerfumeProduct
      ),
    [
      product,
      effectivePrice,
      mrpPrice,
      selectedColor,
      selectedVariantSummary,
      activeSmellObj,
      availableStockForSelection,
      activeCoupons,
      isPerfumeProduct,
    ]
  );

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    const currentId = String(product._id || product.id || "");
    return catalog
      .filter(
        (item) =>
          String(item._id || item.id || "") !== currentId &&
          item.category === product.category
      )
      .slice(0, 4);
  }, [catalog, product]);

  const handleCopyCoupon = async (code) => {
    if (!code) return;
    try {
      await navigator.clipboard?.writeText(code);
    } catch {
      // ignore clipboard errors
    }
    setCopiedCode(code);
    setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? "" : prev));
    }, 2000);
  };

  const handleToggleApplyCoupon = (code) => {
    setAppliedCouponCode((prev) => (prev === code ? "" : code));
  };

  const handleSelectSmell = (idx) => {
    setSelectedSmellIdx(idx);
    setSelectedVolumeIdx(0);
    setSelectedImage(0);
  };

  const handleSelectColor = (colorName) => {
    setSelectedColor(colorName);
    setSelectedVariantIdx(0);
    setSelectedImage(0);
  };

  const handlePrevImage = () => {
    if (gallery.length <= 1) return;
    setSelectedImage((prev) => (prev === 0 ? gallery.length - 1 : prev - 1));
  };

  const handleNextImage = () => {
    if (gallery.length <= 1) return;
    setSelectedImage((prev) => (prev === gallery.length - 1 ? 0 : prev + 1));
  };

  const handleMouseMove = (e) => {
    const boxRect = imgBoxRef.current?.getBoundingClientRect();
    if (!boxRect || !boxRect.width || !boxRect.height) return;

    const cx = Math.max(0, Math.min(boxRect.width, e.clientX - boxRect.left));
    const cy = Math.max(0, Math.min(boxRect.height, e.clientY - boxRect.top));

    setBoxSize({ width: boxRect.width, height: boxRect.height });
    setCursorPos({ x: cx, y: cy });
    setZoomOrigin({
      x: (cx / boxRect.width) * 100,
      y: (cy / boxRect.height) * 100,
    });
    if (!isZooming) setIsZooming(true);
  };

  const handleMouseLeave = () => {
    setIsZooming(false);
    setZoomOrigin({ x: 50, y: 50 });
  };

  const handleTouchStart = (e) => {
    const touch = e.touches?.[0];
    if (!touch) return;
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
    touchDeltaX.current = 0;
    didSwipeRef.current = false;
  };

  const handleTouchMove = (e) => {
    const touch = e.touches?.[0];
    if (!touch || touchStartX.current === null) return;
    touchDeltaX.current = touch.clientX - touchStartX.current;
    if (Math.abs(touchDeltaX.current) > 12) {
      didSwipeRef.current = true;
    }
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const touch = e.changedTouches?.[0];
    const deltaX = touch
      ? touch.clientX - touchStartX.current
      : touchDeltaX.current;
    const deltaY = touch
      ? Math.abs(touch.clientY - (touchStartY.current ?? touch.clientY))
      : 0;

    const swipeThreshold = 45;
    if (Math.abs(deltaX) > swipeThreshold && Math.abs(deltaX) > deltaY) {
      didSwipeRef.current = true;
      if (deltaX < 0) {
        handleNextImage();
      } else {
        handlePrevImage();
      }
    }

    touchStartX.current = null;
    touchStartY.current = null;
    touchDeltaX.current = 0;
  };

  const handleOpenLightbox = () => {
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }
    if (gallery.length === 0) return;
    setIsZooming(false);
    setLightboxOpen(true);
  };

  const buildCartItem = () => {
    const chosenVariant =
      activeSmellObj && activeVolumeObj
        ? `${activeSmellObj.name} (${activeVolumeObj.label})`
        : activeVariant?.label || product.storage || product.ram || "";
    const chosenColor = isPerfumeProduct
      ? activeSmellObj?.name || ""
      : activeSmellObj?.name || selectedColor || product.color || "";
    const chosenImg =
      activeSmellObj?.image ||
      activeColorObj?.image ||
      getColorImageLookup(product.colorImages, selectedColor) ||
      product.image ||
      gallery[0] ||
      "";

    return {
      ...product,
      image: chosenImg,
      stock: availableStockForSelection,
      price: effectivePrice,
      sellingPrice: effectivePrice,
      mrp: mrpPrice || effectivePrice,
      variant: chosenVariant,
      selectedVariant: chosenVariant,
      color: chosenColor,
      selectedColor: chosenColor,
      smellVariant: activeSmellObj?.name || "",
      volumeLabel: activeVolumeObj?.label || "",
      appliedCoupon: couponEval.eligible ? appliedCoupon.code : "",
      couponDiscount: couponEval.eligible ? couponEval.amount : 0,
    };
  };

  const handleAdd = () => {
    if (isOutOfStock) return;
    const safeQty = Math.max(1, Math.min(maxAllowedQty, quantity));
    if (onAddToCart) {
      onAddToCart(buildCartItem(), safeQty);
    }
    setAddedToast(true);
    setTimeout(() => setAddedToast(false), 2000);
  };

  const handleBuyNow = () => {
    if (isOutOfStock) return;
    handleAdd();
    navigate("/cart");
  };

  if (loadingProduct && !product) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center p-6">
        <p className="text-sm font-bold text-gray-600">
          Loading product details...
        </p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-gray-100 flex flex-col items-center justify-center p-6 text-center">
        <p className="text-lg font-bold text-gray-800 mb-3">
          Product not found
        </p>
        <Link
          to="/shop"
          className="bg-orange-500 text-white px-5 py-2.5 rounded-md text-sm font-bold"
        >
          Back to Shop
        </Link>
      </div>
    );
  }

  const productTitle = product.title || product.name || "Product";
  const activeImageSrc = gallery[selectedImage] || product.image || "";
  const lensPercent = Math.round(100 / ZOOM_SCALE);
  const translateX = panelSize.width / 2 - cursorPos.x * ZOOM_SCALE;
  const translateY = panelSize.height / 2 - cursorPos.y * ZOOM_SCALE;

  const ratingVal = parseStrictNumber(product.rating, 0);
  const reviewsCountVal = parseStrictNumber(
    product.reviews ?? product.reviewCount ?? product.reviewsCount,
    0
  );

  const hasSmellNotes = Boolean(
    activeSmellObj?.topNotes?.length ||
      activeSmellObj?.heartNotes?.length ||
      activeSmellObj?.baseNotes?.length
  );

  return (
    <div className="bg-gray-100 min-h-screen py-6 sm:py-8">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 mb-4 text-xs sm:text-sm text-gray-600">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 font-semibold text-gray-700 hover:text-orange-600 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>

          <nav
            aria-label="Breadcrumb"
            className="hidden sm:flex items-center truncate"
          >
            <Link to="/" className="hover:text-orange-600">
              Home
            </Link>
            <span className="mx-1.5">/</span>
            <Link
              to={`/shop?category=${encodeURIComponent(product.category || "")}`}
              className="hover:text-orange-600"
            >
              {product.category || "Products"}
            </Link>
            <span className="mx-1.5">/</span>
            <span className="text-gray-900 font-semibold truncate">
              {productTitle}
            </span>
          </nav>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-7 relative">
          <div className="lg:col-span-5 flex flex-col-reverse sm:flex-row gap-3.5 relative">
            {gallery.length > 1 && (
              <div className="flex sm:flex-col gap-2.5 overflow-x-auto sm:overflow-y-auto sm:max-h-[430px] pr-1">
                {gallery.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}_${idx}`}
                    type="button"
                    onClick={() => setSelectedImage(idx)}
                    className={`w-16 h-16 sm:w-18 sm:h-18 rounded-lg border-2 overflow-hidden shrink-0 bg-gray-50 cursor-pointer transition ${
                      selectedImage === idx
                        ? "border-orange-500 ring-2 ring-orange-200"
                        : "border-gray-200 hover:border-gray-400"
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${productTitle} view ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            <div
              ref={imgBoxRef}
              onMouseMove={handleMouseMove}
              onMouseLeave={handleMouseLeave}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              onClick={handleOpenLightbox}
              className={`flex-1 aspect-square rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center p-4 relative overflow-hidden select-none touch-pan-y ${
                isZooming && activeImageSrc
                  ? "cursor-none"
                  : activeImageSrc
                  ? "cursor-zoom-in"
                  : "cursor-default"
              }`}
            >
              {discountPercent > 0 && (
                <span className="absolute top-3 left-3 z-10 bg-orange-500 text-white text-xs font-extrabold px-2.5 py-1 rounded">
                  {discountPercent}% OFF
                </span>
              )}

              {activeImageSrc && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenLightbox();
                  }}
                  aria-label="Open full-screen zoom viewer"
                  className="lg:hidden absolute top-3 right-3 z-10 inline-flex items-center gap-1 rounded-full bg-black/65 text-white text-[11px] font-bold px-2.5 py-1 backdrop-blur-xs cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3" />
                  Zoom
                </button>
              )}

              {activeImageSrc ? (
                <img
                  src={activeImageSrc}
                  alt={productTitle}
                  draggable={false}
                  className="w-full h-full object-contain pointer-events-none"
                />
              ) : (
                <span className="text-xs font-bold text-gray-400">
                  No image available
                </span>
              )}

              {isZooming && activeImageSrc && (
                <div
                  style={{
                    width: `${lensPercent}%`,
                    height: `${lensPercent}%`,
                    left: `${Math.max(
                      0,
                      Math.min(100 - lensPercent, zoomOrigin.x - lensPercent / 2)
                    )}%`,
                    top: `${Math.max(
                      0,
                      Math.min(100 - lensPercent, zoomOrigin.y - lensPercent / 2)
                    )}%`,
                  }}
                  className="hidden lg:block absolute border border-orange-500/80 bg-orange-500/10 pointer-events-none z-10"
                />
              )}

              {gallery.length > 1 && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="sm:hidden absolute bottom-2.5 inset-x-0 flex items-center justify-center gap-1.5 z-10"
                >
                  {gallery.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedImage(idx)}
                      aria-label={`View image ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        selectedImage === idx
                          ? "w-4 bg-orange-500"
                          : "w-1.5 bg-gray-400/80"
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 lg:grid-cols-7 gap-7 relative">
            {isZooming && activeImageSrc && (
              <div
                ref={zoomPanelRef}
                aria-hidden="true"
                className="hidden lg:block absolute inset-0 rounded-xl bg-gray-50 border-0 shadow-none overflow-hidden pointer-events-none z-30"
              >
                <div
                  style={{
                    width: `${boxSize.width}px`,
                    height: `${boxSize.height}px`,
                    transform: `translate(${translateX}px, ${translateY}px) scale(${ZOOM_SCALE})`,
                    transformOrigin: "0 0",
                  }}
                  className="p-4 flex items-center justify-center"
                >
                  <img
                    src={activeImageSrc}
                    alt=""
                    draggable={false}
                    className="w-full h-full object-contain select-none pointer-events-none"
                  />
                </div>
              </div>
            )}

            <div className="lg:col-span-4 min-w-0 space-y-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-orange-600">
                  {product.brand || "ZD Mobile"} •{" "}
                  {product.category || "Accessories"}
                </span>
                <h1 className="text-xl sm:text-2xl font-black text-gray-900 mt-1 leading-snug">
                  {productTitle}
                </h1>
                {product.model && (
                  <p className="text-xs text-gray-500 font-medium mt-0.5">
                    Model:{" "}
                    <span className="font-semibold text-gray-700">
                      {product.model}
                    </span>
                  </p>
                )}
              </div>

              {(ratingVal > 0 || reviewsCountVal > 0) && (
                <div className="flex items-center gap-2 pb-3 border-b border-gray-100">
                  {ratingVal > 0 && (
                    <span className="inline-flex items-center gap-1 bg-orange-500 text-white text-xs font-bold px-2 py-0.5 rounded">
                      {ratingVal} <Star className="w-3 h-3 fill-current" />
                    </span>
                  )}
                  {reviewsCountVal > 0 && (
                    <span className="text-xs text-gray-500">
                      {reviewsCountVal.toLocaleString("en-IN")} verified store
                      ratings
                    </span>
                  )}
                </div>
              )}

              <div className="space-y-1">
                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl sm:text-3xl font-black text-gray-900 tabular-nums">
                    ₹{effectivePrice.toLocaleString("en-IN")}
                  </span>
                  {mrpPrice > effectivePrice && (
                    <span className="text-sm text-gray-400 line-through tabular-nums">
                      MRP ₹{mrpPrice.toLocaleString("en-IN")}
                    </span>
                  )}
                </div>
                <p className="text-xs text-emerald-700 font-semibold">
                  Inclusive of all taxes • GST Invoice Available
                </p>
              </div>

              {(offerTag || offerNote || activeCoupons.length > 0) && (
                <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-3 space-y-2.5">
                  {(offerTag || offerNote) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {offerTag && (
                        <span className="inline-flex items-center gap-1 bg-orange-500 text-white text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                          <Tag className="w-3 h-3" />
                          {offerTag}
                        </span>
                      )}
                      {offerNote && (
                        <span className="text-xs font-semibold text-gray-700">
                          {offerNote}
                        </span>
                      )}
                    </div>
                  )}

                  {activeCoupons.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-gray-700">
                        Available Coupons
                      </p>
                      <div className="grid grid-cols-1 gap-1.5">
                        {activeCoupons.map((coupon) => {
                          const isCopied = copiedCode === coupon.code;
                          const isApplied = appliedCouponCode === coupon.code;
                          const check = computeCouponDiscount(
                            coupon,
                            subtotalPrice
                          );
                          return (
                            <div
                              key={coupon.code}
                              className={`flex items-center justify-between gap-2 bg-white border border-dashed rounded-lg px-2.5 py-1.5 ${
                                isApplied
                                  ? "border-emerald-500 ring-1 ring-emerald-200"
                                  : "border-orange-300"
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-black text-gray-900">
                                  {coupon.code}
                                </p>
                                <p className="text-[11px] font-semibold text-emerald-700 truncate">
                                  {coupon.discountType === "percent"
                                    ? `${coupon.discountValue}% off`
                                    : `₹${coupon.discountValue} off`}
                                  {coupon.maxDiscount > 0 &&
                                  coupon.discountType === "percent"
                                    ? ` (up to ₹${coupon.maxDiscount})`
                                    : ""}
                                  {coupon.minOrderValue > 0
                                    ? ` • Min ₹${coupon.minOrderValue}`
                                    : ""}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleApplyCoupon(coupon.code)
                                  }
                                  className={`text-[11px] font-bold px-2 py-1 rounded cursor-pointer ${
                                    isApplied
                                      ? "bg-emerald-600 text-white"
                                      : "bg-slate-900 text-white hover:bg-slate-800"
                                  }`}
                                >
                                  {isApplied
                                    ? check.eligible
                                      ? `−₹${check.amount}`
                                      : "Applied"
                                    : "Apply"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopyCoupon(coupon.code)}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-orange-600 hover:text-orange-700 bg-orange-50 px-2 py-1 rounded cursor-pointer"
                                >
                                  {isCopied ? (
                                    <>
                                      <Check className="w-3 h-3" />
                                      Copied
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3 h-3" />
                                      Copy
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {appliedCoupon && !couponEval.eligible && (
                        <p className="text-[11px] font-semibold text-amber-700">
                          Add ₹
                          {Math.max(
                            0,
                            appliedCoupon.minOrderValue - subtotalPrice
                          ).toLocaleString("en-IN")}{" "}
                          more to unlock {appliedCoupon.code}.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Smell / Scent Variants Selector */}
              {smellVariants.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <p className="text-sm font-medium text-gray-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-orange-600" />
                    Scent / Smell:{" "}
                    <span className="font-bold">{activeSmellObj?.name}</span>
                    {activeSmellObj?.concentration && (
                      <span className="text-[11px] font-bold text-gray-600 bg-gray-100 px-2 py-0.5 rounded-full">
                        {activeSmellObj.concentration}
                      </span>
                    )}
                  </p>

                  <div className="flex flex-nowrap items-stretch gap-2.5 overflow-x-auto pb-2 snap-x snap-mandatory [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {smellVariants.map((sv, idx) => {
                      const isSelected = selectedSmellIdx === idx;
                      return (
                        <button
                          key={`${sv.name}_${idx}`}
                          type="button"
                          onClick={() => handleSelectSmell(idx)}
                          className={`snap-start shrink-0 w-[124px] min-h-[112px] p-2.5 rounded-xl border-2 text-left flex flex-col justify-between transition cursor-pointer ${
                            isSelected
                              ? "border-orange-500 bg-orange-50/50 text-gray-900"
                              : "border-gray-300 bg-white text-gray-800 hover:border-gray-400"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            {sv.image ? (
                              <img
                                src={sv.image}
                                alt={sv.name}
                                className="w-8 h-8 rounded-full object-cover border border-black/10 shrink-0"
                              />
                            ) : (
                              <span
                                style={{
                                  backgroundColor: getColorSwatch(
                                    sv.name,
                                    sv.hex
                                  ),
                                }}
                                className="w-6 h-6 rounded-full border border-black/15 shrink-0"
                              />
                            )}
                            <span className="text-[10px] font-bold uppercase text-gray-500 truncate">
                              {sv.family || sv.concentration}
                            </span>
                          </div>
                          <div>
                            <span className="block text-xs font-bold text-gray-900 line-clamp-2">
                              {sv.name}
                            </span>
                            <span
                              className={`block text-[10px] font-semibold mt-0.5 ${
                                sv.stock > 0
                                  ? "text-emerald-700"
                                  : "text-red-600"
                              }`}
                            >
                              {sv.stock > 0 ? "In stock" : "Out of stock"}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {activeSmellObj?.volumeOptions?.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-gray-700">
                        Bottle Size:{" "}
                        <span className="text-gray-900">
                          {activeVolumeObj?.label}
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {activeSmellObj.volumeOptions.map((vol, vIdx) => {
                          const isVolActive = selectedVolumeIdx === vIdx;
                          return (
                            <button
                              key={`${vol.label}_${vIdx}`}
                              type="button"
                              onClick={() => setSelectedVolumeIdx(vIdx)}
                              className={`px-3 py-2 rounded-xl border-2 text-left transition cursor-pointer ${
                                isVolActive
                                  ? "border-sky-700 bg-sky-50/50 text-gray-900"
                                  : "border-gray-300 bg-white text-gray-800 hover:border-gray-400"
                              }`}
                            >
                              <p className="text-xs font-extrabold">
                                {vol.label}
                              </p>
                              <p className="text-xs font-bold text-gray-900 tabular-nums">
                                ₹{vol.price.toLocaleString("en-IN")}
                              </p>
                              {vol.stock !== null && vol.stock !== undefined && (
                                <p className="text-[10px] font-semibold text-gray-500 tabular-nums">
                                  {vol.stock > 0
                                    ? `Stock: ${vol.stock}`
                                    : "Out of stock"}
                                </p>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {hasSmellNotes && (
                    <div className="rounded-lg bg-gray-50 border border-gray-200 p-2.5 text-[11px] text-gray-700 space-y-1">
                      {activeSmellObj.topNotes?.length > 0 && (
                        <p>
                          <strong className="text-gray-900">Top:</strong>{" "}
                          {activeSmellObj.topNotes.join(", ")}
                        </p>
                      )}
                      {activeSmellObj.heartNotes?.length > 0 && (
                        <p>
                          <strong className="text-gray-900">Heart:</strong>{" "}
                          {activeSmellObj.heartNotes.join(", ")}
                        </p>
                      )}
                      {activeSmellObj.baseNotes?.length > 0 && (
                        <p>
                          <strong className="text-gray-900">Base:</strong>{" "}
                          {activeSmellObj.baseNotes.join(", ")}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {!isPerfumeProduct && colorItems.length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-sm font-medium text-gray-900">
                    Colour: <span className="font-bold">{selectedColor}</span>
                  </p>

                  <div className="flex flex-nowrap items-stretch gap-2.5 overflow-x-auto pb-2 snap-x snap-mandatory [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {colorItems.map((colObj) => {
                      const isActive =
                        String(selectedColor || "").toLowerCase() ===
                        colObj.name.toLowerCase();
                      const colOutOfStock =
                        colObj.stock !== null &&
                        colObj.stock !== undefined &&
                        colObj.stock <= 0;

                      return (
                        <button
                          key={colObj.name}
                          type="button"
                          onClick={() => handleSelectColor(colObj.name)}
                          className={`snap-start shrink-0 w-[112px] h-[132px] p-2.5 rounded-xl border-2 text-left flex flex-col justify-between transition cursor-pointer ${
                            isActive
                              ? "border-sky-700 bg-sky-50/40 text-gray-900"
                              : "border-gray-300 bg-white text-gray-800 hover:border-gray-400"
                          }`}
                        >
                          <div className="flex-1 flex items-center justify-center">
                            <span
                              style={{
                                backgroundColor: getColorSwatch(
                                  colObj.name,
                                  colObj.hex
                                ),
                              }}
                              className="w-14 h-14 rounded-full border border-black/15 shadow-inner shrink-0"
                            />
                          </div>
                          <div className="pt-1">
                            <span className="block text-xs font-bold text-gray-900 leading-tight line-clamp-1">
                              {colObj.name}
                            </span>
                            {colOutOfStock && (
                              <span className="block text-[10px] font-semibold text-red-600 leading-tight">
                                Out of stock
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {!activeSmellObj && productVariants.length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-sm font-medium text-gray-900">
                    Variant / Storage:{" "}
                    <span className="font-bold">
                      {activeVariant?.label || ""}
                    </span>
                  </p>

                  <div className="flex flex-nowrap items-stretch gap-2.5 overflow-x-auto pb-2 snap-x snap-mandatory [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {productVariants.map((variant, idx) => {
                      const isSelected = selectedVariantIdx === idx;
                      const vPrice =
                        variant.price !== undefined && variant.price !== null
                          ? Math.max(
                              0,
                              parseStrictNumber(variant.price, basePrice)
                            )
                          : Math.max(
                              0,
                              basePrice + parseStrictNumber(variant.priceDelta, 0)
                            );
                      const vMrp =
                        variant.mrp && parseStrictNumber(variant.mrp, 0) > vPrice
                          ? parseStrictNumber(variant.mrp, 0)
                          : 0;
                      return (
                        <button
                          key={`${variant.label}_${idx}`}
                          type="button"
                          onClick={() => setSelectedVariantIdx(idx)}
                          className={`snap-start shrink-0 w-[128px] min-h-[124px] p-2.5 rounded-xl border-2 text-left flex flex-col justify-between gap-1.5 transition cursor-pointer ${
                            isSelected
                              ? "border-sky-700 bg-sky-50/40 text-gray-900"
                              : "border-gray-300 bg-white text-gray-800 hover:border-gray-400"
                          }`}
                        >
                          <span className="text-xs font-bold text-gray-900 leading-snug line-clamp-2">
                            {variant.label}
                          </span>

                          <div className="space-y-0.5">
                            <p className="text-sm font-extrabold text-gray-900 tabular-nums leading-tight">
                              ₹{vPrice.toLocaleString("en-IN")}
                            </p>
                            {vMrp > 0 && (
                              <p className="text-[11px] text-gray-500 line-through tabular-nums leading-tight">
                                ₹{vMrp.toLocaleString("en-IN")}
                              </p>
                            )}
                          </div>

                          <span
                            className={`text-xs font-semibold leading-tight ${
                              variant.inStock
                                ? "text-emerald-700"
                                : "text-red-600"
                            }`}
                          >
                            {variant.inStock ? "In stock" : "Out of stock"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {highlightsList.length > 0 && (
                <div className="pt-2 border-t border-gray-100 space-y-1.5">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-gray-700">
                    Key Highlights
                  </p>
                  <ul className="space-y-1">
                    {highlightsList.map((point, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 text-xs text-gray-700"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="lg:col-span-3">
              <div className="border border-gray-200 rounded-xl p-4 sm:p-5 bg-gray-50/60 space-y-4 sticky top-20">
                <div className="space-y-0.5">
                  <div className="text-lg font-black text-gray-900 tabular-nums">
                    ₹{finalPayablePrice.toLocaleString("en-IN")}
                  </div>
                  {couponEval.eligible && (
                    <p className="text-[11px] font-bold text-emerald-700 tabular-nums">
                      Coupon {appliedCoupon.code}: −₹
                      {couponEval.amount.toLocaleString("en-IN")} off
                    </p>
                  )}
                </div>

                <div
                  className={`text-xs font-bold ${
                    isOutOfStock
                      ? "text-red-600"
                      : availableStockForSelection <= 3
                      ? "text-amber-600"
                      : "text-emerald-700"
                  }`}
                >
                  {isOutOfStock
                    ? "Currently Out of Stock"
                    : availableStockForSelection <= 3
                    ? `Only ${availableStockForSelection} left in stock`
                    : `In Stock (${availableStockForSelection} available)`}
                </div>

                <div className="flex items-center justify-between text-xs font-semibold text-gray-700">
                  <span>Quantity:</span>
                  <div className="inline-flex items-center border border-gray-300 rounded-md bg-white">
                    <button
                      type="button"
                      disabled={isOutOfStock || quantity <= 1}
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="p-2 hover:bg-gray-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-3 font-bold text-gray-900 tabular-nums">
                      {isOutOfStock ? 0 : quantity}
                    </span>
                    <button
                      type="button"
                      disabled={isOutOfStock || quantity >= maxAllowedQty}
                      onClick={() =>
                        setQuantity((q) => Math.min(maxAllowedQty, q + 1))
                      }
                      className="p-2 hover:bg-gray-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {!isOutOfStock && (
                  <p className="text-[11px] text-gray-500">
                    Max orderable right now:{" "}
                    <strong className="text-gray-800">{maxAllowedQty}</strong>{" "}
                    {maxAllowedQty === 1 ? "piece" : "pieces"}
                  </p>
                )}

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    disabled={isOutOfStock}
                    onClick={handleAdd}
                    className="w-full bg-orange-500 hover:bg-orange-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm py-3 rounded-lg flex items-center justify-center gap-2 transition cursor-pointer shadow-sm"
                  >
                    <ShoppingCart className="w-4 h-4" />
                    Add to Cart
                  </button>

                  <button
                    type="button"
                    disabled={isOutOfStock}
                    onClick={handleBuyNow}
                    className="w-full bg-[#131921] hover:bg-[#232F3E] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm py-3 rounded-lg flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Zap className="w-4 h-4 text-orange-400" />
                    Buy Now
                  </button>
                </div>

                {addedToast && (
                  <p className="text-xs font-bold text-emerald-700 text-center bg-emerald-50 border border-emerald-200 rounded py-1.5">
                    Added to cart!
                  </p>
                )}

                <div className="border-t border-gray-200 pt-3.5 space-y-2.5 text-xs text-gray-600">
                  <div className="flex items-start gap-2">
                    <Store className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-gray-800">Store Pickup:</strong>{" "}
                      Gomtipur, Ahmedabad
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Truck className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-gray-800">Delivery:</strong>{" "}
                      Same-day in Ahmedabad
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-gray-800">Warranty:</strong> Brand
                      / Store assured
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <section className="mt-6 bg-white rounded-xl border border-gray-200 shadow-sm p-4 sm:p-7 space-y-6">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-gray-900 mb-2.5">
              Product Description
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm font-bold text-gray-900 leading-relaxed">
              {descriptionPoints.map((point, idx) => (
                <li key={idx}>{point}</li>
              ))}
            </ul>
          </div>

          {detailRows.length > 0 && (
            <div className="border-t border-gray-200 pt-5">
              <h3 className="text-base sm:text-lg font-black text-gray-900 mb-3.5">
                Product Information &amp; Specifications
              </h3>
              <div className="rounded-xl border border-gray-200 overflow-hidden">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <tbody className="divide-y divide-gray-200">
                    {detailRows.map((row, idx) => (
                      <tr
                        key={`${row.label}_${idx}`}
                        className={
                          idx % 2 === 0 ? "bg-gray-50/70" : "bg-white"
                        }
                      >
                        <th className="py-2.5 px-4 font-bold text-gray-600 w-2/5 sm:w-1/3 border-r border-gray-200/80">
                          {row.label}
                        </th>
                        <td className="py-2.5 px-4 font-semibold text-gray-900 break-words">
                          {row.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {relatedProducts.length > 0 && (
          <section className="mt-10">
            <h2 className="text-lg sm:text-xl font-black text-gray-900 mb-4">
              More in{" "}
              <span className="text-orange-600">{product.category}</span>
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5">
              {relatedProducts.map((item, idx) => (
                <ProductCard
                  key={item._id || item.id || idx}
                  product={item}
                  onAddToCart={onAddToCart}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      <ImageLightboxModal
        images={gallery}
        initialIndex={selectedImage}
        title={productTitle}
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
      />
    </div>
  );
};

export default ProductDetail;