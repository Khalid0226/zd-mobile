import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  useLocation,
  Navigate,
} from "react-router-dom";
import api, { setStoredAuthToken } from "./api/axios";
import Navbar from "./components/Navbar";
import Home from "./pages/Home";
import Shop from "./pages/Shop";
import ProductDetail from "./pages/ProductDetail";
import Cart from "./pages/Cart";
import Orders from "./pages/Orders";
import Login from "./pages/auth/Login";
import Account from "./pages/Account";
import Register from "./pages/auth/Register";
import NotFound from "./pages/NotFound";
import Footer from "./components/Footer";

import AdminLayout from "./pages/admin/components/AdminLayout";
import AdminDashboard from "./pages/admin/pages/Dashboard";
import AdminProducts from "./pages/admin/pages/Products";
import AdminAddProduct from "./pages/admin/pages/AddProduct";
import AdminOrders from "./pages/admin/pages/Orders";
import AdminCustomers from "./pages/admin/pages/Customers";

const getItemPrice = (item) =>
  Number(item?.price ?? item?.sellingPrice ?? item?.offerPrice ?? 0) || 0;

const getVariantKeyPart = (item) => {
  const parts = [
    item?.variant || item?.storage || item?.ram || item?.selectedVariant,
    item?.color || item?.colour || item?.selectedColor,
  ]
    .map((v) => (typeof v === "string" ? v.trim().toLowerCase() : ""))
    .filter(Boolean);
  return parts.join("|");
};

const getCartLineKey = (item) => {
  if (item?._lineKey) return String(item._lineKey);
  if (item?.lineKey) return String(item.lineKey);
  const id = String(item?.productId || item?._id || "");
  const variant = getVariantKeyPart(item);
  const price = getItemPrice(item);
  return `${id}__${variant}__${price}`;
};

const clearLegacyCartKeys = (u) => {
  try {
    localStorage.removeItem("zd_cart");
    localStorage.removeItem("zd_cart_guest");
    const uid = String(u?._id || u?.id || "").trim();
    if (uid) {
      localStorage.removeItem(`zd_cart_${uid}`);
    }
  } catch {
    // ignore storage errors
  }
};

const getItemMaxStock = (item) => {
  if (!item || item.stock === undefined || item.stock === null) return null;
  if (String(item.stock).trim() === "") return null;

  const num = Number(item.stock);
  if (!Number.isFinite(num) || num < 0) return null;

  let limit = Math.floor(num);
  const variantLabel = String(
    item?.variant || item?.selectedVariant || item?.storage || ""
  )
    .trim()
    .toLowerCase();

  if (variantLabel && Array.isArray(item?.variants)) {
    const matchedVariant = item.variants.find(
      (v) =>
        v &&
        typeof v === "object" &&
        String(v.label || v.name || "")
          .trim()
          .toLowerCase() === variantLabel
    );
    if (
      matchedVariant &&
      matchedVariant.stock !== undefined &&
      matchedVariant.stock !== null &&
      String(matchedVariant.stock).trim() !== ""
    ) {
      const vNum = Number(matchedVariant.stock);
      if (Number.isFinite(vNum) && vNum >= 0) {
        limit = Math.min(limit, Math.floor(vNum));
      }
    }
  }

  return limit;
};

const mergeCartLists = (primary = [], secondary = []) => {
  const map = new Map();

  const addEntry = (item) => {
    const lineKey = getCartLineKey(item);
    const qty = Math.max(1, Number(item?.qty || 1));
    const maxStock = getItemMaxStock(item);

    if (map.has(lineKey)) {
      const existing = map.get(lineKey);
      const itemMax = getItemMaxStock(existing) ?? maxStock;
      const combined = Number(existing.qty || 1) + qty;
      const capped = itemMax !== null ? Math.min(itemMax, combined) : combined;
      map.set(lineKey, {
        ...existing,
        stock: itemMax !== null ? itemMax : existing.stock,
        _lineKey: lineKey,
        qty: capped,
      });
    } else {
      const initial = maxStock !== null ? Math.min(maxStock, qty) : qty;
      map.set(lineKey, {
        ...item,
        _lineKey: lineKey,
        qty: Math.max(1, initial),
      });
    }
  };

  primary.forEach(addEntry);
  secondary.forEach(addEntry);
  return Array.from(map.values());
};

