import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Mail,
  Lock,
  ShieldCheck,
  KeyRound,
  ArrowLeft,
  CheckCircle2,
} from "lucide-react";
import api, { setStoredAuthToken } from "../../api/axios";

const getRedirectPath = (userData) => {
  const role = String(userData?.role || "").trim().toLowerCase();
  return role === "admin" ? "/admin" : "/";
};

const Login = ({ user, onAuthSuccess }) => {
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);

  // Forgot Password states: "email" | "reset"
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotStep, setForgotStep] = useState("email");
  const [resetEmail, setResetEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [forgotError, setForgotError] = useState("");
  const [forgotSuccess, setForgotSuccess] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(getRedirectPath(user), { replace: true });
    }
  }, [user, navigate]);

  const openForgotPassword = () => {
    setErrorMsg("");
    setForgotError("");
    setForgotSuccess("");
    setForgotStep("email");
    setOtp("");
    setNewPassword("");
    setConfirmPassword("");
    const typedId = identifier.trim();
    if (typedId.includes("@")) {
      setResetEmail(typedId.toLowerCase());
    }
    setForgotMode(true);
  };

  const backToLogin = () => {
    setForgotMode(false);
    setForgotStep("email");
    setForgotError("");
    setForgotSuccess("");
    setOtp("");
    setNewPassword("");
    setConfirmPassword("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    if (!identifier.trim() || !password.trim()) {
      setErrorMsg("Please enter your mobile number or email and password.");
      return;
    }

    try {
      setLoading(true);
      const { data } = await api.post("/auth/login", {
        identifier: identifier.trim(),
        password,
      });

      if (data?.token) {
        setStoredAuthToken(data.token);
      }

      const loggedInUser = data?.user || null;
      if (onAuthSuccess) onAuthSuccess(loggedInUser);
      navigate(getRedirectPath(loggedInUser), { replace: true });
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message || "Invalid mobile number, email, or password."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetOtp = async (e) => {
    e.preventDefault();
    setForgotError("");
    setForgotSuccess("");

    const cleanEmail = resetEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setForgotError("Please enter a valid email address.");
      return;
    }

    try {
      setForgotLoading(true);
      const { data } = await api.post("/auth/forgot-password", {
        email: cleanEmail,
      });
      setResetEmail(cleanEmail);
      setForgotStep("reset");
      setForgotSuccess(
        data?.message ||
          "A 6-digit OTP has been sent to your email (valid for 10 minutes)."
      );
    } catch (err) {
      setForgotError(
        err.response?.data?.message || "Failed to send OTP. Please try again."
      );
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setForgotError("");
    setForgotSuccess("");

    const cleanEmail = resetEmail.trim().toLowerCase();
    const cleanOtp = otp.trim();

    if (!cleanEmail || !/^\d{6}$/.test(cleanOtp)) {
      setForgotError("Please enter a valid 6-digit OTP.");
      return;
    }

    if (newPassword.length < 6) {
      setForgotError("New password must be at least 6 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setForgotError("New password and confirm password do not match.");
      return;
    }

    try {
      setForgotLoading(true);
      const { data } = await api.post("/auth/reset-password", {
        email: cleanEmail,
        otp: cleanOtp,
        newPassword,
      });

      const successText =
        data?.message ||
        "Password reset successfully. You can now sign in.";

      setIdentifier(cleanEmail);
      setPassword("");
      setForgotMode(false);
      setForgotStep("email");
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setForgotSuccess(successText);
    } catch (err) {
      setForgotError(
        err.response?.data?.message || "Unable to reset password."
      );
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="bg-gray-100 min-h-[78vh] py-8 sm:py-10 px-4">
      <div className="max-w-md mx-auto bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="bg-gray-900 text-white px-6 py-5 text-center space-y-2">
          <img
            src="/zd-logo.jpeg"
            alt="ZD Mobile® & Accessories"
            className="h-12 w-auto mx-auto rounded-lg object-contain bg-orange-500"
          />
          <h1 className="text-xl font-black tracking-tight">
            {forgotMode ? "Reset Your Password" : "Sign In to Your Account"}
          </h1>
          <p className="text-xs text-gray-400">
            {forgotMode
              ? "Verify the email OTP to set a new password"
              : "Manage your Gomtipur pickup and Ahmedabad delivery orders"}
          </p>
        </div>

        {!forgotMode ? (
          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-3.5">
            {forgotSuccess && (
              <div className="flex items-start gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{forgotSuccess}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Mobile Number or Email *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter mobile or email"
                  autoComplete="username"
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-xl focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-gray-700">
                  Password *
                </label>
                <button
                  type="button"
                  onClick={openForgotPassword}
                  className="text-[11px] font-bold text-orange-600 hover:underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-xl focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold py-2.5 rounded-xl shadow-xs transition cursor-pointer"
            >
              {loading ? "Signing In..." : "Sign In"}
            </button>

            <p className="text-center text-xs text-gray-500 pt-1">
              New to ZD Mobile®?{" "}
              <Link
                to="/register"
                className="text-orange-600 font-bold hover:underline"
              >
                Create an account
              </Link>
            </p>

            <div className="mt-4 pt-3.5 border-t border-gray-100 flex items-center justify-center gap-1.5 text-[11px] text-gray-500">
              <ShieldCheck className="w-4 h-4 text-orange-600 shrink-0" />
              <span>ZD Mobile® &amp; Accessories • Gomtipur, Ahmedabad</span>
            </div>
          </form>
        ) : (
          <div className="p-5 sm:p-6 space-y-3.5">
            {forgotSuccess && (
              <div className="flex items-start gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{forgotSuccess}</span>
              </div>
            )}

            {forgotStep === "email" ? (
              <form onSubmit={handleSendResetOtp} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Registered Email Address *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={resetEmail}
                      onChange={(e) => {
                        setResetEmail(e.target.value);
                        setForgotError("");
                      }}
                      placeholder="Enter registered email"
                      autoComplete="email"
                      className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-xl focus:outline-none focus:border-orange-500"
                    />
                  </div>
                </div>

                {forgotError && (
                  <p className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                    {forgotError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="w-full bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold py-2.5 rounded-xl shadow-xs transition cursor-pointer"
                >
                  {forgotLoading ? "Sending OTP..." : "Send OTP"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-3.5">
                <div className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs">
                  <span className="text-gray-700 font-semibold truncate">
                    {resetEmail}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotStep("email");
                      setForgotError("");
                      setForgotSuccess("");
                    }}
                    className="text-orange-600 font-bold hover:underline shrink-0 ml-2 cursor-pointer"
                  >
                    Change
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    6-Digit OTP *
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => {
                        setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                        setForgotError("");
                      }}
                      placeholder="Enter 6-digit OTP"
                      className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm tracking-widest font-bold border border-gray-300 rounded-xl focus:outline-none focus:border-orange-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    New Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        setForgotError("");
                      }}
                      placeholder="At least 6 characters"
                      autoComplete="new-password"
                      className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-xl focus:outline-none focus:border-orange-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Confirm New Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        setForgotError("");
                      }}
                      placeholder="Re-enter new password"
                      autoComplete="new-password"
                      className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-xl focus:outline-none focus:border-orange-500"
                    />
                  </div>
                </div>

                {forgotError && (
                  <p className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                    {forgotError}
                  </p>
                )}

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleSendResetOtp}
                    disabled={forgotLoading}
                    className="px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-60 text-xs font-bold text-gray-700 transition cursor-pointer shrink-0"
                  >
                    Resend OTP
                  </button>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="flex-1 bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold py-2.5 rounded-xl shadow-xs transition cursor-pointer"
                  >
                    {forgotLoading ? "Resetting..." : "Reset Password"}
                  </button>
                </div>
              </form>
            )}

            <button
              type="button"
              onClick={backToLogin}
              className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-bold text-gray-600 hover:text-gray-900 pt-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign In</span>
            </button>

            <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-center gap-1.5 text-[11px] text-gray-500">
              <ShieldCheck className="w-4 h-4 text-orange-600 shrink-0" />
              <span>ZD Mobile® &amp; Accessories • Gomtipur, Ahmedabad</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Login;