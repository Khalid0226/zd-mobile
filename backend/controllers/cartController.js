import mongoose from "mongoose";
import Cart from "../models/Cart.js";
import Product from "../models/Product.js";

const toNum = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

const buildLineKey = (item = {}) => {
  if (item.lineKey) return String(item.lineKey).trim();
  if (item._lineKey) return String(item._lineKey).trim();
  const pid = String(item.productId || item._id || "").trim();
  const variantPart = [
    item.variant || item.selectedVariant || item.storage || "",
    item.color || item.smellVariant || item.volumeLabel || "",
  ]
    .map((s) => String(s || "").trim().toLowerCase())
    .filter(Boolean)
    .join("|");
  const price = toNum(item.price ?? item.sellingPrice ?? item.offerPrice, 0);
  return `${pid}__${variantPart}__${price}`;
};

const resolveItemFromDb = async (raw = {}) => {
  const pid = String(raw.productId || raw._id || "").trim();
  let prod = null;

  if (mongoose.Types.ObjectId.isValid(pid)) {
    prod = await Product.findById(pid).lean();
  }

  const qty = Math.max(1, Math.floor(toNum(raw.qty, 1)));
  const color = String(raw.color || "").trim();
  const smellVariant = String(raw.smellVariant || "").trim();
  const volumeLabel = String(raw.volumeLabel || "").trim();
  const variant = String(raw.variant || "").trim();

  if (!prod) {
    const price = toNum(raw.price ?? raw.sellingPrice, 0);
    return {
      lineKey: buildLineKey(raw),
      productId: pid || "item",
      title: String(raw.title || "Store Item").trim(),
      brand: String(raw.brand || "ZD Store").trim(),
      category: String(raw.category || "").trim(),
      variant,
      color,
      smellVariant,
      volumeLabel,
      image: String(raw.image || "").trim(),
      price,
      mrp: Math.max(price, toNum(raw.mrp, price)),
      stock: raw.stock ?? null,
      qty,
      prepaidDiscount: toNum(raw.prepaidDiscount, 0),
    };
  }

  let price = toNum(prod.price, 0);
  let mrp = Math.max(price, toNum(prod.mrp, price));
  let stock = toNum(prod.stock, 0);
  let image = String(prod.image || raw.image || "").trim();

  // Perfume smellVariants -> volumeOptions match
  if (Array.isArray(prod.smellVariants) && prod.smellVariants.length > 0) {
    const sv = prod.smellVariants.find(
      (s) =>
        String(s?.name || "").trim().toLowerCase() ===
        (smellVariant || color).toLowerCase()
    );
    if (sv) {
      image = String(sv.image || image).trim();
      const vol = Array.isArray(sv.volumeOptions)
        ? sv.volumeOptions.find(
            (v) =>
              String(v?.label || "").trim().toLowerCase() ===
              (volumeLabel || variant).toLowerCase()
          )
        : null;
      if (vol) {
        price = toNum(vol.price, price);
        mrp = Math.max(price, toNum(vol.mrp, mrp));
        stock = toNum(vol.stock, stock);
      } else {
        stock = toNum(sv.stock, stock);
      }
    }
  } else if (Array.isArray(prod.colorOptions) && prod.colorOptions.length > 0) {
    // Smartphone colorOptions -> ramRomOptions match
    const col = prod.colorOptions.find(
      (c) => String(c?.name || "").trim().toLowerCase() === color.toLowerCase()
    );
    if (col) {
      image = String(col.image || image).trim();
      const ram = Array.isArray(col.ramRomOptions)
        ? col.ramRomOptions.find(
            (r) =>
              String(r?.label || "").trim().toLowerCase() === variant.toLowerCase()
          )
        : null;
      if (ram) {
        price = toNum(ram.price, price);
        mrp = Math.max(price, toNum(ram.mrp, mrp));
        stock = toNum(ram.stock, stock);
      } else {
        stock = toNum(col.stock, stock);
      }
    }
  }

  const cappedQty = stock > 0 ? Math.min(qty, stock) : qty;

  return {
    lineKey: buildLineKey({ ...raw, productId: String(prod._id), price }),
    productId: String(prod._id),
    title: String(prod.title || raw.title || "Store Item").trim(),
    brand: String(prod.brand || "ZD Store").trim(),
    category: String(prod.category || "").trim(),
    variant,
    color,
    smellVariant,
    volumeLabel,
    image,
    price,
    mrp,
    stock,
    qty: cappedQty,
    prepaidDiscount: toNum(raw.prepaidDiscount, 0),
  };
};

