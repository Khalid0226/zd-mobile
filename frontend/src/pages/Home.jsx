import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  RotateCcw,
  PackageSearch,
} from "lucide-react";
import api from "../api/axios";
import ProductCard from "../components/ProductCard";
import { categoriesData } from "../data/mockProducts";

const HOME_PRODUCTS_CACHE_KEY = "zd_home_products_cache_v2";

const readCachedHomeProducts = () => {
  try {
    const raw = localStorage.getItem(HOME_PRODUCTS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
};

const writeCachedHomeProducts = (list) => {
  try {
    if (!Array.isArray(list)) return;
    localStorage.setItem(HOME_PRODUCTS_CACHE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
};

const extractProductsList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.products)) return data.products;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.products)) return data.data.products;
  return [];
};

const CATEGORY_MATCHERS = {
  phone: (cat) => cat.includes("smartphone") || cat.includes("phone"),
  earbuds: (cat) =>
    cat.includes("earbud") || cat.includes("audio") || cat.includes("headphone"),
  smartwatch: (cat) =>
    cat.includes("smartwatch") || cat.includes("watch") || cat.includes("band"),
  chargers: (cat) =>
    cat.includes("charger") || cat.includes("cable") || cat.includes("power"),
  accessories: (cat) =>
    cat.includes("accessor") ||
    cat.includes("cover") ||
    cat.includes("case") ||
    cat.includes("tempered"),
  perfumes: (cat) =>
    cat.includes("perfume") ||
    cat.includes("fragrance") ||
    cat.includes("scent") ||
    cat.includes("attar") ||
    cat.includes("mist"),
};

const TITLE_FALLBACKS = {
  phone: (title) =>
    /\b(iphone|galaxy|nord|redmi|iqoo|samsung|pixel|oneplus)\b/i.test(title),
  earbuds: (title) =>
    /\b(earbuds?|airdopes?|airpods?|airbod|neckband|headphones?|tws)\b/i.test(
      title
    ),
  smartwatch: (title) => /\b(smartwatch|watch|band)\b/i.test(title),
  chargers: (title) =>
    /\b(charger|cable|power\s*bank|adapter)\b/i.test(title),
  accessories: (title) =>
    /\b(accessor(y|ies)|cover|case|tempered|glass|screen\s*guard|stand|holder|mount)\b/i.test(
      title
    ),
  perfumes: (title) =>
    /\b(perfumes?|fragrances?|scents?|edp|edt|attar|body\s*mist|oud)\b/i.test(
      title
    ),
};

const slides = [
  {
    id: 1,
    badge: "AHMEDABAD'S TRUSTED MOBILE STORE",
    title: "Flagship Smartphones at Unbeatable Prices",
    subtitle:
      "iPhone 16, Samsung S24 & OnePlus 5G — Instant Store Pickup at Gomtipur",
    cta: "Shop Smartphones",
    link: "/shop?category=Smartphones",
    bgGradient: "from-[#131921] via-[#232F3E] to-orange-900",
    image:
      "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80",
  },
  {
    id: 2,
    badge: "MEGA ACCESSORIES SALE",
    title: "Fast Chargers, Earbuds & MagSafe Covers",
    subtitle:
      "Starting at just ₹149 • Genuine Warranty & Same-Day Ahmedabad Delivery",
    cta: "Explore Accessories",
    link: "/shop",
    bgGradient: "from-orange-700 via-orange-600 to-[#131921]",
    image:
      "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80",
  },
  {
    id: 3,
    badge: "GOMTIPUR EXPRESS PICKUP",
    title: "Order Online & Pick Up in 60 Minutes",
    subtitle:
      "Skip the wait — reserve your phone or accessory and collect with GST bill",
    cta: "View Store Deals",
    link: "/shop",
    bgGradient: "from-[#131921] via-orange-950 to-orange-700",
    image:
      "https://images.unsplash.com/photo-1592899677977-9c10ca588bbd?auto=format&fit=crop&w=800&q=80",
  },
  {
    id: 4,
    badge: "STYLE & PROTECTION COMBO",
    title: "Shockproof Covers, Tempered Glass & Smartwatches",
    subtitle:
      "Upgrade your daily setup with trendy cases and fitness bands at combo prices",
    cta: "Shop Covers & Audio",
    link: "/shop?category=Covers & Cases",
    bgGradient: "from-orange-800 via-[#232F3E] to-[#131921]",
    image:
      "https://images.unsplash.com/photo-1601593346740-925612772716?auto=format&fit=crop&w=800&q=80",
  },
];

const categoryFilters = [
  { label: "All", value: "All" },
  { label: "Phone", value: "Phone" },
  { label: "Earbuds", value: "Earbuds" },
  { label: "Smartwatch", value: "Smartwatch" },
  { label: "Chargers", value: "Chargers" },
  { label: "Accessories", value: "Accessories" },
  { label: "Perfumes", value: "Perfumes" },
];

