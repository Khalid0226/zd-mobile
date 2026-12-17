import crypto from "crypto";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { sendOtpEmail } from "../utils/sendOtpEmail.js";
import {
  signAuthToken,
  resolveAuthenticatedUserId,
} from "../middleware/authMiddleware.js";

const DEFAULT_ADDRESS = "Gomtipur, Ahmedabad, Gujarat";
const DEFAULT_PINCODE = "380021";
const OTP_EXPIRY_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

const isAdminUser = (user) =>
  String(user?.role || "").trim().toLowerCase() === "admin";

const normalizePincode = (rawPin, fallback = DEFAULT_PINCODE) => {
  if (rawPin === undefined || rawPin === null) return fallback;
  return String(rawPin).replace(/\D/g, "").slice(0, 6);
};

const hashOtp = (otp) =>
  crypto.createHash("sha256").update(String(otp)).digest("hex");

const generateSixDigitOtp = () => String(crypto.randomInt(100000, 1000000));

const clearResetOtpFields = (user) => {
  user.resetOtpHash = null;
  user.resetOtpExpires = null;
  user.resetOtpAttempts = 0;
};

const sanitizeUser = (user) => ({
  _id: user._id,
  name: user.name,
  phone: user.phone,
  email: user.email || "",
  address: user.address || DEFAULT_ADDRESS,
  pincode: user.pincode || DEFAULT_PINCODE,
  role: user.role,
  createdAt: user.createdAt,
});

const regenerateSession = (req) =>
  new Promise((resolve, reject) => {
    if (!req.session || typeof req.session.regenerate !== "function") {
      return resolve();
    }
    req.session.regenerate((err) => {
      if (err) return reject(err);
      return resolve();
    });
  });

const saveSession = (req) =>
  new Promise((resolve, reject) => {
    if (!req.session || typeof req.session.save !== "function") {
      return resolve();
    }
    req.session.save((err) => {
      if (err) return reject(err);
      return resolve();
    });
  });

// POST /api/auth/register
export const registerUser = async (req, res) => {
  try {
    const { name, phone, email, address, cityArea, pincode, password } =
      req.body || {};

    const cleanName = String(name ?? "").trim();
    const cleanPhone = String(phone ?? "").trim();
    const cleanEmail = String(email ?? "")
      .trim()
      .toLowerCase();
    const cleanAddress =
      String(address ?? cityArea ?? "").trim() || DEFAULT_ADDRESS;
    const cleanPincode =
      pincode !== undefined ? normalizePincode(pincode, "") : DEFAULT_PINCODE;
    const cleanPassword = String(password ?? "");

    if (!cleanName || !cleanPhone || !cleanPassword) {
      return res.status(400).json({
        ok: false,
        message: "Full name, mobile number aur password zaroori hai.",
      });
    }

    if (cleanPassword.length < 6) {
      return res.status(400).json({
        ok: false,
        message: "Password kam se kam 6 characters ka hona chahiye.",
      });
    }

    if (cleanPincode && !/^\d{6}$/.test(cleanPincode)) {
      return res.status(400).json({
        ok: false,
        message: "Pincode 6 digits ka hona chahiye (e.g. 380021).",
      });
    }

    const duplicateQuery = cleanEmail
      ? { $or: [{ phone: cleanPhone }, { email: cleanEmail }] }
      : { phone: cleanPhone };

    const existingUser = await User.findOne(duplicateQuery);
    if (existingUser) {
      return res.status(409).json({
        ok: false,
        message: "Is mobile number ya email se account pehle se मौजूद hai.",
      });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(cleanPassword, salt);

    // Public signup always forces role: "customer"
    const user = await User.create({
      name: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      address: cleanAddress,
      pincode: cleanPincode || DEFAULT_PINCODE,
      password: hashedPassword,
      role: "customer",
    });

    await regenerateSession(req);
    const safeUser = sanitizeUser(user);
    req.session.userId = String(user._id);
    req.session.role = safeUser.role;
    req.session.user = safeUser;
    await saveSession(req);

    const token = signAuthToken(user._id);

    return res.status(201).json({
      ok: true,
      message: "Account created successfully",
      user: safeUser,
      token,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        ok: false,
        message: "Is mobile number ya email se account pehle se मौजूद hai.",
      });
    }
    return res.status(500).json({
      ok: false,
      message: error.message || "Registration failed",
    });
  }
};

