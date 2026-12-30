import mongoose from "mongoose";
import Product from "../models/Product.js";
import { resolveMediaUrl } from "../config/cloudinary.js";

const MAX_PRODUCT_COUPONS = 3;

const toNonNegInt = (val, fallback = 0) => {
  if (val === undefined || val === null || String(val).trim() === "") {
    return fallback;
  }
  const num = Number(val);
  return Number.isFinite(num) ? Math.max(0, Math.floor(num)) : fallback;
};

const toNonNegNumber = (val, fallback = 0) => {
  if (val === undefined || val === null || String(val).trim() === "") {
    return fallback;
  }
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
};

const toSignedNumber = (val, fallback = 0) => {
  if (val === undefined || val === null || String(val).trim() === "") {
    return fallback;
  }
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
};

const escapeRegex = (str = "") =>
  String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const isSafeMediaUrl = (rawUrl = "") => {
  const clean = String(rawUrl || "").trim();
  if (!clean) return false;
  if (/^javascript:/i.test(clean) || /^data:text\/html/i.test(clean)) {
    return false;
  }
  return (
    /^https?:\/\//i.test(clean) ||
    /^data:image\/(png|jpe?g|webp|gif|avif|heic|heif);base64,/i.test(clean) ||
    clean.startsWith("/")
  );
};

