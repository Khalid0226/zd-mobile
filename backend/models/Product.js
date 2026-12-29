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
    ram: { type: String, default: "", trim: true }, // e.g. "8GB"
    rom: { type: String, default: "", trim: true }, // e.g. "128GB" / "256GB"
    label: { type: String, required: true, trim: true }, // e.g. "8GB + 128GB"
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
    name: { type: String, required: true, trim: true }, // e.g. "Titanium Black"
    hex: { type: String, default: "", trim: true }, // e.g. "#1C1C1E"
    stock: { type: Number, default: 0, min: 0 }, // Color ka total stock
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

productSchema.pre("validate", function normalizeOffersAndCoupons(next) {
  if (Array.isArray(this.coupons)) {
    const seen = new Set();
    const cleaned = [];
    for (const c of this.coupons) {
      const code = String(c?.code || "")
        .trim()
        .toUpperCase();
      if (!code || seen.has(code)) continue;
      seen.add(code);
      cleaned.push({
        code,
        discountType: c?.discountType === "percent" ? "percent" : "flat",
        discountValue: Math.max(0, Number(c?.discountValue) || 0),
        minOrderValue: Math.max(0, Number(c?.minOrderValue) || 0),
        maxDiscount: Math.max(0, Number(c?.maxDiscount) || 0),
        isActive: c?.isActive !== false,
      });
      if (cleaned.length >= MAX_PRODUCT_COUPONS) break;
    }
    this.coupons = cleaned;
  }
  next();
});

productSchema.index({ createdAt: -1 });
productSchema.index({ category: 1, createdAt: -1 });
productSchema.index({ brand: 1, createdAt: -1 });
productSchema.index({ offerTag: 1, createdAt: -1 });

export default mongoose.model("Product", productSchema);