import mongoose from "mongoose";

const MAX_PRODUCT_COUPONS = 3;

const isSafeMediaValue = (val = "") => {
  const clean = String(val || "").trim();
  if (!clean) return false;
  if (/^javascript:/i.test(clean) || /^data:text\/html/i.test(clean)) {
    return false;
  }
  return (
    /^https?:\/\//i.test(clean) ||
    /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(clean) ||
    clean.startsWith("/")
  );
};

const ramRomVariantSchema = new mongoose.Schema(
  {
    ram: { type: String, default: "", trim: true },
    rom: { type: String, default: "", trim: true },
    label: { type: String, required: true, trim: true },
    price: { type: Number, default: 0, min: 0 },
    mrp: { type: Number, default: 0, min: 0 },
    priceDelta: { type: Number, default: 0 },
    stock: { type: Number, default: 0, min: 0 },
    inStock: { type: Boolean, default: true },
    image: {
      type: String,
      default: "",
      trim: true,
      validate: {
        validator: (val) => !val || isSafeMediaValue(val),
        message: "Unsafe variant image URL is not allowed",
      },
    },
  },
  { _id: false }
);

const colorOptionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    hex: { type: String, default: "", trim: true },
    stock: { type: Number, default: 0, min: 0 },
    image: {
      type: String,
      default: "",
      trim: true,
      validate: {
        validator: (val) => !val || isSafeMediaValue(val),
        message: "Unsafe color image URL is not allowed",
      },
    },
    ramRomOptions: {
      type: [ramRomVariantSchema],
      default: [],
    },
  },
  { _id: false }
);

const variantSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    priceDelta: { type: Number, default: 0 },
    stock: { type: Number, default: 0, min: 0 },
    inStock: { type: Boolean, default: true },
  },
  { _id: false }
);

const scentVolumeOptionSchema = new mongoose.Schema(
  {
    volumeMl: { type: Number, required: true, min: 1 },
    label: { type: String, required: true, trim: true },
    price: { type: Number, default: 0, min: 0 },
    mrp: { type: Number, default: 0, min: 0 },
    stock: { type: Number, default: 0, min: 0 },
    inStock: { type: Boolean, default: true },
  },
  { _id: false }
);

const scentVariantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    family: { type: String, default: "", trim: true },
    concentration: { type: String, default: "EDP", trim: true },
    topNotes: { type: [String], default: [] },
    heartNotes: { type: [String], default: [] },
    baseNotes: { type: [String], default: [] },
    hex: { type: String, default: "", trim: true },
    stock: { type: Number, default: 0, min: 0 },
    image: {
      type: String,
      default: "",
      trim: true,
      validate: {
        validator: (val) => !val || isSafeMediaValue(val),
        message: "Unsafe smell variant image URL is not allowed",
      },
    },
    volumeOptions: {
      type: [scentVolumeOptionSchema],
      default: [],
    },
  },
  { _id: false }
);

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 30,
    },
    discountType: {
      type: String,
      enum: ["flat", "percent"],
      default: "flat",
    },
    discountValue: {
      type: Number,
      required: true,
      min: 0,
    },
    minOrderValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxDiscount: {
      type: Number,
      default: 0,
      min: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { _id: false }
);

const prepaidDiscountSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    discountType: {
      type: String,
      enum: ["flat", "percent"],
      default: "flat",
    },
    discountValue: { type: Number, default: 0, min: 0 },
    minOrderValue: { type: Number, default: 0, min: 0 },
    maxDiscount: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, index: true },
    model: { type: String, default: "", trim: true, index: true },
    brand: { type: String, default: "ZD Store", trim: true, index: true },
    category: { type: String, default: "Smartphones", trim: true, index: true },
    price: { type: Number, required: true, min: 0 },
    mrp: { type: Number, default: 0, min: 0 },
    stock: { type: Number, default: 10, min: 0 },
    image: {
      type: String,
      required: true,
      trim: true,
      validate: {
        validator: isSafeMediaValue,
        message: "Unsafe primary image URL is not allowed",
      },
    },
    images: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) =>
          Array.isArray(arr) && arr.every((u) => isSafeMediaValue(u)),
        message: "One or more gallery image URLs are unsafe",
      },
    },
    badge: { type: String, default: "HOT DEAL", trim: true },
    offerTag: { type: String, default: "", trim: true, index: true },
    offerNote: { type: String, default: "", trim: true },
    coupons: {
      type: [couponSchema],
      default: [],
      validate: {
        validator: (arr) =>
          !Array.isArray(arr) || arr.length <= MAX_PRODUCT_COUPONS,
        message: `A product can have at most ${MAX_PRODUCT_COUPONS} coupons`,
      },
    },
    prepaidDiscount: {
      type: prepaidDiscountSchema,
      default: () => ({
        enabled: false,
        discountType: "flat",
        discountValue: 0,
        minOrderValue: 0,
        maxDiscount: 0,
      }),
    },
    color: { type: String, default: "Standard", trim: true },
    colors: { type: [String], default: [] },
    colorImages: {
      type: Map,
      of: String,
      default: {},
    },
    colorOptions: {
      type: [colorOptionSchema],
      default: [],
    },
    variants: { type: [variantSchema], default: [] },
    smellVariants: { type: [scentVariantSchema], default: [] },
    storage: { type: String, default: "Standard", trim: true },
    connectivity: { type: String, default: "Standard", trim: true },
    processor: { type: String, default: "", trim: true },
    batteryMah: { type: Number, default: 0, min: 0 },
    camera: { type: String, default: "", trim: true },
    displayPixel: { type: String, default: "", trim: true },
    warranty: {
      type: String,
      default: "Brand / Store Warranty Applicable",
      trim: true,
    },
    inTheBox: {
      type: String,
      default: "1 Main Unit, Accessories & GST Invoice",
      trim: true,
    },
    description: { type: String, default: "", trim: true },
    highlights: { type: [String], default: [] },
    specs: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    rating: { type: Number, default: 4.5, min: 0, max: 5 },
    reviews: { type: Number, default: 12, min: 0 },
  },
  { timestamps: true }
);

