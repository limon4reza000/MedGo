"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Store, Mail, CheckCircle2, AlertCircle } from "lucide-react";
import { EmailOtpModal } from "@/components/registration/EmailOtpModal";
import { BusinessDocumentUploadStep } from "@/components/registration/BusinessDocumentUploadStep";
import { BusinessRegistrationPendingCard } from "@/components/registration/BusinessRegistrationPendingCard";

type Step = "FORM" | "DOCUMENTS" | "DONE";

const inputClass =
  "w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-[#4F46E5]";

export default function PharmacyRegisterPage() {
  const [step, setStep] = useState<Step>("FORM");
  const [isOtpOpen, setIsOtpOpen] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<{ pharmacyId: string; code: string; status: string } | null>(null);

  const [form, setForm] = useState({
    tradeName: "",
    businessType: "",
    address: "",
    district: "Dhaka",
    upazila: "",
    postalCode: "",
    ownerName: "",
    ownerPhone: "",
    ownerEmail: "",
    password: "",
    drugLicenseNo: "",
    tradeLicenseNo: "",
    tinNumber: "",
  });

  const update = (field: string, value: string) => setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailVerified) {
      setSubmitError("Please verify your email address before submitting.");
      return;
    }
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/pharmacies/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Registration failed.");
      }
      setResult({ pharmacyId: data.pharmacyId, code: data.code, status: data.status });
      setStep("DOCUMENTS");
    } catch (err: any) {
      setSubmitError(err.message || "Registration failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (step === "DOCUMENTS" && result) {
    return (
      <div className="min-h-screen py-10 px-4">
        <BusinessDocumentUploadStep
          requiredDocs={[
            { type: "DRUG_LICENSE", label: "DGDA Drug License", documentNumber: form.drugLicenseNo },
            { type: "TRADE_LICENSE", label: "Trade License Certificate", documentNumber: form.tradeLicenseNo },
            { type: "TIN_CERTIFICATE", label: "TIN / e-TIN Certificate", documentNumber: form.tinNumber },
          ]}
          onContinue={() => setStep("DONE")}
        />
      </div>
    );
  }

  if (step === "DONE" && result) {
    return (
      <div className="min-h-screen py-10 px-4">
        <BusinessRegistrationPendingCard entityName={form.tradeName} code={result.code} status={result.status} />
      </div>
    );
  }

  return (
    <div className="min-h-screen py-8 px-4 sm:px-6 max-w-2xl mx-auto space-y-6">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="p-6 bg-gradient-to-r from-[#241B52] via-[#2E236C] to-[#4338CA] text-white flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center">
            <Store className="w-6 h-6 text-indigo-200" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-200">Business Registration</span>
            <h1 className="text-lg font-black tracking-tight">Pharmacy Registration</h1>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Pharmacy / Shop Name *</label>
              <input className={inputClass} required value={form.tradeName} onChange={(e) => update("tradeName", e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Business Type</label>
              <input className={inputClass} value={form.businessType} onChange={(e) => update("businessType", e.target.value)} placeholder="e.g. Retail Pharmacy" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Full Business Address *</label>
            <input className={inputClass} required value={form.address} onChange={(e) => update("address", e.target.value)} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">District *</label>
              <input className={inputClass} required value={form.district} onChange={(e) => update("district", e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Upazila / Area</label>
              <input className={inputClass} value={form.upazila} onChange={(e) => update("upazila", e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Postal Code</label>
              <input className={inputClass} value={form.postalCode} onChange={(e) => update("postalCode", e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Owner Full Name *</label>
              <input className={inputClass} required value={form.ownerName} onChange={(e) => update("ownerName", e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Owner Phone Number *</label>
              <input className={inputClass} required placeholder="01XXXXXXXXX" value={form.ownerPhone} onChange={(e) => update("ownerPhone", e.target.value)} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Owner Email Address *</label>
            <div className="flex gap-2">
              <input
                type="email"
                className={inputClass}
                required
                value={form.ownerEmail}
                onChange={(e) => {
                  update("ownerEmail", e.target.value);
                  setEmailVerified(false);
                }}
              />
              <button
                type="button"
                onClick={() => setIsOtpOpen(true)}
                disabled={!form.ownerEmail}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 flex items-center gap-1.5 ${
                  emailVerified ? "bg-indigo-50 text-indigo-700 border border-indigo-200" : "bg-[#4F46E5] text-white hover:bg-[#4338CA]"
                }`}
              >
                {emailVerified ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                  </>
                ) : (
                  <>
                    <Mail className="w-3.5 h-3.5" /> Verify
                  </>
                )}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Password *</label>
            <input type="password" className={inputClass} required minLength={8} value={form.password} onChange={(e) => update("password", e.target.value)} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">DGDA Drug License Number *</label>
              <input className={inputClass} required placeholder="DL-DHK-2024-0001" value={form.drugLicenseNo} onChange={(e) => update("drugLicenseNo", e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Trade License Number *</label>
              <input className={inputClass} required value={form.tradeLicenseNo} onChange={(e) => update("tradeLicenseNo", e.target.value)} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">TIN / e-TIN Certificate Number *</label>
            <input className={inputClass} required value={form.tinNumber} onChange={(e) => update("tinNumber", e.target.value)} />
          </div>

          {submitError && (
            <div className="flex items-center gap-2 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 rounded-2xl bg-[#4F46E5] hover:bg-[#4338CA] text-white font-black text-sm transition-all shadow-md disabled:opacity-60"
          >
            {isSubmitting ? "Submitting..." : "Submit Registration"}
          </button>
        </form>
      </div>

      <p className="text-center text-xs text-slate-500">
        Already have an account? <Link href="/login" className="font-bold text-[#4F46E5] hover:underline">Sign In</Link>
      </p>

      {isOtpOpen && (
        <EmailOtpModal
          isOpen={isOtpOpen}
          onClose={() => setIsOtpOpen(false)}
          email={form.ownerEmail}
          onVerified={() => setEmailVerified(true)}
        />
      )}
    </div>
  );
}