// GET /api/cart
export const getCart = async (req, res) => {
  try {
    const cart = await Cart.findOne({ user: req.user._id }).lean();
    return res.status(200).json({ ok: true, items: cart?.items || [] });
  } catch (err) {
    return res.status(500).json({ ok: false, message: err.message });
  }
};

// POST /api/cart/merge
export const mergeCart = async (req, res) => {
  try {
    const incoming = Array.isArray(req.body?.items) ? req.body.items : [];
    let cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
      cart = new Cart({ user: req.user._id, items: [] });
    }

    const map = new Map();
    for (const existing of cart.items) {
      map.set(existing.lineKey, existing.toObject ? existing.toObject() : existing);
    }

    for (const raw of incoming) {
      const normalized = await resolveItemFromDb(raw);
      if (map.has(normalized.lineKey)) {
        const curr = map.get(normalized.lineKey);
        const maxStock = normalized.stock > 0 ? normalized.stock : Infinity;
        curr.qty = Math.min(maxStock, Number(curr.qty || 1) + normalized.qty);
        map.set(normalized.lineKey, curr);
      } else {
        map.set(normalized.lineKey, normalized);
      }
    }

    cart.items = Array.from(map.values());
    await cart.save();
    return res.status(200).json({ ok: true, items: cart.items });
  } catch (err) {
    return res.status(500).json({ ok: false, message: err.message });
  }
};

// PUT /api/cart/item
export const upsertCartItem = async (req, res) => {
  try {
    const { lineKey, item, qty } = req.body || {};
    let cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
      cart = new Cart({ user: req.user._id, items: [] });
    }

    const targetKey = String(lineKey || buildLineKey(item || {})).trim();
    const idx = cart.items.findIndex((it) => it.lineKey === targetKey);
    const nextQty = Math.floor(Number(qty ?? item?.qty ?? 1));

    if (nextQty <= 0) {
      if (idx !== -1) cart.items.splice(idx, 1);
    } else if (idx !== -1) {
      const maxStock = cart.items[idx].stock > 0 ? cart.items[idx].stock : Infinity;
      cart.items[idx].qty = Math.min(maxStock, nextQty);
    } else if (item) {
      const normalized = await resolveItemFromDb({ ...item, lineKey: targetKey, qty: nextQty });
      cart.items.push(normalized);
    }

    await cart.save();
    return res.status(200).json({ ok: true, items: cart.items });
  } catch (err) {
    return res.status(500).json({ ok: false, message: err.message });
  }
};

// DELETE /api/cart/item
export const removeCartItem = async (req, res) => {
  try {
    const targetKey = String(req.body?.lineKey || "").trim();
    const cart = await Cart.findOne({ user: req.user._id });
    if (cart) {
      cart.items = cart.items.filter((it) => it.lineKey !== targetKey);
      await cart.save();
    }
    return res.status(200).json({ ok: true, items: cart?.items || [] });
  } catch (err) {
    return res.status(500).json({ ok: false, message: err.message });
  }
};

// DELETE /api/cart
export const clearCart = async (req, res) => {
  try {
    await Cart.findOneAndUpdate(
      { user: req.user._id },
      { $set: { items: [] } },
      { upsert: true }
    );
    return res.status(200).json({ ok: true, items: [] });
  } catch (err) {
    return res.status(500).json({ ok: false, message: err.message });
  }
};