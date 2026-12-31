import express from "express";
import { protect } from "../middleware/authMiddleware.js"; // apne auth middleware path se match karein
import {
  getCart,
  mergeCart,
  upsertCartItem,
  removeCartItem,
  clearCart,
} from "../controllers/cartController.js";

const router = express.Router();

router.use(protect);
router.get("/", getCart);
router.post("/merge", mergeCart);
router.put("/item", upsertCartItem);
router.delete("/item", removeCartItem);
router.delete("/", clearCart);

export default router;