const normalizeStringList = (val) => {
  const arr = Array.isArray(val)
    ? val
    : typeof val === "string"
    ? val.split(",")
    : [];
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const clean = String(item || "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
};

const normalizeCoupons = (rawCoupons = []) => {
  if (!Array.isArray(rawCoupons)) return [];
  const seen = new Set();
  const result = [];

  for (const c of rawCoupons) {
    if (!c || typeof c !== "object") continue;
    const code = String(c.code || "")
      .trim()
      .toUpperCase()
      .slice(0, 30);
    if (!code || seen.has(code)) continue;
    seen.add(code);

    const discountType = c.discountType === "percent" ? "percent" : "flat";
    const rawValue = toNonNegNumber(c.discountValue, 0);
    const discountValue =
      discountType === "percent" ? Math.min(100, rawValue) : rawValue;

    result.push({
      code,
      discountType,
      discountValue,
      minOrderValue: toNonNegNumber(c.minOrderValue, 0),
      maxDiscount: toNonNegNumber(c.maxDiscount, 0),
      isActive: c.isActive !== false,
    });

    if (result.length >= MAX_PRODUCT_COUPONS) break;
  }

  return result;
};

const normalizePrepaidDiscount = (rawPrepaid = {}) => {
  const src =
    rawPrepaid && typeof rawPrepaid === "object" && !Array.isArray(rawPrepaid)
      ? rawPrepaid
      : {};
  const discountType = src.discountType === "percent" ? "percent" : "flat";
  const rawValue = toNonNegNumber(src.discountValue, 0);
  const discountValue =
    discountType === "percent" ? Math.min(100, rawValue) : rawValue;
  const enabled = Boolean(src.enabled) && discountValue > 0;

  return {
    enabled,
    discountType,
    discountValue,
    minOrderValue: toNonNegNumber(src.minOrderValue, 0),
    maxDiscount: toNonNegNumber(src.maxDiscount, 0),
  };
};

const normalizeSmellVariants = (
  rawSmellVariants = [],
  basePrice = 0,
  baseMrp = 0,
  fallbackStock = 0
) => {
  if (!Array.isArray(rawSmellVariants)) return [];

  return rawSmellVariants
    .map((sv) => {
      if (!sv || typeof sv !== "object") return null;
      const name = String(sv.name || sv.label || sv.title || "").trim();
      if (!name) return null;

      const rawImg = String(sv.image || "").trim();
      const image = isSafeMediaUrl(rawImg) ? rawImg : "";

      const rawVolumes = Array.isArray(sv.volumeOptions)
        ? sv.volumeOptions
        : Array.isArray(sv.volumes)
        ? sv.volumes
        : [];

      let hasVolumeStock = false;
      let volumeStockSum = 0;

      const volumeOptions = rawVolumes
        .map((v) => {
          if (!v || typeof v !== "object") return null;
          const volumeMl = toNonNegInt(
            v.volumeMl ?? v.ml ?? String(v.label || "").replace(/\D/g, ""),
            0
          );
          if (volumeMl <= 0) return null;

          const label = String(v.label || `${volumeMl}ml`).trim();
          const price = toNonNegNumber(v.price, basePrice);
          const mrp = Math.max(price, toNonNegNumber(v.mrp, baseMrp));

          const hasExplicitVStock =
            v.stock !== undefined &&
            v.stock !== null &&
            String(v.stock).trim() !== "" &&
            Number.isFinite(Number(v.stock));

          const vStock = hasExplicitVStock
            ? toNonNegInt(v.stock, fallbackStock)
            : v.inStock === false
            ? 0
            : fallbackStock;

          if (hasExplicitVStock) {
            hasVolumeStock = true;
            volumeStockSum += vStock;
          }

          return {
            volumeMl,
            label,
            price,
            mrp,
            stock: vStock,
            inStock: vStock > 0,
          };
        })
        .filter(Boolean);

      const svStock = hasVolumeStock
        ? volumeStockSum
        : toNonNegInt(sv.stock, fallbackStock);

      return {
        name,
        family: String(sv.family || "").trim(),
        concentration: String(sv.concentration || "EDP").trim(),
        topNotes: normalizeStringList(sv.topNotes),
        heartNotes: normalizeStringList(sv.heartNotes),
        baseNotes: normalizeStringList(sv.baseNotes),
        hex: String(sv.hex || "").trim(),
        stock: svStock,
        image,
        volumeOptions,
      };
    })
    .filter(Boolean);
};

const normalizeColorImagesObject = (rawMap) => {
  if (!rawMap) return {};
  const entries =
    rawMap instanceof Map
      ? Array.from(rawMap.entries())
      : typeof rawMap === "object"
      ? Object.entries(rawMap)
      : [];

  return Object.fromEntries(
    entries
      .filter(
        ([k, v]) =>
          String(k || "").trim() &&
          String(v || "").trim() &&
          isSafeMediaUrl(v)
      )
      .map(([k, v]) => [String(k).trim(), String(v).trim()])
  );
};

const normalizeColorOptions = (
  rawColorOptions = [],
  basePrice = 0,
  baseMrp = 0,
  fallbackStock = 0
) => {
  if (!Array.isArray(rawColorOptions)) return [];

  return rawColorOptions
    .map((col) => {
      if (!col || typeof col !== "object") return null;
      const name = String(col.name || col.color || col.label || "").trim();
      if (!name) return null;

      const hex = String(col.hex || "").trim();
      const rawColImage = String(col.image || "").trim();
      const colImage = isSafeMediaUrl(rawColImage) ? rawColImage : "";
      const colFallbackStock = toNonNegInt(col.stock, fallbackStock);

      const rawRamRomList = Array.isArray(col.ramRomOptions)
        ? col.ramRomOptions
        : Array.isArray(col.variants)
        ? col.variants
        : [];

      let hasRamRomStock = false;
      let ramRomStockSum = 0;

      const ramRomOptions = rawRamRomList
        .map((opt) => {
          if (!opt || typeof opt !== "object") return null;
          const ram = String(opt.ram || "").trim();
          const rom = String(opt.rom || opt.storage || "").trim();
          const label =
            String(opt.label || "").trim() ||
            [ram, rom].filter(Boolean).join(" + ");
          if (!label) return null;

          const hasExplicitStock =
            opt.stock !== undefined &&
            opt.stock !== null &&
            String(opt.stock).trim() !== "" &&
            Number.isFinite(Number(opt.stock));

          const optStock = hasExplicitStock
            ? toNonNegInt(opt.stock, colFallbackStock)
            : opt.inStock === false
            ? 0
            : colFallbackStock;

          if (hasExplicitStock) {
            hasRamRomStock = true;
            ramRomStockSum += optStock;
          }

          const optPrice = toNonNegNumber(opt.price, basePrice);
          const optMrp = Math.max(optPrice, toNonNegNumber(opt.mrp, baseMrp));
          const priceDelta =
            opt.priceDelta !== undefined &&
            opt.priceDelta !== null &&
            String(opt.priceDelta).trim() !== ""
              ? toSignedNumber(opt.priceDelta, 0)
              : optPrice - basePrice;

          const rawOptImage = String(opt.image || "").trim();
          const optImage = isSafeMediaUrl(rawOptImage) ? rawOptImage : colImage;

          return {
            ram,
            rom,
            label,
            price: optPrice,
            mrp: optMrp,
            priceDelta,
            stock: optStock,
            inStock: optStock > 0,
            image: optImage,
          };
        })
        .filter(Boolean);

      const finalColorStock = hasRamRomStock ? ramRomStockSum : colFallbackStock;

      return {
        name,
        hex,
        stock: finalColorStock,
        image: colImage,
        ramRomOptions,
      };
    })
    .filter(Boolean);
};

const hydrateProductMediaWithCloudinary = async (payload = {}) => {
  const folder = "zd-mobile/products";
  const uploadCache = new Map();
  const upload = (val) => resolveMediaUrl(val, folder, uploadCache);

  const resolvedPrimary = payload.image ? await upload(payload.image) : "";

  const resolvedGallery = Array.isArray(payload.images)
    ? await Promise.all(payload.images.map((img) => upload(img)))
    : [];

  const cleanGallery = Array.from(
    new Set(resolvedGallery.map((u) => String(u || "").trim()).filter(Boolean))
  );

  const resolvedColorOptions = Array.isArray(payload.colorOptions)
    ? await Promise.all(
        payload.colorOptions.map(async (col) => {
          const colImg = col.image ? await upload(col.image) : "";
          const ramRomOptions = Array.isArray(col.ramRomOptions)
            ? await Promise.all(
                col.ramRomOptions.map(async (opt) => ({
                  ...opt,
                  image: opt.image ? await upload(opt.image) : colImg,
                }))
              )
            : [];

          return {
            ...col,
            image: colImg,
            ramRomOptions,
          };
        })
      )
    : [];

  const resolvedSmellVariants = Array.isArray(payload.smellVariants)
    ? await Promise.all(
        payload.smellVariants.map(async (sv) => ({
          ...sv,
          image: sv.image ? await upload(sv.image) : "",
        }))
      )
    : [];

  const resolvedColorImages = {};
  const rawColorImgEntries = Object.entries(payload.colorImages || {});
  for (const [colorName, imgVal] of rawColorImgEntries) {
    if (imgVal) {
      resolvedColorImages[colorName] = await upload(imgVal);
    }
  }
  resolvedColorOptions.forEach((col) => {
    if (col.image && !resolvedColorImages[col.name]) {
      resolvedColorImages[col.name] = col.image;
    }
  });

  const finalImage = resolvedPrimary || cleanGallery[0] || "";
  const finalGallery =
    cleanGallery.length > 0 ? cleanGallery : finalImage ? [finalImage] : [];

  return {
    ...payload,
    image: finalImage,
    images: finalGallery,
    colorImages: resolvedColorImages,
    colorOptions: resolvedColorOptions,
    smellVariants: resolvedSmellVariants,
  };
};

const buildProductPayload = (body = {}) => {
  const cleanTitle = String(body.title ?? body.name ?? "").trim();
  const cleanModel = String(body.model ?? "").trim();
  const imagesList = Array.isArray(body.images)
    ? Array.from(
        new Set(
          body.images
            .map((img) => String(img || "").trim())
            .filter((img) => isSafeMediaUrl(img))
        )
      )
    : [];
  const rawPrimary = String(body.image ?? "").trim();
  const primaryImage = isSafeMediaUrl(rawPrimary)
    ? rawPrimary
    : imagesList[0] || "";
  const gallery =
    imagesList.length > 0 ? imagesList : primaryImage ? [primaryImage] : [];

  const priceNum = toNonNegNumber(body.price, 0);
  const mrpNum = Math.max(priceNum, toNonNegNumber(body.mrp, priceNum));
  const rawStockNum = toNonNegInt(body.stock, 0);

  const normalizedColorOptions = normalizeColorOptions(
    body.colorOptions,
    priceNum,
    mrpNum,
    rawStockNum
  );

  const normalizedSmellVariants = normalizeSmellVariants(
    body.smellVariants,
    priceNum,
    mrpNum,
    rawStockNum
  );

  const colorsFromBody = Array.isArray(body.colors)
    ? body.colors.map((c) => {
        if (typeof c === "string") return c.trim();
        return String(c?.name || c?.color || c?.label || "").trim();
      })
    : [];
  const colorsFromOptions = normalizedColorOptions.map((c) => c.name);
  const colorsList = Array.from(
    new Set([...colorsFromBody, ...colorsFromOptions].filter(Boolean))
  );

  const primaryColor =
    String(body.color ?? "").trim() || colorsList[0] || "Standard";

  const colorImagesMap = normalizeColorImagesObject(body.colorImages);
  normalizedColorOptions.forEach((col) => {
    if (col.image && !colorImagesMap[col.name]) {
      colorImagesMap[col.name] = col.image;
    }
  });

  let hasVariantStock = false;
  let variantStockSum = 0;

  const variantsList = Array.isArray(body.variants)
    ? body.variants
        .map((v) => {
          if (!v) return null;
          if (typeof v === "string") {
            const label = v.trim();
            if (!label) return null;
            return {
              label,
              priceDelta: 0,
              stock: rawStockNum,
              inStock: rawStockNum > 0,
            };
          }
          const label = String(v?.label || v?.name || "").trim();
          if (!label) return null;

          const hasExplicitVStock =
            v?.stock !== undefined &&
            v?.stock !== null &&
            String(v.stock).trim() !== "" &&
            Number.isFinite(Number(v.stock));

          const vStock = hasExplicitVStock
            ? toNonNegInt(v.stock, rawStockNum)
            : v?.inStock === false
            ? 0
            : rawStockNum;

          if (hasExplicitVStock) {
            hasVariantStock = true;
            variantStockSum += vStock;
          }

          return {
            label,
            priceDelta: toSignedNumber(v?.priceDelta, 0),
            stock: vStock,
            inStock: vStock > 0,
          };
        })
        .filter(Boolean)
    : [];

  const hasColorOptionStock = normalizedColorOptions.some((c) =>
    Array.isArray(c.ramRomOptions)
      ? c.ramRomOptions.some((r) => toNonNegInt(r.stock, 0) > 0) || c.stock > 0
      : c.stock > 0
  );
  const colorOptionStockSum = normalizedColorOptions.reduce(
    (sum, c) => sum + toNonNegInt(c.stock, 0),
    0
  );

  const hasSmellStock = normalizedSmellVariants.some(
    (sv) => toNonNegInt(sv.stock, 0) > 0
  );
  const smellStockSum = normalizedSmellVariants.reduce(
    (sum, sv) => sum + toNonNegInt(sv.stock, 0),
    0
  );

  const finalStockNum = hasColorOptionStock
    ? colorOptionStockSum
    : hasSmellStock
    ? smellStockSum
    : hasVariantStock
    ? variantStockSum
    : rawStockNum;

  const highlightsList = Array.isArray(body.highlights)
    ? body.highlights.map((h) => String(h || "").trim()).filter(Boolean)
    : [];

  const rawSpecs =
    body.specs && typeof body.specs === "object" && !Array.isArray(body.specs)
      ? body.specs
      : {};

  const processor = String(body.processor ?? rawSpecs.processor ?? "").trim();
  const batteryMah = toNonNegInt(
    body.batteryMah ?? rawSpecs.batteryMah ?? rawSpecs.battery,
    0
  );
  const camera = String(body.camera ?? rawSpecs.camera ?? "").trim();
  const displayPixel = String(
    body.displayPixel ??
      rawSpecs.displayPixel ??
      rawSpecs.pixel ??
      rawSpecs.resolution ??
      ""
  ).trim();

  const mergedSpecs = {
    ...rawSpecs,
    ...(cleanModel ? { model: cleanModel } : {}),
    ...(processor ? { processor } : {}),
    ...(batteryMah > 0 ? { batteryMah } : {}),
    ...(camera ? { camera } : {}),
    ...(displayPixel ? { displayPixel } : {}),
  };

  return {
    title: cleanTitle,
    model: cleanModel,
    brand: String(body.brand ?? "").trim() || "ZD Store",
    category: String(body.category ?? "").trim() || "Smartphones",
    price: priceNum,
    mrp: mrpNum,
    stock: finalStockNum,
    image: primaryImage || gallery[0] || "",
    images: gallery,
    badge: String(body.badge ?? "").trim() || "HOT DEAL",
    offerTag: String(body.offerTag ?? "").trim(),
    offerNote: String(body.offerNote ?? "").trim(),
    coupons: normalizeCoupons(body.coupons),
    prepaidDiscount: normalizePrepaidDiscount(body.prepaidDiscount),
    color: primaryColor,
    colors: colorsList,
    colorImages: colorImagesMap,
    colorOptions: normalizedColorOptions,
    variants: variantsList,
    smellVariants: normalizedSmellVariants,
    storage: String(body.storage ?? "").trim() || "Standard",
    connectivity: String(body.connectivity ?? "").trim() || "Standard",
    processor,
    batteryMah,
    camera,
    displayPixel,
    warranty:
      String(body.warranty ?? "").trim() ||
      "Brand / Store Warranty Applicable",
    inTheBox:
      String(body.inTheBox ?? "").trim() ||
      "1 Main Unit, Accessories & GST Invoice",
    description: String(body.description ?? "").trim(),
    highlights: highlightsList,
    specs: mergedSpecs,
  };
};

// GET /api/products (Public storefront list)
export const getProducts = async (req, res) => {
  try {
    const { category, search, q } = req.query || {};
    const filter = {};

    const rawCategory = String(category || "").trim();
    if (rawCategory && rawCategory !== "All") {
      const catLower = rawCategory.toLowerCase();
      if (
        catLower === "perfumes" ||
        catLower === "perfume" ||
        catLower === "fragrances"
      ) {
        filter.$or = [
          { category: { $regex: /^(perfumes?|fragrances?|attar|mist)$/i } },
          { "smellVariants.0": { $exists: true } },
        ];
      } else {
        filter.category = rawCategory;
      }
    }

    const rawSearch = String(q ?? search ?? "").trim().slice(0, 100);
    if (rawSearch) {
      const tokens = rawSearch
        .toLowerCase()
        .split(/\s+/)
        .map((t) => t.trim())
        .filter(Boolean);

      if (tokens.length > 0) {
        filter.$and = tokens.map((token) => {
          const boundaryRegex = new RegExp(
            `(^|\\s|[^a-z0-9])${escapeRegex(token)}`,
            "i"
          );
          return {
            $or: [
              { title: boundaryRegex },
              { model: boundaryRegex },
              { brand: boundaryRegex },
            ],
          };
        });
      }
    }

    const queryStart = Date.now();
    const products = await Product.find(filter)
      .sort({ createdAt: -1 })
      .maxTimeMS(25000)
      .lean();
    console.log(
      `[ProductController] getProducts count=${products.length} dbQueryMs=${
        Date.now() - queryStart
      }`
    );

    return res.status(200).json({
      ok: true,
      products,
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      message: error.message || "Failed to fetch products",
    });
  }
};

// GET /api/products/:id (Public / Edit prefill detail)
export const getProductById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({
        ok: false,
        message: "Product not found",
      });
    }

    const product = await Product.findById(id).maxTimeMS(25000).lean();
    if (!product) {
      return res.status(404).json({
        ok: false,
        message: "Product not found",
      });
    }

    return res.status(200).json({
      ok: true,
      product,
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      message: error.message || "Failed to fetch product",
    });
  }
};

