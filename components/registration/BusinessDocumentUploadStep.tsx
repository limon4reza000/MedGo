"use client";

import React, { useState } from "react";
import { Upload, FileText, CheckCircle2, AlertCircle, ArrowRight } from "lucide-react";

interface RequiredDoc {
  type: "TRADE_LICENSE" | "TIN_CERTIFICATE" | "DRUG_LICENSE" | "OTHER";
  label: string;
  documentNumber?: string;
  required?: boolean;
}

interface BusinessDocumentUploadStepProps {
  requiredDocs: RequiredDoc[];
  onContinue: () => void;
}

export const BusinessDocumentUploadStep: React.FC<BusinessDocumentUploadStepProps> = ({ requiredDocs, onContinue }) => {
  const [uploaded, setUploaded] = useState<Record<string, boolean>>({});
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleUpload = async (doc: RequiredDoc, file: File) => {
    setUploading((prev) => ({ ...prev, [doc.type]: true }));
    setErrors((prev) => ({ ...prev, [doc.type]: "" }));
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("type", doc.type);
      if (doc.documentNumber) form.set("documentNumber", doc.documentNumber);

      const res = await fetch("/api/business-documents/upload", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Upload failed.");
      setUploaded((prev) => ({ ...prev, [doc.type]: true }));
    } catch (err: any) {
      setErrors((prev) => ({ ...prev, [doc.type]: err.message || "Upload failed." }));
    } finally {
      setUploading((prev) => ({ ...prev, [doc.type]: false }));
    }
  };

  const allRequiredUploaded = requiredDocs.filter((d) => d.required !== false).every((d) => uploaded[d.type]);

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-6 sm:p-8 space-y-5">
        <div>
          <h2 className="text-lg font-black text-slate-900">Upload Verification Documents</h2>
          <p className="text-xs text-slate-500 mt-1">
            Your account has been created and placed in the verification queue. Upload the required documents below so
            Super Admin can review them.
          </p>
        </div>

        <div className="space-y-3">
          {requiredDocs.map((doc) => (
            <div key={doc.type} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#4F46E5] text-white flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">
                    {doc.label} {doc.required !== false && <span className="text-rose-500">*</span>}
                  </div>
                  {errors[doc.type] && <div className="text-[11px] text-rose-600 font-bold mt-0.5">{errors[doc.type]}</div>}
                </div>
              </div>

              {uploaded[doc.type] ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full border border-indigo-200 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Uploaded
                </span>
              ) : (
                <label className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-indigo-400 text-xs font-bold text-slate-800 hover:text-[#4F46E5] flex items-center gap-1.5 cursor-pointer shrink-0 transition-all">
                  <Upload className="w-3.5 h-3.5 text-[#4F46E5]" />
                  <span>{uploading[doc.type] ? "Uploading..." : "Upload"}</span>
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    className="hidden"
                    disabled={uploading[doc.type]}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleUpload(doc, file);
                    }}
                  />
                </label>
              )}
            </div>
          ))}
        </div>

        {!allRequiredUploaded && (
          <div className="flex items-center gap-2 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>All required documents must be uploaded before Super Admin can review your application.</span>
          </div>
        )}

        <button
          type="button"
          onClick={onContinue}
          disabled={!allRequiredUploaded}
          className={`w-full py-3.5 rounded-2xl font-black text-sm transition-all flex items-center justify-center gap-2 shadow-md ${
            allRequiredUploaded ? "bg-[#4F46E5] hover:bg-[#4338CA] text-white active:scale-98" : "bg-slate-200 text-slate-400 cursor-not-allowed"
          }`}
        >
          <span>View Registration Status</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
