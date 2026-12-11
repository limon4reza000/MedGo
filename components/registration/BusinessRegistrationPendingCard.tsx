"use client";

import React from "react";
import Link from "next/link";
import { Clock3, CheckCircle2 } from "lucide-react";

interface BusinessRegistrationPendingCardProps {
  entityName: string;
  code: string;
  status: string;
}

export const BusinessRegistrationPendingCard: React.FC<BusinessRegistrationPendingCardProps> = ({ entityName, code, status }) => (
  <div className="max-w-xl mx-auto bg-white rounded-3xl border border-slate-200 shadow-xl p-8 text-center space-y-4">
    <div className="w-16 h-16 rounded-full bg-indigo-50 flex items-center justify-center mx-auto">
      <Clock3 className="w-8 h-8 text-[#4F46E5]" />
    </div>
    <h2 className="text-lg font-black text-slate-900">Registration Submitted</h2>
    <p className="text-sm text-slate-600">
      <span className="font-bold">{entityName}</span> ({code}) has been placed in the verification queue with status{" "}
      <span className="font-mono font-bold text-indigo-700">{status}</span>. A Super Admin will review your documents and
      approve or reject the application.
    </p>
    <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
      <span>You can sign in any time to check your verification status.</span>
    </div>
    <Link href="/login" className="inline-block px-6 py-3 rounded-2xl bg-[#4F46E5] hover:bg-[#4338CA] text-white font-bold text-sm transition-all">
      Go to Sign In
    </Link>
  </div>
);