// GET /api/admin/products (Admin catalog)
export const getAdminProducts = async (req, res) => {
  try {
    const queryStart = Date.now();
    const products = await Product.find()
      .sort({ createdAt: -1 })
      .maxTimeMS(25000)
      .lean();
    console.log(
      `[ProductController] getAdminProducts count=${products.length} dbQueryMs=${
        Date.now() - queryStart
      }`
    );

    return res.status(200).json({
      ok: true,
      products,
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      message: error.message || "Failed to load admin products",
    });
  }
};

// POST /api/admin/products (Admin create)
export const createProduct = async (req, res) => {
  try {
    const rawPayload = buildProductPayload(req.body);

    if (
      !rawPayload.title ||
      (req.body?.price === undefined && rawPayload.price <= 0) ||
      req.body?.price === ""
    ) {
      return res.status(400).json({
        ok: false,
        message: "Product title and price are required.",
      });
    }

    if (!rawPayload.image || rawPayload.images.length < 3) {
      return res.status(400).json({
        ok: false,
        message: "At least 3 product images are required.",
      });
    }

    const payload = await hydrateProductMediaWithCloudinary(rawPayload);
    const created = await Product.create(payload);

    return res.status(201).json({
      ok: true,
      message: "Product created successfully",
      product: created,
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      message: error.message || "Failed to create product",
    });
  }
};

