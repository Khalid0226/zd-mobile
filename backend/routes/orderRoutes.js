import express from "express";
import {
  createOrder,
  createRazorpayOrder,
  verifyRazorpayPayment,
  getMyOrders,
  getAllOrders,
  updateOrderStatus,
  updateOrderShipping,
} from "../controllers/orderController.js";
import {
  protect,
  adminOnly,
  resolveAuthenticatedUserId,
} from "../middleware/authMiddleware.js";
import User from "../models/User.js";

const router = express.Router();

const attachSessionUserIfPresent = async (req, res, next) => {
  if (req.user) return next();
  const authUserId = resolveAuthenticatedUserId(req);
  if (!authUserId) return next();
  try {
    const user = await User.findById(authUserId).select("-password");
    if (user) {
      req.user = user;
    }
  } catch {
    // Ignore session lookup error and let auth check handle it
  }
  next();
};

const requireAuthenticatedUser = async (req, res, next) => {
  if (req.user) return next();

  // If Bearer token / cookie auth is handled by `protect`, run it cleanly
  if (req.headers?.authorization || req.cookies?.token) {
    return protect(req, res, next);
  }

  return res.status(401).json({
    ok: false,
    message: "Please log in to place an order.",
  });
};

router.post(
  "/razorpay/create-order",
  attachSessionUserIfPresent,
  requireAuthenticatedUser,
  createRazorpayOrder
);
router.post(
  "/razorpay/verify",
  attachSessionUserIfPresent,
  requireAuthenticatedUser,
  verifyRazorpayPayment
);
router.post(
  "/",
  attachSessionUserIfPresent,
  requireAuthenticatedUser,
  createOrder
);
router.get("/my", protect, getMyOrders);
router.get("/", protect, adminOnly, getAllOrders);
router.patch("/:id/status", protect, updateOrderStatus);
router.patch(
  "/:id/shipping",
  attachSessionUserIfPresent,
  requireAuthenticatedUser,
  updateOrderShipping
);

export default router;