// POST /api/auth/login
export const loginUser = async (req, res) => {
  try {
    const { identifier, email, phone, password } = req.body || {};
    const loginId = String(identifier ?? email ?? phone ?? "").trim();
    const cleanPassword = String(password ?? "");

    if (!loginId || !cleanPassword) {
      return res.status(400).json({
        ok: false,
        message: "Mobile / Email aur password daalo.",
      });
    }

    const query = loginId.includes("@")
      ? { email: loginId.toLowerCase() }
      : { phone: loginId };

    const user = await User.findOne(query);
    if (!user) {
      return res.status(401).json({
        ok: false,
        message: "Invalid mobile/email ya password.",
      });
    }

    if (user.isActive === false || user.isBlocked === true) {
      return res.status(403).json({
        ok: false,
        message: "Account disabled ya blocked hai.",
      });
    }

    const isMatch = await bcrypt.compare(cleanPassword, user.password);
    if (!isMatch) {
      return res.status(401).json({
        ok: false,
        message: "Invalid mobile/email ya password.",
      });
    }

    await regenerateSession(req);
    const safeUser = sanitizeUser(user);
    req.session.userId = String(user._id);
    req.session.role = safeUser.role;
    req.session.user = safeUser;
    await saveSession(req);

    const token = signAuthToken(user._id);

    return res.status(200).json({
      ok: true,
      message: "Login successful",
      user: safeUser,
      token,
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      message: error.message || "Login failed",
    });
  }
};

// POST /api/auth/forgot-password
export const forgotPassword = async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email ?? "")
      .trim()
      .toLowerCase();

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({
        ok: false,
        message: "Kripya ek valid email address daalein.",
      });
    }

    const user = await User.findOne({ email: cleanEmail });
    if (!user) {
      return res.status(404).json({
        ok: false,
        message: "Is email se koi account registered nahi mila.",
      });
    }

    if (isAdminUser(user)) {
      return res.status(403).json({
        ok: false,
        message: "Admin account ke liye Forgot Password allowed nahi hai.",
      });
    }

    if (user.isActive === false || user.isBlocked === true) {
      return res.status(403).json({
        ok: false,
        message: "Account disabled ya blocked hai.",
      });
    }

    const otp = generateSixDigitOtp();
    user.resetOtpHash = hashOtp(otp);
    user.resetOtpExpires = new Date(Date.now() + OTP_EXPIRY_MS);
    user.resetOtpAttempts = 0;
    await user.save();

    try {
      await sendOtpEmail({
        toEmail: user.email,
        toName: user.name,
        otp,
      });
    } catch (mailError) {
      clearResetOtpFields(user);
      await user.save();
      throw mailError;
    }

    return res.status(200).json({
      ok: true,
      message: "Aapke email par 6-digit OTP bhej diya gaya hai (10 min valid).",
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      message: error.message || "OTP bhejne mein problem aayi.",
    });
  }
};

// POST /api/auth/verify-reset-otp
export const verifyResetOtp = async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email ?? "")
      .trim()
      .toLowerCase();
    const cleanOtp = String(req.body?.otp ?? "").trim();

    if (!cleanEmail || !/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({
        ok: false,
        message: "Valid email aur 6-digit OTP daalein.",
      });
    }

    const user = await User.findOne({ email: cleanEmail });
    if (!user) {
      return res.status(400).json({
        ok: false,
        message: "Invalid ya expired OTP. Kripya naya OTP request karein.",
      });
    }

    if (isAdminUser(user)) {
      return res.status(403).json({
        ok: false,
        message: "Admin account ke liye Forgot Password allowed nahi hai.",
      });
    }

    if (!user.resetOtpHash || !user.resetOtpExpires) {
      return res.status(400).json({
        ok: false,
        message: "Invalid ya expired OTP. Kripya naya OTP request karein.",
      });
    }

    if (Date.now() > new Date(user.resetOtpExpires).getTime()) {
      clearResetOtpFields(user);
      await user.save();
      return res.status(400).json({
        ok: false,
        message: "OTP expire ho chuka hai. Kripya naya OTP mangwayein.",
      });
    }

    if (Number(user.resetOtpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({
        ok: false,
        message:
          "Zyada galat OTP attempts ho gaye hain. Kripya naya OTP mangwayein.",
      });
    }

    if (user.resetOtpHash !== hashOtp(cleanOtp)) {
      user.resetOtpAttempts = Number(user.resetOtpAttempts || 0) + 1;
      await user.save();
      return res.status(400).json({
        ok: false,
        message: "Galat OTP. Kripya dobara check karein.",
      });
    }

    return res.status(200).json({
      ok: true,
      message: "OTP verify ho gaya. Ab naya password set karein.",
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      message: error.message || "OTP verification failed.",
    });
  }
};