// PUT /api/admin/products/:id (Admin update)
export const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({
        ok: false,
        message: "Product not found",
      });
    }

    const rawPayload = buildProductPayload(req.body);

    if (
      !rawPayload.title ||
      (req.body?.price === undefined && rawPayload.price <= 0) ||
      req.body?.price === ""
    ) {
      return res.status(400).json({
        ok: false,
        message: "Product title and price are required.",
      });
    }

    if (!rawPayload.image || rawPayload.images.length < 3) {
      return res.status(400).json({
        ok: false,
        message: "At least 3 product images are required.",
      });
    }

    const payload = await hydrateProductMediaWithCloudinary(rawPayload);
    const updated = await Product.findByIdAndUpdate(id, payload, {
      new: true,
      runValidators: true,
    });

    if (!updated) {
      return res.status(404).json({
        ok: false,
        message: "Product not found",
      });
    }

    return res.status(200).json({
      ok: true,
      message: "Product updated successfully",
      product: updated,
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      message: error.message || "Failed to update product",
    });
  }
};

// DELETE /api/admin/products/:id (Admin delete)
export const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({
        ok: false,
        message: "Product not found",
      });
    }

    const deleted = await Product.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({
        ok: false,
        message: "Product not found",
      });
    }

    return res.status(200).json({
      ok: true,
      message: "Product deleted successfully",
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      message: error.message || "Failed to delete product",
    });
  }
};