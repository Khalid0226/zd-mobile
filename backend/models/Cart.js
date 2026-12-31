import mongoose from "mongoose";

const cartItemSchema = new mongoose.Schema(
  {
    lineKey: { type: String, required: true, trim: true },
    productId: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    brand: { type: String, default: "ZD Store", trim: true },
    category: { type: String, default: "", trim: true },
    variant: { type: String, default: "", trim: true },
    color: { type: String, default: "", trim: true },
    smellVariant: { type: String, default: "", trim: true },
    volumeLabel: { type: String, default: "", trim: true },
    image: { type: String, default: "", trim: true },
    price: { type: Number, required: true, min: 0 },
    mrp: { type: Number, default: 0, min: 0 },
    stock: { type: Number, default: null },
    qty: { type: Number, required: true, min: 1, default: 1 },
    prepaidDiscount: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const cartSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    items: {
      type: [cartItemSchema],
      default: [],
    },
  },
  { timestamps: true }
);

export default mongoose.model("Cart", cartSchema);