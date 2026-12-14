import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Menu,
  LogOut,
  Bell,
  AlertTriangle,
  ShoppingBag,
  CheckCheck,
  RefreshCw,
} from "lucide-react";
import api from "../../../api/axios";
import {
  getStoredProducts,
  getStoredOrders,
} from "../../../utils/storeStorage";

const SEEN_ALERTS_KEY = "zd_admin_seen_alerts_v1";
const STORE_SYNC_EVENT = "zd:store-data-updated";

// Jab tak order "Shipped" (ya Delivered / Cancelled) na ho, tab tak notification badge active rahega
const PRE_SHIPPED_ORDER_STATUSES = new Set([
  "pending",
  "confirmed",
  "out for delivery",
  "out_for_delivery",
  "ready for pickup",
  "ready_for_pickup",
  "processing",
  "in progress",
  "in_progress",
]);

const isPreShippedOrder = (order) => {
  const status = String(order?.status || "confirmed")
    .trim()
    .toLowerCase();
  return PRE_SHIPPED_ORDER_STATUSES.has(status);
};

const readSeenSignature = () => {
  try {
    return sessionStorage.getItem(SEEN_ALERTS_KEY) || "";
  } catch {
    return "";
  }
};

const writeSeenSignature = (sig) => {
  try {
    sessionStorage.setItem(SEEN_ALERTS_KEY, sig);
  } catch {
    // Ignore storage quota errors
  }
};