// POST /api/auth/reset-password
export const resetPassword = async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email ?? "")
      .trim()
      .toLowerCase();
    const cleanOtp = String(req.body?.otp ?? "").trim();
    const newPassword = String(req.body?.newPassword ?? req.body?.password ?? "");

    if (!cleanEmail || !/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({
        ok: false,
        message: "Valid email aur 6-digit OTP zaroori hai.",
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        ok: false,
        message: "Naya password kam se kam 6 characters ka hona chahiye.",
      });
    }

    const user = await User.findOne({ email: cleanEmail });
    if (!user) {
      return res.status(400).json({
        ok: false,
        message: "Invalid ya expired OTP. Kripya naya OTP request karein.",
      });
    }

    if (isAdminUser(user)) {
      return res.status(403).json({
        ok: false,
        message: "Admin account ke liye Forgot Password allowed nahi hai.",
      });
    }

    if (!user.resetOtpHash || !user.resetOtpExpires) {
      return res.status(400).json({
        ok: false,
        message: "Invalid ya expired OTP. Kripya naya OTP request karein.",
      });
    }

    if (Date.now() > new Date(user.resetOtpExpires).getTime()) {
      clearResetOtpFields(user);
      await user.save();
      return res.status(400).json({
        ok: false,
        message: "OTP expire ho chuka hai. Kripya naya OTP mangwayein.",
      });
    }

    if (Number(user.resetOtpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({
        ok: false,
        message:
          "Zyada galat OTP attempts ho gaye hain. Kripya naya OTP mangwayein.",
      });
    }

    if (user.resetOtpHash !== hashOtp(cleanOtp)) {
      user.resetOtpAttempts = Number(user.resetOtpAttempts || 0) + 1;
      await user.save();
      return res.status(400).json({
        ok: false,
        message: "Galat OTP. Kripya dobara check karein.",
      });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    clearResetOtpFields(user);
    await user.save();

    return res.status(200).json({
      ok: true,
      message: "Password successfully reset ho gaya. Ab aap login kar sakte hain.",
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      message: error.message || "Password reset failed.",
    });
  }
};

// GET /api/auth/me
export const getMe = async (req, res) => {
  try {
    const resolvedUserId = resolveAuthenticatedUserId(req);
    if (!resolvedUserId) {
      return res.status(200).json({
        ok: true,
        user: null,
      });
    }

    const user = await User.findById(resolvedUserId).select("-password");
    if (!user || user.isActive === false || user.isBlocked === true) {
      if (req.session) {
        req.session.userId = null;
        req.session.role = null;
        req.session.user = null;
        await saveSession(req);
      }
      return res.status(200).json({
        ok: true,
        user: null,
      });
    }

    const safeUser = sanitizeUser(user);
    if (req.session) {
      req.session.userId = String(user._id);
      req.session.role = safeUser.role;
      req.session.user = safeUser;
      await saveSession(req);
    }

    return res.status(200).json({
      ok: true,
      user: safeUser,
      token: signAuthToken(user._id),
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      message: error.message || "Failed to fetch session user",
    });
  }
};

// PUT /api/auth/profile
export const updateProfile = async (req, res) => {
  try {
    const { name, phone, email, address, pincode } = req.body || {};

    const cleanName = String(name ?? req.user.name).trim();
    const cleanPhone = String(phone ?? req.user.phone).trim();
    const cleanEmail =
      email !== undefined
        ? String(email).trim().toLowerCase()
        : req.user.email || "";
    const cleanAddress =
      String(address ?? req.user.address).trim() ||
      req.user.address ||
      DEFAULT_ADDRESS;
    const cleanPincode =
      pincode !== undefined
        ? normalizePincode(pincode, "")
        : req.user.pincode || DEFAULT_PINCODE;

    if (!cleanName || !cleanPhone) {
      return res.status(400).json({
        ok: false,
        message: "Full name aur mobile number zaroori hai.",
      });
    }

    if (cleanPincode && !/^\d{6}$/.test(cleanPincode)) {
      return res.status(400).json({
        ok: false,
        message: "Pincode 6 digits ka hona chahiye (e.g. 380021).",
      });
    }

    const conflictUser = await User.findOne({
      _id: { $ne: req.user._id },
      ...(cleanEmail
        ? { $or: [{ phone: cleanPhone }, { email: cleanEmail }] }
        : { phone: cleanPhone }),
    });

    if (conflictUser) {
      return res.status(409).json({
        ok: false,
        message: "Yeh mobile number ya email kisi aur account mein registered hai.",
      });
    }

    const updateFields = {
      name: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      address: cleanAddress,
    };
    if (pincode !== undefined) {
      updateFields.pincode = cleanPincode;
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updateFields },
      { new: true, runValidators: true }
    ).select("-password");

    if (!updatedUser) {
      return res.status(404).json({
        ok: false,
        message: "User not found",
      });
    }

    const safeUser = sanitizeUser(updatedUser);
    req.session.role = safeUser.role;
    req.session.user = safeUser;
    await saveSession(req);

    return res.status(200).json({
      ok: true,
      message: "Profile updated successfully",
      user: safeUser,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        ok: false,
        message: "Yeh mobile number ya email kisi aur account mein registered hai.",
      });
    }
    return res.status(500).json({
      ok: false,
      message: error.message || "Profile update failed",
    });
  }
};

// POST /api/auth/logout
export const logoutUser = (req, res) => {
  const isProd = process.env.NODE_ENV === "production";
  const cookieOptions = {
    path: "/",
    httpOnly: true,
    sameSite: isProd ? "none" : "lax",
    secure: isProd,
  };

  if (!req.session) {
    res.clearCookie("zd.sid", cookieOptions);
    return res.status(200).json({
      ok: true,
      message: "Logged out successfully",
    });
  }

  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({
        ok: false,
        message: "Logout failed",
      });
    }
    res.clearCookie("zd.sid", cookieOptions);
    return res.status(200).json({
      ok: true,
      message: "Logged out successfully",
    });
  });
};