const Home = ({ onAddToCart }) => {
  const cachedProducts = useMemo(() => readCachedHomeProducts(), []);
  const [products, setProducts] = useState(cachedProducts ?? []);
  const [loading, setLoading] = useState(cachedProducts === null);
  const [current, setCurrent] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const touchStartX = useRef(null);
  const touchEndX = useRef(null);

  const loadLiveProducts = useCallback(async ({ showSpinner = false } = {}) => {
    if (showSpinner) setLoading(true);
    try {
      const { data } = await api.get("/products");
      const list = extractProductsList(data);

      setProducts(list);
      writeCachedHomeProducts(list);
    } catch {
      // Keep current cached/displayed products if request fails or times out
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLiveProducts({ showSpinner: cachedProducts === null });
  }, [loadLiveProducts, cachedProducts]);

  const goToNext = () => {
    setCurrent((prev) => (prev + 1) % slides.length);
  };

  const goToPrev = () => {
    setCurrent((prev) => (prev - 1 + slides.length) % slides.length);
  };

  useEffect(() => {
    if (isPaused) return;

    const timer = setInterval(() => {
      setCurrent((prev) => (prev + 1) % slides.length);
    }, 2500);

    return () => clearInterval(timer);
  }, [isPaused]);

  const handleTouchStart = (e) => {
    setIsPaused(true);
    touchStartX.current = e.touches[0].clientX;
    touchEndX.current = null;
  };

  const handleTouchMove = (e) => {
    touchEndX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (touchStartX.current !== null && touchEndX.current !== null) {
      const diff = touchStartX.current - touchEndX.current;
      if (Math.abs(diff) > 40) {
        if (diff > 0) {
          goToNext();
        } else {
          goToPrev();
        }
      }
    }
    touchStartX.current = null;
    touchEndX.current = null;
    setIsPaused(false);
  };

  const filteredProducts = useMemo(() => {
    if (selectedCategory === "All") return products;

    const filterKey = selectedCategory.toLowerCase();

    return products.filter((item) => {
      const cat = String(item.category || "").trim().toLowerCase();
      const title = String(item.title || item.name || "").trim().toLowerCase();
      const hasSmellVariants =
        Array.isArray(item?.smellVariants) && item.smellVariants.length > 0;

      if (filterKey === "perfumes" || filterKey === "perfume") {
        return (
          hasSmellVariants ||
          CATEGORY_MATCHERS.perfumes(cat) ||
          TITLE_FALLBACKS.perfumes(title)
        );
      }

      const catMatcher = CATEGORY_MATCHERS[filterKey];
      if (cat) {
        return catMatcher ? catMatcher(cat) : cat.includes(filterKey);
      }

      const titleFallback = TITLE_FALLBACKS[filterKey];
      return titleFallback ? titleFallback(title) : title.includes(filterKey);
    });
  }, [products, selectedCategory]);

  const slide = slides[current];

  return (
    <div className="bg-gray-100 min-h-screen pb-14">
      {/* 1. HERO BANNER SLIDER */}
      <div
        className="relative w-full overflow-hidden select-none"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div
          className={`bg-gradient-to-r ${slide.bgGradient} text-white transition-all duration-500 min-h-[280px] sm:min-h-[340px] lg:min-h-[410px] flex items-center`}
        >
          <div className="max-w-[1440px] mx-auto px-9 sm:px-12 lg:px-14 w-full grid grid-cols-1 md:grid-cols-2 gap-6 items-center py-7 pb-16 sm:pb-24">
            <div className="space-y-2.5 sm:space-y-4 z-10">
              <span className="inline-block bg-orange-500/20 border border-orange-400 text-orange-300 text-[10px] sm:text-xs font-bold px-3 py-1 rounded-full tracking-wider">
                {slide.badge}
              </span>
              <h1 className="text-xl sm:text-4xl lg:text-5xl font-black leading-tight">
                {slide.title}
              </h1>
              <p className="text-xs sm:text-base text-gray-200 max-w-lg">
                {slide.subtitle}
              </p>
              <div className="pt-1">
                <Link
                  to={slide.link}
                  className="inline-block bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs sm:text-sm px-5 sm:px-6 py-2.5 sm:py-3 rounded-md shadow-lg transition"
                >
                  {slide.cta} →
                </Link>
              </div>
            </div>

            <div className="hidden md:flex justify-end">
              <img
                src={slide.image}
                alt={slide.title}
                className="w-80 lg:w-96 h-56 lg:h-64 object-cover rounded-xl shadow-2xl border-2 border-orange-400/40"
              />
            </div>
          </div>

          {/* Slide Dots (Visible on Mobile & Desktop) */}
          <div className="flex items-center gap-2 absolute bottom-12 sm:bottom-24 left-1/2 -translate-x-1/2 z-30">
            {slides.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setCurrent(index)}
                aria-label={`Go to slide ${index + 1}`}
                className={`h-2.5 rounded-full transition-all cursor-pointer ${
                  current === index
                    ? "w-7 bg-orange-500"
                    : "w-2.5 bg-white/60 hover:bg-white/90"
                }`}
              />
            ))}
          </div>

          <div className="absolute bottom-0 inset-x-0 h-16 sm:h-24 bg-gradient-to-t from-gray-100 to-transparent pointer-events-none" />
        </div>

        <button
          type="button"
          onClick={goToPrev}
          aria-label="Previous slide"
          className="z-30 absolute left-2 top-1/2 -translate-y-1/2 sm:top-1/3 bg-black/45 hover:bg-black/70 text-white p-1.5 sm:p-2 rounded-full cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={goToNext}
          aria-label="Next slide"
          className="z-30 absolute right-2 top-1/2 -translate-y-1/2 sm:top-1/3 bg-black/45 hover:bg-black/70 text-white p-1.5 sm:p-2 rounded-full cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* MAIN CONTAINER */}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8">
        {/* 2. OVERLAPPING 4 CATEGORY CARDS */}
        <div className="relative z-20 -mt-9 sm:-mt-20 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {categoriesData.map((cat) => (
            <Link
              key={cat.id}
              to={cat.link}
              className="bg-white p-3.5 sm:p-5 rounded-lg shadow-md hover:shadow-xl transition flex flex-col justify-between group"
            >
              <div>
                <h2 className="text-sm sm:text-lg font-extrabold text-gray-900 group-hover:text-orange-600 transition">
                  {cat.title}
                </h2>
                <span className="inline-block text-[11px] font-semibold text-orange-600 mt-0.5">
                  {cat.tag}
                </span>
              </div>

              <div className="my-3 aspect-[4/3] w-full overflow-hidden rounded-md bg-gray-100">
                <img
                  src={cat.image}
                  alt={cat.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>

              <span className="text-xs font-bold text-orange-600 group-hover:underline">
                See all deals →
              </span>
            </Link>
          ))}
        </div>

        {/* 3. CATEGORY FILTER BAR */}
        <div className="mt-6 bg-white rounded-xl border border-gray-200 shadow-sm p-2 sm:p-4 flex items-center justify-start sm:justify-center flex-nowrap overflow-x-auto gap-1.5 sm:gap-2">
          {categoryFilters.map((cat) => {
            const isActive = selectedCategory === cat.value;
            return (
              <button
                key={cat.value}
                type="button"
                onClick={() => setSelectedCategory(cat.value)}
                className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                  isActive
                    ? "bg-orange-500 text-white shadow-sm"
                    : "bg-gray-100 text-gray-700 hover:bg-orange-50 hover:text-orange-600"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* 4. TODAY'S HOT DEALS */}
        <section className="mt-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg sm:text-2xl font-black text-gray-900">
                {selectedCategory === "All" ? (
                  <>
                    Today&apos;s{" "}
                    <span className="text-orange-600">Hot Deals</span>
                  </>
                ) : (
                  <>
                    <span className="text-orange-600">{selectedCategory}</span>{" "}
                    Collection
                  </>
                )}
              </h2>
              <p className="text-xs sm:text-sm text-gray-500">
                Best prices on smartphones &amp; accessories in Ahmedabad
              </p>
            </div>
            <Link
              to="/shop"
              className="text-xs sm:text-sm font-bold text-orange-600 hover:underline"
            >
              View All →
            </Link>
          </div>

          {loading && products.length === 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-5">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-xl border border-gray-200 p-4 h-72 animate-pulse"
                />
              ))}
            </div>
          ) : filteredProducts.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-5">
              {filteredProducts.map((product, idx) => (
                <ProductCard
                  key={product._id || product.id || idx}
                  product={product}
                  onAddToCart={onAddToCart}
                />
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 px-6 py-12 sm:px-10 text-center">
              <div className="mx-auto max-w-lg">
                <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-full bg-orange-50 text-orange-600">
                  <PackageSearch className="h-6 w-6" />
                </div>

                <h3 className="text-lg sm:text-xl font-bold text-gray-900">
                  {products.length === 0
                    ? "No products available in catalog right now"
                    : "No items found in this category."}
                </h3>

                <p className="mt-1.5 text-sm text-gray-500">
                  {products.length === 0
                    ? "Sync again from the database or add items from the admin panel."
                    : `No live products are listed under "${selectedCategory}" right now. Try another tab or sync the catalog.`}
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  {products.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategory("All")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff9900] hover:bg-[#f08804] px-5 py-2.5 text-sm font-bold text-gray-950 transition cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Show All Products
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => loadLiveProducts({ showSpinner: true })}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 px-4 py-2.5 text-sm font-semibold text-gray-700 transition disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                    />
                    {loading ? "Refreshing..." : "Refresh"}
                  </button>
                </div>

                <div className="mt-6 pt-4 border-t border-gray-100 text-xs text-gray-500 flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5">
                  <span className="font-medium text-gray-400">Try:</span>
                  {categoryFilters.map((cat, i) => (
                    <React.Fragment key={cat.value}>
                      <button
                        type="button"
                        onClick={() => setSelectedCategory(cat.value)}
                        className={`font-medium cursor-pointer transition ${
                          selectedCategory === cat.value
                            ? "text-orange-600 font-bold"
                            : "text-[#007185] hover:text-orange-600 hover:underline"
                        }`}
                      >
                        {cat.label}
                      </button>
                      {i < categoryFilters.length - 1 && (
                        <span className="text-gray-300">&bull;</span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default Home;