const AdminNavbar = ({ onToggleSidebar, onLogout }) => {
  const navigate = useNavigate();
  const dropdownRef = useRef(null);

  const [logoError, setLogoError] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [seenSignature, setSeenSignature] = useState(() => readSeenSignature());

  const computeCountsFromLocalStorage = useCallback(() => {
    let lowStock = 0;
    let outOfStock = 0;
    let unshippedOrders = 0;

    try {
      const products = getStoredProducts() || [];
      lowStock = products.filter((p) => {
        const s = Number(p?.stock ?? 0);
        return s > 0 && s <= 3;
      }).length;
      outOfStock = products.filter((p) => Number(p?.stock ?? 0) <= 0).length;
    } catch {
      lowStock = 0;
      outOfStock = 0;
    }

    try {
      const orders = getStoredOrders() || [];
      unshippedOrders = orders.filter(isPreShippedOrder).length;
    } catch {
      unshippedOrders = 0;
    }

    return { lowStock, outOfStock, unshippedOrders };
  }, []);

  const initialCounts = useMemo(
    () => computeCountsFromLocalStorage(),
    [computeCountsFromLocalStorage]
  );

  const [counts, setCounts] = useState(initialCounts);

  const fetchLiveAlerts = useCallback(async ({ showSpinner = false } = {}) => {
    if (showSpinner) setLoadingAlerts(true);
    try {
      const [ordersRes, productsRes] = await Promise.allSettled([
        api.get("/admin/orders", { params: { _t: Date.now() } }),
        api.get("/admin/products", { params: { _t: Date.now() } }),
      ]);

      setCounts((prev) => {
        let nextUnshippedOrders = prev.unshippedOrders;
        let nextLowStock = prev.lowStock;
        let nextOutOfStock = prev.outOfStock;

        if (ordersRes.status === "fulfilled") {
          const rawOrders = ordersRes.value?.data;
          const ordersList = Array.isArray(rawOrders?.orders)
            ? rawOrders.orders
            : Array.isArray(rawOrders)
            ? rawOrders
            : null;

          if (ordersList) {
            nextUnshippedOrders = ordersList.filter(isPreShippedOrder).length;
          }
        }

        if (productsRes.status === "fulfilled") {
          const rawProducts = productsRes.value?.data;
          const productsList = Array.isArray(rawProducts?.products)
            ? rawProducts.products
            : Array.isArray(rawProducts)
            ? rawProducts
            : null;

          if (productsList) {
            nextLowStock = productsList.filter((p) => {
              const s = Number(p?.stock ?? 0);
              return s > 0 && s <= 3;
            }).length;
            nextOutOfStock = productsList.filter(
              (p) => Number(p?.stock ?? 0) <= 0
            ).length;
          }
        }

        return {
          unshippedOrders: nextUnshippedOrders,
          lowStock: nextLowStock,
          outOfStock: nextOutOfStock,
        };
      });
    } catch {
      // Keep existing cached/fallback counts on transient errors
    } finally {
      if (showSpinner) setLoadingAlerts(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveAlerts();

    const handleInstantSync = () => {
      setCounts(computeCountsFromLocalStorage());
      fetchLiveAlerts();
    };

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        fetchLiveAlerts();
      }
    };

    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchLiveAlerts();
      }
    }, 5000);

    window.addEventListener(STORE_SYNC_EVENT, handleInstantSync);
    window.addEventListener("storage", handleInstantSync);
    window.addEventListener("focus", onVisibilityOrFocus);
    document.addEventListener("visibilitychange", onVisibilityOrFocus);

    return () => {
      window.clearInterval(pollInterval);
      window.removeEventListener(STORE_SYNC_EVENT, handleInstantSync);
      window.removeEventListener("storage", handleInstantSync);
      window.removeEventListener("focus", onVisibilityOrFocus);
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
    };
  }, [fetchLiveAlerts, computeCountsFromLocalStorage]);

  useEffect(() => {
    if (!notifOpen) return;
    fetchLiveAlerts();

    const onKeyDown = (e) => {
      if (e.key === "Escape") setNotifOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [notifOpen, fetchLiveAlerts]);

  const stockAlertsCount = counts.lowStock + counts.outOfStock;
  const totalAlerts = counts.unshippedOrders + stockAlertsCount;

  // Unshipped orders ka badge status "Shipped" hone tak hamesha dikhega
  const stockSignature = `${counts.lowStock}:${counts.outOfStock}`;
  const hasUnreadStock = stockAlertsCount > 0 && seenSignature !== stockSignature;
  const showBadge = counts.unshippedOrders > 0 || hasUnreadStock;

  const handleMarkStockRead = () => {
    setSeenSignature(stockSignature);
    writeSeenSignature(stockSignature);
  };

  const handleAdminLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await api.post("/auth/logout");
    } catch {
      // ignore network error and still clear client session state
    } finally {
      if (typeof onLogout === "function") {
        await onLogout();
      }
      setLoggingOut(false);
      navigate("/login", { replace: true });
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-[#131921] text-white border-b border-gray-800 pl-0 pr-3 sm:px-6 h-16 flex items-center justify-between">
      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="hidden sm:inline-flex lg:hidden p-2 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
          aria-label="Toggle sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>

        <Link to="/admin" className="flex items-center gap-2 sm:gap-2.5">
          {!logoError ? (
            <img
              src="/zd-logo.jpeg"
              alt="ZD Mobile & Accessories Logo"
              onError={() => setLogoError(true)}
              className="h-9 sm:h-10 w-auto rounded-md object-contain bg-orange-500"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-orange-500 flex items-center justify-center font-black text-white text-xs shrink-0">
              ZD
            </div>
          )}
          <div>
            <p className="text-sm sm:text-base font-black leading-tight">
              ZD Admin
            </p>
            <p className="text-[11px] text-gray-400 hidden sm:block">
              Gomtipur, Ahmedabad
            </p>
          </div>
        </Link>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5">
        <div ref={dropdownRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            className="relative p-2 rounded-lg bg-white/10 hover:bg-white/20 text-gray-200 hover:text-white transition cursor-pointer"
            aria-label="Notifications"
            aria-expanded={notifOpen}
          >
            <Bell className="w-5 h-5" />
            {showBadge && (
              <span className="-top-1 -right-1 absolute min-w-[18px] h-[18px] px-1 rounded-full bg-orange-500 text-white text-[10px] font-black flex items-center justify-center">
                {totalAlerts > 99 ? "99+" : totalAlerts}
              </span>
            )}
          </button>

          {notifOpen && (
            <>
              <div
                onClick={() => setNotifOpen(false)}
                className="fixed inset-0 z-30"
              />
              <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-16 sm:top-auto mt-2 sm:w-80 bg-white text-gray-900 rounded-xl border border-gray-200 shadow-xl p-3 z-40 space-y-2">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-100">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-gray-500">
                      Store Alerts
                    </span>
                    <span className="text-[11px] font-bold text-orange-600">
                      ({totalAlerts} active)
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => fetchLiveAlerts({ showSpinner: true })}
                      disabled={loadingAlerts}
                      className="p-1 rounded-md text-gray-500 hover:text-orange-600 hover:bg-gray-100 disabled:opacity-50 transition cursor-pointer"
                      title="Refresh alerts"
                      aria-label="Refresh alerts"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          loadingAlerts ? "animate-spin" : ""
                        }`}
                      />
                    </button>

                    {hasUnreadStock && (
                      <button
                        type="button"
                        onClick={handleMarkStockRead}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md cursor-pointer"
                      >
                        <CheckCheck className="w-3 h-3" />
                        Mark stock read
                      </button>
                    )}
                  </div>
                </div>

                <Link
                  to="/admin/orders"
                  onClick={() => setNotifOpen(false)}
                  className="flex items-center justify-between p-2.5 rounded-lg hover:bg-gray-50 transition"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <ShoppingBag className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-gray-900">
                        Unshipped Orders
                      </p>
                      <p className="text-[11px] text-gray-500">
                        Active till status is Shipped
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-black text-amber-600 tabular-nums">
                    {counts.unshippedOrders}
                  </span>
                </Link>

                <Link
                  to="/admin/products"
                  onClick={() => {
                    handleMarkStockRead();
                    setNotifOpen(false);
                  }}
                  className="flex items-center justify-between p-2.5 rounded-lg hover:bg-gray-50 transition"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-gray-900">
                        Stock Alerts (&le;3 / Out)
                      </p>
                      <p className="text-[11px] text-gray-500">
                        {counts.outOfStock > 0
                          ? `${counts.outOfStock} out of stock, ${counts.lowStock} low`
                          : "Items running low"}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-black text-red-600 tabular-nums">
                    {stockAlertsCount}
                  </span>
                </Link>

                {totalAlerts === 0 && (
                  <p className="text-[11px] text-center text-gray-400 py-1">
                    Sab normal hai—koi unshipped order ya stock alert nahi hai.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        {/* Phone view: 3-line menu icon */}
        <button
          type="button"
          onClick={onToggleSidebar}
          className="sm:hidden p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Tablet/Desktop view: Logout button */}
        <button
          type="button"
          onClick={handleAdminLogout}
          disabled={loggingOut}
          className="hidden sm:inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white text-xs sm:text-sm font-bold px-3.5 py-2 rounded-lg transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>{loggingOut ? "Logging out..." : "Logout"}</span>
        </button>
      </div>
    </header>
  );
};

export default AdminNavbar;