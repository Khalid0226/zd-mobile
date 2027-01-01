import React from "react";
import { Star, ShoppingCart, Store } from "lucide-react";
import { Link } from "react-router-dom";

const toSafeNumber = (val, fallback = 0) => {
  if (typeof val === "number") return Number.isFinite(val) ? val : fallback;
  if (val === undefined || val === null || String(val).trim() === "") {
    return fallback;
  }
  const num = Number(String(val).trim());
  return Number.isFinite(num) ? num : fallback;
};

const getEffectiveStock = (product) => {
  if (!product) return 0;

  if (Array.isArray(product.smellVariants) && product.smellVariants.length > 0) {
    return product.smellVariants.reduce((sum, sv) => {
      if (Array.isArray(sv?.volumeOptions) && sv.volumeOptions.length > 0) {
        return (
          sum +
          sv.volumeOptions.reduce(
            (vSum, v) => vSum + Math.max(0, toSafeNumber(v?.stock, 0)),
            0
          )
        );
      }
      return sum + Math.max(0, toSafeNumber(sv?.stock, 0));
    }, 0);
  }

  if (Array.isArray(product.colorOptions) && product.colorOptions.length > 0) {
    const hasColorStock = product.colorOptions.some(
      (c) =>
        (c?.stock !== undefined && c?.stock !== null) ||
        (Array.isArray(c?.ramRomOptions) && c.ramRomOptions.length > 0)
    );
    if (hasColorStock) {
      return product.colorOptions.reduce((sum, c) => {
        if (Array.isArray(c?.ramRomOptions) && c.ramRomOptions.length > 0) {
          return (
            sum +
            c.ramRomOptions.reduce(
              (rSum, r) => rSum + Math.max(0, toSafeNumber(r?.stock, 0)),
              0
            )
          );
        }
        return sum + Math.max(0, toSafeNumber(c?.stock, 0));
      }, 0);
    }
  }

  if (Array.isArray(product.variants) && product.variants.length > 0) {
    const hasVariantStock = product.variants.some(
      (v) => v?.stock !== undefined && v?.stock !== null
    );
    if (hasVariantStock) {
      return product.variants.reduce(
        (sum, v) => sum + Math.max(0, toSafeNumber(v?.stock, 0)),
        0
      );
    }
  }

  if (product.inStock === false) return 0;
  return Math.max(0, toSafeNumber(product.stock, 0));
};