const cleanNoteList = (val) => {
  const arr = Array.isArray(val)
    ? val
    : typeof val === "string"
    ? val.split(",")
    : [];
  const seen = new Set();
  const out = [];
  for (const entry of arr) {
    const clean = String(entry || "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
};

productSchema.pre("validate", function normalizeOffersAndCoupons() {
  if (Array.isArray(this.coupons)) {
    const seen = new Set();
    const cleaned = [];
    for (const c of this.coupons) {
      const code = String(c?.code || "")
        .trim()
        .toUpperCase();
      if (!code || seen.has(code)) continue;
      seen.add(code);
      const discountType = c?.discountType === "percent" ? "percent" : "flat";
      const rawVal = Math.max(0, Number(c?.discountValue) || 0);
      cleaned.push({
        code,
        discountType,
        discountValue: discountType === "percent" ? Math.min(100, rawVal) : rawVal,
        minOrderValue: Math.max(0, Number(c?.minOrderValue) || 0),
        maxDiscount: Math.max(0, Number(c?.maxDiscount) || 0),
        isActive: c?.isActive !== false,
      });
      if (cleaned.length >= MAX_PRODUCT_COUPONS) break;
    }
    this.coupons = cleaned;
  }

  const rawPrepaid =
    this.prepaidDiscount && typeof this.prepaidDiscount === "object"
      ? this.prepaidDiscount
      : {};
  const prepaidType =
    rawPrepaid.discountType === "percent" ? "percent" : "flat";
  const rawPrepaidVal = Math.max(0, Number(rawPrepaid.discountValue) || 0);
  const prepaidEnabled = Boolean(rawPrepaid.enabled) && rawPrepaidVal > 0;
  this.prepaidDiscount = {
    enabled: prepaidEnabled,
    discountType: prepaidType,
    discountValue:
      prepaidType === "percent" ? Math.min(100, rawPrepaidVal) : rawPrepaidVal,
    minOrderValue: Math.max(0, Number(rawPrepaid.minOrderValue) || 0),
    maxDiscount: Math.max(0, Number(rawPrepaid.maxDiscount) || 0),
  };

  if (Array.isArray(this.smellVariants)) {
    this.smellVariants = this.smellVariants
      .map((sv) => {
        const name = String(sv?.name || "").trim();
        if (!name) return null;
        const volumes = Array.isArray(sv?.volumeOptions)
          ? sv.volumeOptions
              .map((v) => {
                const volumeMl = Math.max(0, Number(v?.volumeMl) || 0);
                if (volumeMl <= 0) return null;
                const price = Math.max(0, Number(v?.price) || 0);
                const mrp = Math.max(price, Number(v?.mrp) || price);
                const stock = Math.max(0, Number(v?.stock) || 0);
                return {
                  volumeMl,
                  label: String(v?.label || `${volumeMl}ml`).trim(),
                  price,
                  mrp,
                  stock,
                  inStock: v?.inStock !== false && stock > 0,
                };
              })
              .filter(Boolean)
          : [];

        const computedStock =
          volumes.length > 0
            ? volumes.reduce((sum, v) => sum + v.stock, 0)
            : Math.max(0, Number(sv?.stock) || 0);

        return {
          name,
          family: String(sv?.family || "").trim(),
          concentration: String(sv?.concentration || "EDP").trim(),
          topNotes: cleanNoteList(sv?.topNotes),
          heartNotes: cleanNoteList(sv?.heartNotes),
          baseNotes: cleanNoteList(sv?.baseNotes),
          hex: String(sv?.hex || "").trim(),
          stock: computedStock,
          image: String(sv?.image || "").trim(),
          volumeOptions: volumes,
        };
      })
      .filter(Boolean);
  }
});

productSchema.index({ createdAt: -1 });
productSchema.index({ category: 1, createdAt: -1 });
productSchema.index({ brand: 1, createdAt: -1 });
productSchema.index({ offerTag: 1, createdAt: -1 });

export default mongoose.model("Product", productSchema);