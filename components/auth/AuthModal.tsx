"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  ChevronLeft,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Lock,
  Building2,
  UserCheck,
  Smartphone,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { UserRole } from "@/types/domain";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultRole?: UserRole;
  onSuccess?: () => void;
  onSignUpClick?: () => void;
}

const ROLE_OPTIONS: { role: UserRole; label: string; icon: React.FC<{ className?: string }> }[] = [
  { role: UserRole.PHARMACY_OWNER, label: "Store", icon: Building2 },
  { role: UserRole.RETAIL_PHARMACY, label: "Person", icon: UserCheck },
  { role: UserRole.SALES_REP, label: "MPO", icon: Smartphone },
];

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  defaultRole = UserRole.PHARMACY_OWNER,
  onSuccess,
  onSignUpClick,
}) => {
  const { sendOtp, loginWithOtp, loginWithPassword } = useAuth();

  const [step, setStep] = useState<"signin" | "otp">("signin");
  const [otpTarget, setOtpTarget] = useState<"phone" | "email">("phone");
  const [otpRequested, setOtpRequested] = useState(false);

  const [phone, setPhone] = useState("01711409821");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [selectedRole, setSelectedRole] = useState<UserRole>(defaultRole);
  const [otpDigits, setOtpDigits] = useState(["", "", "", "", "", ""]);
  const [cooldown, setCooldown] = useState(60);
  const [canResend, setCanResend] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isLocked, setIsLocked] = useState(false);

  const otpInputsRef = useRef<(HTMLInputElement | null)[]>([]);

  // Timer countdown for resend
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (step === "otp" && otpRequested && cooldown > 0) {
      interval = setInterval(() => {
        setCooldown((prev) => {
          if (prev <= 1) {
            setCanResend(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [step, otpRequested, cooldown]);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setStep("signin");
      setOtpRequested(false);
      setError(null);
      setInfoMessage(null);
      setIsSuccess(false);
      setOtpDigits(["", "", "", "", "", ""]);
      setCooldown(60);
      setCanResend(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleRequestOtp = async () => {
    setError(null);
    setIsLoading(true);
    const target = otpTarget === "phone" ? phone : email;
    const res = await sendOtp(target, otpTarget);
    setIsLoading(false);

    if (res.isLocked) {
      setIsLocked(true);
      setError(res.error || "Account locked. Please wait.");
      return;
    }

    if (res.success) {
      setDemoCode(res.demoCode || null);
      setCooldown(res.cooldownSeconds || 60);
      setCanResend(false);
      setOtpRequested(true);
      setTimeout(() => otpInputsRef.current[0]?.focus(), 150);
    } else {
      setError(res.error || "Failed to dispatch verification code.");
    }
  };

  const handleDigitChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;

    const newDigits = [...otpDigits];
    newDigits[index] = value.slice(-1);
    setOtpDigits(newDigits);
    setError(null);

    if (value && index < 5) {
      otpInputsRef.current[index + 1]?.focus();
    }

    if (index === 5 && value) {
      const fullCode = newDigits.slice(0, 5).join("") + value.slice(-1);
      if (fullCode.length === 6) {
        verifyCode(fullCode);
      }
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpInputsRef.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (pasted.length === 6) {
      const split = pasted.split("");
      setOtpDigits(split);
      verifyCode(pasted);
    }
  };

  const verifyCode = async (codeToVerify?: string) => {
    const code = codeToVerify || otpDigits.join("");
    if (code.length !== 6) {
      setError("Please enter the complete 6-digit code.");
      return;
    }

    setIsLoading(true);
    setError(null);
    const target = otpTarget === "phone" ? phone : email;
    const res = await loginWithOtp(target, code, selectedRole);
    setIsLoading(false);

    if (res.success) {
      setIsSuccess(true);
      setTimeout(() => {
        onSuccess?.();
        onClose();
      }, 1200);
    } else {
      if (res.isLocked) {
        setIsLocked(true);
      }
      setError(res.error || "Invalid verification code.");
    }
  };

  const handlePasswordLogin = async () => {
    if (!password) {
      setError("Please enter your password.");
      return;
    }
    setIsLoading(true);
    setError(null);
    const res = await loginWithPassword(phone, password, selectedRole);
    setIsLoading(false);

    if (res.success) {
      setIsSuccess(true);
      setTimeout(() => {
        onSuccess?.();
        onClose();
      }, 1200);
    } else {
      setError(res.error || "Authentication failed.");
    }
  };

  const handleBack = () => {
    if (step === "otp") {
      setStep("signin");
      setOtpRequested(false);
      setError(null);
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-md h-[640px] max-h-[92vh] bg-white rounded-[32px] shadow-2xl border border-slate-100 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 pt-6 pb-2 shrink-0">
          <button
            onClick={handleBack}
            className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 pb-6">
          {isSuccess ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-16 h-16 bg-[#E8F7EF] text-[#16A765] rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-10 h-10 animate-bounce" />
              </div>
              <h3 className="text-lg font-bold text-slate-800">Signed In Successfully!</h3>
              <p className="text-xs text-slate-500">Welcome to the MedGo Pharmaceutical Network.</p>
            </div>
          ) : step === "signin" ? (
            <div className="space-y-4">
              <div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">Sign In</h1>
                <p className="text-[13px] text-slate-500 mt-1.5 leading-relaxed">
                  Log in to oversee your deliveries. If you're new, create an account. Need to{" "}
                  <button
                    type="button"
                    onClick={() => setInfoMessage("Password reset isn't available in this demo — please contact your distributor administrator.")}
                    className="text-[#16A765] font-semibold hover:underline"
                  >
                    reset your password
                  </button>
                  ?
                </p>
              </div>

              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-700 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <p className="font-medium">{error}</p>
                </div>
              )}
              {infoMessage && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 animate-in fade-in">
                  {infoMessage}
                </div>
              )}

              {/* Role Toggle Pills */}
              <div className="flex items-center gap-1.5 bg-slate-100 rounded-2xl p-1.5">
                {ROLE_OPTIONS.map((item) => (
                  <button
                    key={item.role}
                    type="button"
                    onClick={() => setSelectedRole(item.role)}
                    className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      selectedRole === item.role
                        ? "bg-gradient-to-r from-[#16A765] to-[#087F4D] text-white shadow-sm"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Phone Number */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phone Number</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone Number"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#16A765]/20 focus:border-[#16A765] transition-all"
                />
              </div>

              {/* Password */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => setInfoMessage("Password reset isn't available in this demo — please contact your distributor administrator.")}
                    className="text-[11px] font-bold text-rose-500 hover:text-rose-600 cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter Password"
                    className="w-full px-4 py-3 pr-11 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#16A765]/20 focus:border-[#16A765] transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Remember Me */}
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#16A765] focus:ring-[#16A765]/30"
                />
                <span className="text-xs text-slate-600 font-medium">Remember me</span>
              </label>

              {/* Log In Button */}
              <button
                onClick={handlePasswordLogin}
                disabled={isLoading || isLocked}
                className="w-full py-3.5 bg-gradient-to-r from-[#16A765] to-[#087F4D] hover:brightness-110 disabled:opacity-50 text-white rounded-2xl font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <span>Log In</span>}
              </button>

              {/* Switch to OTP */}
              <div className="text-center">
                <button
                  onClick={() => setStep("otp")}
                  className="text-xs text-slate-500 hover:text-[#087F4D] font-medium transition-colors cursor-pointer"
                >
                  Or sign in with a one-time code instead
                </button>
              </div>

              {/* OR Divider */}
              <div className="flex items-center gap-3 py-1">
                <div className="flex-1 h-px bg-slate-200" />
                <span className="text-[11px] font-bold text-slate-400">OR</span>
                <div className="flex-1 h-px bg-slate-200" />
              </div>

              {/* Social Buttons */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setInfoMessage("Apple Sign-In isn't wired up in this demo yet.")}
                  className="flex items-center justify-center gap-2 py-3 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-bold text-slate-800 transition-colors cursor-pointer"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-slate-900">
                    <path d="M16.365 1.43c0 1.14-.47 2.1-1.26 2.85-.82.76-2.03 1.35-3.11 1.26-.14-1.1.44-2.26 1.18-2.98.78-.78 2.14-1.36 3.19-1.13zM20.8 17.1c-.56 1.27-.83 1.83-1.55 2.95-1 1.56-2.41 3.5-4.17 3.52-1.56.02-1.96-1.02-4.08-1.01-2.12.01-2.56 1.03-4.12 1.01-1.76-.02-3.1-1.77-4.1-3.33C.14 16.78-.63 11.9 1.07 8.63c.86-1.65 2.4-2.69 4.07-2.71 1.63-.02 2.52 1.1 4.07 1.1 1.55 0 2.95-1.12 4.97-1.07 1.38.04 2.9.7 3.9 1.9-3.43 1.9-2.87 6.8.72 8.25z" />
                  </svg>
                  <span>Apple</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInfoMessage("Google Sign-In isn't wired up in this demo yet.")}
                  className="flex items-center justify-center gap-2 py-3 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-bold text-slate-800 transition-colors cursor-pointer"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4">
                    <path fill="#4285F4" d="M23.52 12.27c0-.85-.07-1.47-.22-2.12H12v3.85h6.6c-.13 1.1-.86 2.76-2.47 3.87l-.02.15 3.59 2.78.25.02c2.28-2.1 3.57-5.2 3.57-8.55z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.78-2.93c-1.01.7-2.36 1.2-4.15 1.2-3.17 0-5.86-2.1-6.82-5l-.14.01-3.73 2.89-.05.13C3.23 21.3 7.3 24 12 24z" />
                    <path fill="#FBBC05" d="M5.18 14.37a7.17 7.17 0 0 1-.39-2.37c0-.82.14-1.62.38-2.37L5.16 9.5l-3.78-2.94-.12.06A11.98 11.98 0 0 0 0 12c0 1.93.47 3.76 1.26 5.38l3.92-3.01z" />
                    <path fill="#EA4335" d="M12 4.75c2.25 0 3.77.97 4.64 1.78l3.39-3.31C17.94 1.19 15.24 0 12 0 7.3 0 3.23 2.7 1.26 6.62l3.91 3.03c.97-2.9 3.66-4.9 6.83-4.9z" />
                  </svg>
                  <span>Google</span>
                </button>
              </div>

              {/* Sign Up Footer */}
              <p className="text-center text-xs text-slate-500 pt-1">
                Haven't any account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSignUpClick?.();
                  }}
                  className="text-[#16A765] font-bold hover:underline cursor-pointer"
                >
                  Sign Up
                </button>
              </p>
            </div>
          ) : (
            // OTP STEP
            <div className="space-y-4">
              <div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">Send OTP</h1>
                <p className="text-[13px] text-slate-500 mt-1.5 leading-relaxed">
                  {otpRequested
                    ? `An SMS verification code was sent to your ${otpTarget}`
                    : `A verification code will be sent to this ${otpTarget}`}
                </p>
              </div>

              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-700 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <p className="font-medium">{error}</p>
                </div>
              )}

              {demoCode && otpRequested && (
                <div className="p-2.5 bg-[#E8F7EF] border border-[#16A765]/30 rounded-xl flex items-center justify-between text-xs text-[#087F4D]">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#16A765]" />
                    <span>Demo Code:</span>
                  </div>
                  <button
                    onClick={() => {
                      const split = demoCode.split("");
                      setOtpDigits(split);
                      verifyCode(demoCode);
                    }}
                    className="font-mono font-bold text-sm bg-white px-2 py-0.5 rounded text-[#087F4D] hover:bg-[#16A765]/10 cursor-pointer"
                  >
                    {demoCode} (fill)
                  </button>
                </div>
              )}

              {!otpRequested ? (
                <>
                  {/* Phone / Email Tabs */}
                  <div className="flex items-center gap-1.5 bg-slate-100 rounded-2xl p-1.5 w-fit">
                    {(["phone", "email"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setOtpTarget(t)}
                        className={`px-5 py-2 rounded-xl text-xs font-bold capitalize transition-all cursor-pointer ${
                          otpTarget === t
                            ? "bg-gradient-to-r from-[#16A765] to-[#087F4D] text-white shadow-sm"
                            : "text-slate-500 hover:text-slate-700"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {otpTarget === "phone" ? "Phone Number" : "Email Address"}
                    </label>
                    <input
                      type={otpTarget === "phone" ? "tel" : "email"}
                      value={otpTarget === "phone" ? phone : email}
                      onChange={(e) => (otpTarget === "phone" ? setPhone(e.target.value) : setEmail(e.target.value))}
                      placeholder={otpTarget === "phone" ? "01711409821" : "name@company.com"}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#16A765]/20 focus:border-[#16A765] transition-all"
                    />
                  </div>

                  <button
                    onClick={handleRequestOtp}
                    disabled={isLoading || isLocked}
                    className="w-full py-3.5 bg-gradient-to-r from-[#16A765] to-[#087F4D] hover:brightness-110 disabled:opacity-50 text-white rounded-2xl font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <span>Send OTP</span>}
                  </button>
                </>
              ) : (
                <>
                  <div className="flex justify-center gap-2">
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpInputsRef.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleDigitChange(idx, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(idx, e)}
                        onPaste={idx === 0 ? handlePaste : undefined}
                        className="w-11 h-13 text-center text-xl font-bold bg-slate-50 border border-slate-300 rounded-2xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#16A765]/30 focus:border-[#16A765] transition-all"
                      />
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                    <button
                      onClick={() => setOtpRequested(false)}
                      className="hover:text-[#087F4D] font-medium transition-colors cursor-pointer"
                    >
                      Change {otpTarget === "phone" ? "Number" : "Email"}
                    </button>
                    <div>
                      {canResend ? (
                        <button
                          onClick={handleRequestOtp}
                          className="text-[#087F4D] hover:text-[#16A765] font-bold transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Resend Code</span>
                        </button>
                      ) : (
                        <span>Resend code in {cooldown}s</span>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => verifyCode()}
                    disabled={isLoading || isLocked}
                    className="w-full py-3.5 bg-gradient-to-r from-[#16A765] to-[#087F4D] hover:brightness-110 disabled:opacity-50 text-white rounded-2xl font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isLoading ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>Verify & Sign In</span>
                      </>
                    )}
                  </button>
                </>
              )}

              <p className="text-center text-xs text-slate-500 pt-1">
                Already have a password?{" "}
                <button
                  type="button"
                  onClick={() => setStep("signin")}
                  className="text-[#16A765] font-bold hover:underline cursor-pointer"
                >
                  Sign In
                </button>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