const ProductCard = ({ product, onAddToCart }) => {
  if (!product) return null;

  const productId = product._id || product.id || "";
  const title = product.title || product.name || "ZD Mobile Product";
  const brand = product.brand || "ZD Mobile";
  const imageSrc =
    product.image ||
    (Array.isArray(product.images) && product.images.length > 0
      ? typeof product.images[0] === "string"
        ? product.images[0]
        : product.images[0]?.url || ""
      : "");

  const sellingPrice = Math.max(
    0,
    toSafeNumber(
      product.sellingPrice ?? product.price ?? product.offerPrice,
      0
    )
  );
  const mrp = Math.max(
    0,
    toSafeNumber(product.mrp ?? product.originalPrice, sellingPrice)
  );

  const discountPercent =
    mrp > sellingPrice && mrp > 0
      ? Math.round(((mrp - sellingPrice) / mrp) * 100)
      : Math.max(0, toSafeNumber(product.discount, 0));

  const rating = toSafeNumber(product.rating, 4.5);
  const reviewCount = Math.max(
    0,
    toSafeNumber(product.reviewCount ?? product.reviewsCount ?? product.reviews, 0)
  );

  const effectiveStock = getEffectiveStock(product);
  const isOutOfStock = effectiveStock <= 0;

  const normalizedProduct = {
    ...product,
    _id: productId,
    title,
    brand,
    image: imageSrc,
    price: sellingPrice,
    sellingPrice,
    mrp: mrp || sellingPrice,
    stock: effectiveStock,
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 hover:border-orange-400 hover:shadow-lg transition-all duration-200 flex flex-col h-full overflow-hidden group min-w-0">
      <Link
        to={`/product/${productId}`}
        state={{ product: normalizedProduct }}
        className="relative block bg-gray-50 p-3 sm:p-4 shrink-0"
      >
        {(discountPercent > 0 || isOutOfStock) && (
          <div className="absolute top-2 inset-x-2 flex items-center justify-between gap-1 z-10 pointer-events-none">
            {discountPercent > 0 ? (
              <span className="bg-orange-600 text-white text-[10px] sm:text-[11px] font-bold px-1.5 sm:px-2 py-0.5 rounded-sm whitespace-nowrap">
                -{discountPercent}% OFF
              </span>
            ) : (
              <span />
            )}

            {isOutOfStock && (
              <span className="bg-red-600 text-white text-[9px] sm:text-[10px] font-extrabold px-1.5 sm:px-2 py-0.5 rounded-sm uppercase whitespace-nowrap">
                Out of Stock
              </span>
            )}
          </div>
        )}
        <div className="aspect-square w-full overflow-hidden flex items-center justify-center">
          {imageSrc ? (
            <img
              src={imageSrc}
              alt={title}
              className={`w-full h-full object-contain transition-transform duration-300 ${
                isOutOfStock ? "opacity-70" : "group-hover:scale-105"
              }`}
            />
          ) : (
            <span className="text-[11px] font-bold text-gray-400">
              No Image
            </span>
          )}
        </div>
      </Link>

      <div className="p-2.5 sm:p-4 flex-1 flex flex-col min-w-0">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-orange-600 block">
            {brand}
          </span>

          <Link
            to={`/product/${productId}`}
            state={{ product: normalizedProduct }}
            className="block mt-0.5"
          >
            <h3
              title={title}
              style={{
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
              className="text-xs sm:text-sm font-medium text-gray-900 h-[2.45rem] sm:h-[2.75rem] hover:text-orange-600 transition leading-[1.225rem] sm:leading-[1.375rem] break-words"
            >
              {title}
            </h3>
          </Link>

          <div className="flex items-center gap-1.5 mt-1.5 min-h-[22px] flex-wrap">
            {(rating > 0 || reviewCount > 0) && (
              <div className="flex items-center gap-1">
                <div className="flex items-center bg-orange-500 text-white text-[11px] font-bold px-1.5 py-0.5 rounded-xs gap-0.5">
                  <span>{rating}</span>
                  <Star className="w-3 h-3 fill-white" />
                </div>
                {reviewCount > 0 && (
                  <span className="text-xs text-gray-500">({reviewCount})</span>
                )}
              </div>
            )}

            {product.isHotDeal && (
              <span className="inline-block bg-orange-100 text-orange-700 border border-orange-200 text-[10px] font-bold px-2 py-0.5 rounded-xs">
                ZD Hot Deal
              </span>
            )}
          </div>
        </div>

        <div className="mt-auto pt-2.5 min-w-0">
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className="text-base sm:text-lg font-extrabold text-gray-900 tabular-nums">
              ₹{sellingPrice.toLocaleString("en-IN")}
            </span>
            {mrp > sellingPrice && (
              <span className="text-xs text-gray-400 line-through tabular-nums">
                ₹{mrp.toLocaleString("en-IN")}
              </span>
            )}
          </div>

          <p
            title={
              isOutOfStock
                ? "Currently Out of Stock"
                : "Free Gomtipur Store Pickup"
            }
            className={`text-[10px] sm:text-[11px] font-medium flex items-center gap-1 mt-1 min-w-0 ${
              isOutOfStock ? "text-red-600" : "text-emerald-700"
            }`}
          >
            <Store className="w-3 h-3 shrink-0" />
            <span className="truncate">
              {isOutOfStock
                ? "Currently Out of Stock"
                : "Free Gomtipur Pickup"}
            </span>
          </p>

          {isOutOfStock ? (
            <button
              type="button"
              disabled
              className="mt-3 w-full bg-gray-200 text-gray-600 text-xs sm:text-sm font-semibold py-2 px-3 rounded-full flex items-center justify-center gap-1.5 cursor-not-allowed"
            >
              Out of Stock
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onAddToCart && onAddToCart(normalizedProduct, 1)}
              className="mt-3 w-full bg-orange-500 hover:bg-orange-600 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold py-2 px-3 rounded-full flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs"
            >
              <ShoppingCart className="w-4 h-4" />
              Add to Cart
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProductCard;