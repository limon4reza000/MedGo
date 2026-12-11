"use client";

import React, { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AppProvider } from "@/lib/context/AppContext";
import { AuthProvider } from "@/hooks/useAuth";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { TopHeaderBar } from "@/components/layout/TopHeaderBar";
import { HamburgerDrawer } from "@/components/layout/HamburgerDrawer";
import { SearchCommand } from "@/components/layout/SearchCommand";
import { QuickOrderModal } from "@/components/layout/QuickOrderModal";
import { PwaRegister } from "@/components/pwa/PwaRegister";
import { OfflineIndicator } from "@/components/pwa/OfflineIndicator";
import { GetAppModal } from "@/components/pwa/GetAppModal";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import Link from "next/link";
import { Facebook, Instagram, Linkedin } from "lucide-react";
import { MedSupportLogo } from "@/components/common/MedSupportLogo";

export const RootLayoutWrapper: React.FC<{ children: ReactNode }> = ({ children }) => {
  const pathname = usePathname();
  const isDedicatedMobileRoute = pathname === "/mobile-prototype" || pathname === "/mobile";

  // Dedicated full-screen mobile app experience (No desktop sidebar, no desktop footer)
  if (isDedicatedMobileRoute) {
    return (
      <AuthProvider>
        <AppProvider>
          <div className="min-h-screen bg-white text-[#0F172A] font-sans antialiased selection:bg-[#16A765] selection:text-white">
            {children}
          </div>
        </AppProvider>
      </AuthProvider>
    );
  }

  return (
    <AuthProvider>
      <AppProvider>
      <div className="min-h-screen flex bg-[#F5F6FC] text-[#0F172A] selection:bg-[#16A765] selection:text-white font-sans antialiased">
        
        {/* Desktop Fixed Left Sidebar */}
        <AppSidebar />

        {/* Right Main Application Area */}
        <div className="flex-1 flex flex-col min-w-0 min-h-screen">
          
          {/* Top Sticky Header */}
          <TopHeaderBar />

          {/* Slide-In Navigation Drawer (Mobile Hamburger Triggered) */}
          <HamburgerDrawer />

          {/* Global Command Search Modal (Ctrl + K / Cmd + K) */}
          <SearchCommand />

          {/* Quick Matrix Order Modal */}
          <QuickOrderModal />

          {/* PWA Install Banner & Service Worker Registrar */}
          <PwaRegister />

          {/* Network Connection Monitor & Offline Mode Banner */}
          <OfflineIndicator />

          {/* QR Code & Mobile App Download Modal */}
          <GetAppModal />

          {/* Native Mobile App Bottom Navigation Bar */}
          <MobileBottomNav />

          {/* Main Application Body */}
          <main className="flex-1 w-full max-w-[2100px] mx-auto px-4 sm:px-5 lg:px-6 py-6 pb-24 md:pb-6">
            {children}
          </main>

          {/* Light, minimal e-commerce-style footer */}
          <footer className="border-t border-slate-200 bg-[#F6F7F9] text-sm text-slate-500 mt-12">
            <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-10">

                {/* Col 1: Brand */}
                <div className="space-y-4">
                  <Link href="/" className="inline-flex items-center group" title="MedGo Home">
                    <img
                      src="/bike-logo.png"
                      alt="MedGo"
                      className="h-9 w-auto object-contain group-hover:scale-105 transition-transform shrink-0"
                    />
                  </Link>
                  <p className="text-sm text-slate-500 leading-relaxed">
                    Smart pharmaceutical supply network for order cutting, FEFO inventory distribution, and credit management.
                  </p>
                  <div>
                    <div className="text-xs font-semibold text-slate-700 mb-2">Follow us on</div>
                    <div className="flex items-center gap-2">
                      {[Facebook, Instagram, Linkedin].map((Icon, i) => (
                        <a
                          key={i}
                          href="#"
                          className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-[#16A765] hover:border-[#16A765]/40 transition-colors"
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </a>
                      ))}
                      <a
                        href="#"
                        className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-[#16A765] hover:border-[#16A765]/40 transition-colors font-bold text-xs"
                      >
                        X
                      </a>
                    </div>
                  </div>
                </div>

                {/* Col 2 */}
                <div className="space-y-3">
                  <div className="font-bold text-slate-900">Pharmacy Operations</div>
                  <ul className="space-y-2.5">
                    <li><Link href="/pos" className="hover:text-[#16A765] transition-colors">Daily Sales (POS)</Link></li>
                    <li><Link href="/inventory" className="hover:text-[#16A765] transition-colors">Medicine Database & Stock</Link></li>
                    <li><Link href="/distributor-orders" className="hover:text-[#16A765] transition-colors">Company / Distributor Orders</Link></li>
                    <li><Link href="/customer-due" className="hover:text-[#16A765] transition-colors">Customer Due Ledger</Link></li>
                    <li><Link href="/expenses" className="hover:text-[#16A765] transition-colors">Expense Tracking</Link></li>
                  </ul>
                </div>

                {/* Col 3 */}
                <div className="space-y-3">
                  <div className="font-bold text-slate-900">Staff & Analytics</div>
                  <ul className="space-y-2.5">
                    <li><Link href="/employees" className="hover:text-[#16A765] transition-colors">Employee Management</Link></li>
                    <li><Link href="/reports" className="hover:text-[#16A765] transition-colors">Reports & Analytics Charts</Link></li>
                    <li><Link href="/mr-portal" className="hover:text-[#16A765] transition-colors">MR Field Manager Panel</Link></li>
                    <li><Link href="/settings" className="hover:text-[#16A765] transition-colors">Settings & Backup</Link></li>
                    <li><Link href="/ai-order" className="hover:text-[#16A765] transition-colors">AI Slip Parser</Link></li>
                  </ul>
                </div>

                {/* Col 4: Newsletter */}
                <div className="space-y-3">
                  <div className="font-bold text-slate-900">Newsletter</div>
                  <p className="text-sm text-slate-500">Signup for product updates and insights from MedGo.</p>
                  <form
                    onSubmit={(e) => e.preventDefault()}
                    className="space-y-2.5"
                  >
                    <input
                      type="email"
                      required
                      placeholder="Enter your email address"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#16A765]/30"
                    />
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-lg bg-[#16A765] hover:bg-[#087F4D] text-white text-sm font-bold transition-colors"
                    >
                      Subscribe
                    </button>
                  </form>
                </div>

              </div>
            </div>

            <div className="border-t border-slate-200">
              <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
                <span>Copyright © {new Date().getFullYear()} MedGo. All rights reserved.</span>
                <div className="flex items-center gap-4">
                  <Link href="/settings" className="hover:text-[#16A765] transition-colors">Refund Policy</Link>
                  <Link href="/settings" className="hover:text-[#16A765] transition-colors">Terms of Service</Link>
                  <Link href="/settings" className="hover:text-[#16A765] transition-colors">Shipping Policy</Link>
                </div>
              </div>
            </div>
          </footer>

        </div>
      </div>
    </AppProvider>
  </AuthProvider>
  );
};