const normalizeCartItems = (rawItems = []) => {
  if (!Array.isArray(rawItems)) return [];
  return rawItems.map((item) => {
    const lineKey = getCartLineKey(item);
    return {
      ...item,
      productId: String(item?.productId || item?._id || ""),
      _lineKey: lineKey,
      qty: Math.max(1, Number(item?.qty || 1)),
    };
  });
};

const SessionLoadingScreen = () => (
  <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
    <p className="text-xs sm:text-sm font-bold text-gray-600">
      Session verify ho raha hai...
    </p>
  </div>
);

const ProtectedRoute = ({ user, checkingAuth, allowedRoles, children }) => {
  if (checkingAuth && !user) {
    return <SessionLoadingScreen />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const role = String(user.role || "").toLowerCase();
  if (Array.isArray(allowedRoles) && !allowedRoles.includes(role)) {
    return <Navigate to={role === "admin" ? "/admin" : "/account"} replace />;
  }

  return children;
};

const CustomerRoute = ({ user, children }) => {
  const role = String(user?.role || "").toLowerCase();
  if (role === "admin") {
    return <Navigate to="/admin" replace />;
  }

  return children;
};

const GuestRoute = ({ user, checkingAuth, children }) => {
  if (checkingAuth && !user) {
    return <SessionLoadingScreen />;
  }

  if (user) {
    const role = String(user.role || "").toLowerCase();
    return <Navigate to={role === "admin" ? "/admin" : "/"} replace />;
  }

  return children;
};

const AppContent = () => {
  const { pathname } = useLocation();
  const isAdminRoute = pathname.startsWith("/admin");

  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const syncedUserIdRef = useRef("");
  const cartRef = useRef([]);

  const [cart, setCart] = useState([]);
  cartRef.current = cart;

  // Orders hamesha backend API (/orders/my) aur React state se sync honge (localStorage mein nahi)
  const [orders, setOrders] = useState([]);

  const syncMyOrders = useCallback(async () => {
    try {
      const { data } = await api.get("/orders/my");
      const list = Array.isArray(data?.orders)
        ? data.orders
        : Array.isArray(data?.data)
        ? data.data
        : null;
      if (Array.isArray(list)) {
        setOrders(list);
      }
    } catch {
      // Keep existing state orders if endpoint fails
    }
  }, []);

  const persistCartToServer = useCallback(async (action, payload, currentUser) => {
    const uid = String(currentUser?._id || currentUser?.id || "").trim();
    if (!uid) return null;

    try {
      if (action === "clear") {
        const { data } = await api.delete("/cart");
        return normalizeCartItems(data?.items || data?.cart?.items || []);
      }
      if (action === "remove") {
        const { data } = await api.delete("/cart/item", { data: payload });
        return normalizeCartItems(data?.items || data?.cart?.items || []);
      }
      const { data } = await api.put("/cart/item", payload);
      return normalizeCartItems(data?.items || data?.cart?.items || []);
    } catch {
      return null;
    }
  }, []);

  const syncServerCart = useCallback(
    async (currentUser, pendingItems = []) => {
      const uid = String(currentUser?._id || currentUser?.id || "").trim();
      if (!uid) return [];

      clearLegacyCartKeys(currentUser);
      const localPending = Array.isArray(pendingItems) ? pendingItems : [];

      try {
        let serverItems = [];
        if (localPending.length > 0) {
          const { data } = await api.post("/cart/merge", {
            items: localPending,
          });
          serverItems = normalizeCartItems(
            data?.items || data?.cart?.items || []
          );
        } else {
          const { data } = await api.get("/cart");
          serverItems = normalizeCartItems(
            data?.items || data?.cart?.items || []
          );
        }

        setCart(serverItems);
        return serverItems;
      } catch {
        setCart(localPending);
        return localPending;
      }
    },
    []
  );

  const restoreSessionUser = useCallback(async (isInitial = false) => {
    if (isInitial) {
      setCheckingAuth(true);
    }
    try {
      const { data } = await api.get("/auth/me");
      if (data?.token) {
        setStoredAuthToken(data.token);
      }
      if (data?.ok && data?.user) {
        setUser(data.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    restoreSessionUser(true);
  }, [restoreSessionUser]);

  // User login/session restore hone par server cart load + merge karo
  useEffect(() => {
    if (checkingAuth) return;

    const uid = String(user?._id || user?.id || "").trim();
    if (uid) {
      if (syncedUserIdRef.current !== uid) {
        syncedUserIdRef.current = uid;
        syncServerCart(user, cartRef.current);
      }
    } else {
      syncedUserIdRef.current = "";
      clearLegacyCartKeys(null);
      setCart([]);
    }
  }, [user, checkingAuth, syncServerCart]);

  useEffect(() => {
    const role = String(user?.role || "").toLowerCase();
    if (user?._id && role !== "admin") {
      syncMyOrders();
    } else if (!user?._id) {
      setOrders([]);
    }
  }, [user?._id, user?.role, syncMyOrders]);

  const handleAddToCart = (product, qty = 1) => {
    const addQty = Math.max(1, Number(qty) || 1);
    const lineKey = getCartLineKey(product);
    const maxStock = getItemMaxStock(product);

    if (maxStock !== null && maxStock <= 0) {
      return;
    }

    let itemToSync = null;

    setCart((prev) => {
      const exists = prev.some((item) => getCartLineKey(item) === lineKey);
      if (exists) {
        return prev.map((item) => {
          if (getCartLineKey(item) !== lineKey) return item;
          const itemMax = getItemMaxStock(item) ?? maxStock;
          const combinedQty = Number(item.qty || 1) + addQty;
          const cappedQty =
            itemMax !== null ? Math.min(itemMax, combinedQty) : combinedQty;
          const updated = {
            ...item,
            productId: String(
              item?.productId || item?._id || product?._id || ""
            ),
            stock: itemMax !== null ? itemMax : item.stock,
            _lineKey: lineKey,
            qty: cappedQty,
          };
          itemToSync = updated;
          return updated;
        });
      }

      const initialQty =
        maxStock !== null ? Math.min(maxStock, addQty) : addQty;
      const created = {
        ...product,
        productId: String(product?.productId || product?._id || ""),
        _lineKey: lineKey,
        qty: Math.max(1, initialQty),
      };
      itemToSync = created;
      return [...prev, created];
    });

    if (itemToSync && (user?._id || user?.id)) {
      persistCartToServer(
        "upsert",
        { lineKey, item: itemToSync, qty: itemToSync.qty },
        user
      ).then((serverItems) => {
        if (Array.isArray(serverItems)) {
          setCart(serverItems);
        }
      });
    }
  };

  const handleUpdateQty = (targetKey, nextQty) => {
    if (nextQty <= 0) {
      setCart((prev) =>
        prev.filter(
          (item) => getCartLineKey(item) !== targetKey && item._id !== targetKey
        )
      );
      if (user?._id || user?.id) {
        persistCartToServer("remove", { lineKey: targetKey }, user).then(
          (serverItems) => {
            if (Array.isArray(serverItems)) {
              setCart(serverItems);
            }
          }
        );
      }
      return;
    }

    let updatedItem = null;
    setCart((prev) =>
      prev.map((item) => {
        const lineKey = getCartLineKey(item);
        if (lineKey !== targetKey && item._id !== targetKey) {
          return item;
        }
        const maxStock = getItemMaxStock(item);
        const safeQty =
          maxStock !== null && maxStock > 0
            ? Math.min(maxStock, Math.max(1, nextQty))
            : Math.max(1, nextQty);
        updatedItem = { ...item, _lineKey: lineKey, qty: safeQty };
        return updatedItem;
      })
    );

    if (user?._id || user?.id) {
      persistCartToServer(
        "upsert",
        {
          lineKey: updatedItem?._lineKey || targetKey,
          item: updatedItem,
          qty: updatedItem?.qty ?? nextQty,
        },
        user
      ).then((serverItems) => {
        if (Array.isArray(serverItems)) {
          setCart(serverItems);
        }
      });
    }
  };

  const handleRemoveItem = (targetKey) => {
    setCart((prev) =>
      prev.filter(
        (item) => getCartLineKey(item) !== targetKey && item._id !== targetKey
      )
    );
    if (user?._id || user?.id) {
      persistCartToServer("remove", { lineKey: targetKey }, user).then(
        (serverItems) => {
          if (Array.isArray(serverItems)) {
            setCart(serverItems);
          }
        }
      );
    }
  };

  const handleClearCart = () => {
    setCart([]);
    clearLegacyCartKeys(user);
    if (user?._id || user?.id) {
      persistCartToServer("clear", {}, user);
    }
  };

  const handlePlaceOrder = (newOrder) => {
    if (newOrder) {
      setOrders((prev) => [newOrder, ...prev]);
    }
    syncMyOrders();
  };

  const handleReorder = (items = []) => {
    items.forEach((item) => {
      handleAddToCart(item, item.qty || 1);
    });
  };

  const handleAuthSuccess = (userData) => {
    const uid = String(userData?._id || userData?.id || "").trim();
    clearLegacyCartKeys(userData);
    if (uid) {
      const merged = mergeCartLists([], cartRef.current);
      setCart(merged);
      syncedUserIdRef.current = uid;
      syncServerCart(userData, merged);
    }
    setUser(userData || null);
    setCheckingAuth(false);
  };

  const handleLogout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // ignore logout network errors and clear client state
    } finally {
      clearLegacyCartKeys(user);
      syncedUserIdRef.current = "";
      setStoredAuthToken("");
      setUser(null);
      setOrders([]);
      setCart([]);
      try {
        localStorage.removeItem("zd_orders");
      } catch {
        // ignore
      }
      setCheckingAuth(false);
    }
  };

  const totalCartItems = cart.reduce(
    (acc, item) => acc + Number(item.qty || 1),
    0
  );
  const isAdminUser = String(user?.role || "").toLowerCase() === "admin";

  if (isAdminRoute) {
    return (
      <ProtectedRoute
        user={user}
        checkingAuth={checkingAuth}
        allowedRoles={["admin"]}
      >
        <Routes>
          <Route
            path="/admin"
            element={<AdminLayout user={user} onLogout={handleLogout} />}
          >
            <Route index element={<AdminDashboard />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="products/add" element={<AdminAddProduct />} />
            <Route path="products/edit/:id" element={<AdminAddProduct />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="customers" element={<AdminCustomers />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </ProtectedRoute>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      {!isAdminUser && <Navbar cartCount={totalCartItems} user={user} />}
      <main className="flex-1">
        <Routes>
          <Route
            path="/"
            element={
              <CustomerRoute user={user}>
                <Home onAddToCart={handleAddToCart} />
              </CustomerRoute>
            }
          />
          <Route
            path="/shop"
            element={
              <CustomerRoute user={user}>
                <Shop onAddToCart={handleAddToCart} />
              </CustomerRoute>
            }
          />
          <Route
            path="/product/:id"
            element={
              <CustomerRoute user={user}>
                <ProductDetail onAddToCart={handleAddToCart} />
              </CustomerRoute>
            }
          />
          <Route
            path="/cart"
            element={
              <CustomerRoute user={user}>
                <Cart
                  cart={cart}
                  user={user}
                  onAddToCart={handleAddToCart}
                  onUpdateQty={handleUpdateQty}
                  onRemoveItem={handleRemoveItem}
                  onClearCart={handleClearCart}
                  onPlaceOrder={handlePlaceOrder}
                />
              </CustomerRoute>
            }
          />
          <Route
            path="/orders"
            element={
              <ProtectedRoute
                user={user}
                checkingAuth={checkingAuth}
                allowedRoles={["customer"]}
              >
                <Orders
                  orders={orders}
                  user={user}
                  onReorder={handleReorder}
                  onRefreshOrders={syncMyOrders}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/login"
            element={
              <GuestRoute user={user} checkingAuth={checkingAuth}>
                <Login
                  user={user}
                  onAuthSuccess={handleAuthSuccess}
                  onLogout={handleLogout}
                />
              </GuestRoute>
            }
          />
          <Route
            path="/account"
            element={
              <ProtectedRoute
                user={user}
                checkingAuth={checkingAuth}
                allowedRoles={["customer"]}
              >
                <Account
                  user={user}
                  orders={orders}
                  cartCount={totalCartItems}
                  onAuthSuccess={handleAuthSuccess}
                  onLogout={handleLogout}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/register"
            element={
              <GuestRoute user={user} checkingAuth={checkingAuth}>
                <Register onAuthSuccess={handleAuthSuccess} />
              </GuestRoute>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      {!isAdminUser && <Footer />}
    </div>
  );
};

function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  );
}

export default App;