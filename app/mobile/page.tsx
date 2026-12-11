"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Search,
  ShoppingCart,
  MapPin,
  Clock,
  ShieldCheck,
  LayoutDashboard,
  Building2,
  Store,
  Home,
  Compass,
  Factory,
  Truck,
  UserCheck,
  Boxes,
  Bell,
  User,
  Plus,
  Minus,
  CheckCircle2,
  Phone,
  Navigation,
  Package,
  ChevronRight,
  ChevronDown,
  AlertCircle,
  Activity,
  CreditCard,
  ThermometerSnowflake,
  ExternalLink,
  Tag,
  FileText,
  Receipt,
  RotateCcw,
  ClipboardList,
  Menu,
  X,
  LocateFixed,
  AlertTriangle,
  Calendar,
  TrendingDown,
  Filter,
  Layers,
  RefreshCw,
  Pill,
  Syringe,
  FlaskConical,
  Droplet,
} from "lucide-react";
import { UserRole, IDistributorSearchResult, IMedicine, IBatch } from "@/types/domain";
import { BrandLogo } from "@/components/common/BrandLogo";
import { useApp } from "@/lib/context/AppContext";
import { useAuth } from "@/hooks/useAuth";
import { AuthModal } from "@/components/auth/AuthModal";
import BusinessAnalyticsScreen from "@/components/dashboard/BusinessAnalyticsScreen";
import { initialMedicines, initialBatches } from "@/lib/data/clientSeed";
import { OffersHubModal } from "@/components/offers/OffersHubModal";
import { CompanyStockStatusModal } from "@/components/stock/CompanyStockStatusModal";
import { OrderStatusModal } from "@/components/orders/OrderStatusModal";
import { PriceListModal } from "@/components/price-list/PriceListModal";
import { CreditLimitModal } from "@/components/credit/CreditLimitModal";
import { InvoicesModal } from "@/components/invoices/InvoicesModal";
import { ReturnsManagerModal } from "@/components/returns/ReturnsManagerModal";
import { MedicineDetailModal } from "@/components/medicines/MedicineDetailModal";
import { StockAdjustModal } from "@/components/inventory/StockAdjustModal";

// Dynamic import of the map (Google Maps when NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
// is set, otherwise Leaflet/OpenStreetMap) without SSR window issues
const DistributorMap = dynamic(
  () => import("@/components/map/SmartMap").then((mod) => mod.SmartMap),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-56 rounded-2xl bg-slate-100 flex flex-col items-center justify-center text-slate-500 gap-2 border border-slate-200">
        <div className="w-6 h-6 border-2 border-[#16A765] border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-bold text-slate-600">Initializing Map...</span>
      </div>
    ),
  }
);

// Location Presets across Dhaka metropolitan area for Manual Selection
const PRESET_DHAKA_LOCATIONS = [
  { id: "loc-dhanmondi", name: "Dhanmondi", label: "Green Care Pharmacy (Dhanmondi Central)", lat: 23.7465, lng: 90.376 },
  { id: "loc-shamoli", name: "Shamoli", label: "Popular Medico (Shamoli / Mirpur Rd)", lat: 23.7705, lng: 90.364 },
  { id: "loc-tejgaon", name: "Tejgaon", label: "Square Pharma Depot (Tejgaon Industrial)", lat: 23.7644, lng: 90.3892 },
  { id: "loc-mohakhali", name: "Mohakhali", label: "Beximco Metropolitan Hub (Mohakhali)", lat: 23.7806, lng: 90.4042 },
  { id: "loc-mirpur", name: "Mirpur", label: "Renata Logistics Warehouse (Mirpur-10)", lat: 23.8041, lng: 90.3542 },
  { id: "loc-uttara", name: "Uttara", label: "ACI Healthcare Regional Hub (Uttara)", lat: 23.8682, lng: 90.3984 },
  { id: "loc-motijheel", name: "Motijheel", label: "Eskayef Commercial Depot (Motijheel)", lat: 23.7289, lng: 90.4182 },
  { id: "loc-kallyanpur", name: "Kallyanpur", label: "Healthcare Central Depot (Kallyanpur)", lat: 23.7825, lng: 90.3568 },
];

type MobileScreen =
  | "DASHBOARD"
  | "BUSINESS_ANALYTICS"
  | "REGISTRATION"
  | "MEDICINES"
  | "MAP"
  | "ORDERS"
  | "INVENTORY"
  | "NOTIFICATIONS"
  | "PROFILE"
  | "BORROW"
  | "CART";

interface MedicineItem {
  id: string;
  name: string;
  generic: string;
  company: string;
  form: string;
  strength: string;
  unitPrice: number;
  boxPrice: number;
  stock: number;
  tradeOffer?: string;
  category: string;
  imageUrl?: string;
}

// Visual identity per dosage form, used as the pack thumbnail whenever a
// medicine has no real packet photo (the catalog has 41,000+ SKUs — most
// will never have a sourced photo, so this is the honest fallback rather
// than a fabricated image).
const MEDICINE_FORM_VISUAL: Record<string, { Icon: React.FC<{ className?: string }>; gradient: string }> = {
  TABLET: { Icon: Pill, gradient: "from-[#16A765] to-[#087F4D]" },
  CAPSULE: { Icon: Pill, gradient: "from-violet-500 to-violet-600" },
  SYRUP: { Icon: FlaskConical, gradient: "from-blue-500 to-blue-600" },
  INJECTION: { Icon: Syringe, gradient: "from-rose-500 to-rose-600" },
  DROPS: { Icon: Droplet, gradient: "from-cyan-500 to-cyan-600" },
  CREAM_OINTMENT: { Icon: Droplet, gradient: "from-amber-500 to-amber-600" },
};

const MedicineThumb: React.FC<{ med: { form: string; name: string; imageUrl?: string } }> = ({ med }) => {
  if (med.imageUrl) {
    return (
      <img
        src={med.imageUrl}
        alt={med.name}
        className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
      />
    );
  }
  const visual = MEDICINE_FORM_VISUAL[(med.form || "").toUpperCase()] || MEDICINE_FORM_VISUAL.TABLET;
  const { Icon } = visual;
  return (
    <div
      className={`w-14 h-14 rounded-xl bg-gradient-to-br ${visual.gradient} flex items-center justify-center shrink-0 shadow-sm`}
    >
      <Icon className="w-6 h-6 text-white" />
    </div>
  );
};

interface DepotItem {
  id: string;
  name: string;
  location: string;
  distance: string;
  eta: string;
  coldChain: boolean;
  phone: string;
  rating: number;
  stockCoverage: number;
  status: "OPEN" | "DISPATCHING" | "BUSY";
}


const HomeNavIcon: React.FC<{ className?: string }> = ({ className = "w-5 h-5" }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M18 4.5v3.5" />
    <path d="M3 10.2 12 3.2l9 7h-2.2v8.8a2 2 0 0 1-2 2H7.2a2 2 0 0 1-2-2v-8.8H3Z" />
    <path d="M9.7 21v-4.2a2.3 2.3 0 0 1 4.6 0v4.2" />
  </svg>
);

const OrdersNavIcon: React.FC<{ className?: string }> = ({ className = "w-5 h-5" }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M8.5 9.5V6a3.5 3.5 0 0 1 7 0v3.5" />
    <path d="M5.5 9 4 18.5a2.5 2.5 0 0 0 2.5 2.5h11a2.5 2.5 0 0 0 2.5-2.5L18.5 9c-1.4 1-3.6 1.2-6.5.2-2.9 1-5.1.8-6.5-.2Z" />
  </svg>
);

export default function MobileAppPage() {
  const { user: authUser, role: authRole, pharmacy: authPharmacy, logout: authLogout, isAuthenticated } = useAuth();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [activeScreen, setActiveScreen] = useState<MobileScreen>("DASHBOARD");
  const [activeRole, setActiveRole] = useState<UserRole>(UserRole.PHARMACY_OWNER);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isAllBrandsModalOpen, setIsAllBrandsModalOpen] = useState(false);
  const [brandSearchModalQuery, setBrandSearchModalQuery] = useState("");
  const [selectedHub, setSelectedHub] = useState("All Hubs & Depots");
  const [isHubDropdownOpen, setIsHubDropdownOpen] = useState(false);
  const [borrowBroadcastSent, setBorrowBroadcastSent] = useState(false);

  // Dedicated Functional Module Modals State
  const [isOffersModalOpen, setIsOffersModalOpen] = useState(false);
  const [isStockStatusModalOpen, setIsStockStatusModalOpen] = useState(false);
  const [isOrderStatusModalOpen, setIsOrderStatusModalOpen] = useState(false);
  const [isPriceListModalOpen, setIsPriceListModalOpen] = useState(false);
  const [isCreditLimitModalOpen, setIsCreditLimitModalOpen] = useState(false);
  const [isInvoicesModalOpen, setIsInvoicesModalOpen] = useState(false);
  const [isReturnsModalOpen, setIsReturnsModalOpen] = useState(false);
  const [selectedMedicineForDetail, setSelectedMedicineForDetail] = useState<IMedicine | null>(null);
  const [selectedStockForAdjust, setSelectedStockForAdjust] = useState<any | null>(null);

  // Context Database Hooks
  const { medicines: catalogMedicines, batches: catalogBatches, currentPharmacy } = useApp();

  // Inventory & Stock Management State
  const [inventorySubTab, setInventorySubTab] = useState<"STOCK" | "NEARBY_MAP">("STOCK");
  const [inventorySearchQuery, setInventorySearchQuery] = useState("");
  const [inventoryFilter, setInventoryFilter] = useState<"ALL" | "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK" | "NEAR_EXPIRY">("ALL");

  // Nearby Inventory Interactive Map & Geolocation State
  const [nearbyUserLocation, setNearbyUserLocation] = useState({
    latitude: 23.7465,
    longitude: 90.376,
    label: currentPharmacy?.tradeName || "Green Care Pharmacy (Dhanmondi Central)",
  });
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);
  const [nearbyRadius, setNearbyRadius] = useState<number>(20);
  const [nearbySearch, setNearbySearch] = useState("");
  const [nearbyInStockOnly, setNearbyInStockOnly] = useState(false);
  const [nearbySortBy, setNearbySortBy] = useState<"distance" | "stock" | "delivery">("distance");
  const [nearbyDistributors, setNearbyDistributors] = useState<IDistributorSearchResult[]>([]);
  const [isLoadingNearby, setIsLoadingNearby] = useState(false);
  const [selectedDistributorId, setSelectedDistributorId] = useState<string | undefined>();
  const [nearbyPharmacies, setNearbyPharmacies] = useState<{ pharmacy: any; distanceKm: number }[]>([]);

  // Compliance & Profile Edit State
  const [isEditComplianceOpen, setIsEditComplianceOpen] = useState(false);
  const [editLicenseNo, setEditLicenseNo] = useState("DL-DHK-2024-8841");
  const [editPharmacist, setEditPharmacist] = useState("Md. Nazmul Karim, B.Pharm");
  const [editLat, setEditLat] = useState("23.746500");
  const [editLng, setEditLng] = useState("90.376000");
  const [complianceMsg, setComplianceMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [isSavingCompliance, setIsSavingCompliance] = useState(false);

  const handleSaveCompliance = async () => {
    setIsSavingCompliance(true);
    setComplianceMsg(null);
    try {
      const res = await fetch("/api/pharmacies", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "pharm-01",
          drugLicenseNo: editLicenseNo,
          pharmacistName: editPharmacist,
          latitude: parseFloat(editLat),
          longitude: parseFloat(editLng),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setUserProfile((prev) => ({
          ...prev,
          dgdaLicense: editLicenseNo,
        }));
        setComplianceMsg({ text: "✓ DGDA compliance and geolocation updated successfully!", isError: false });
        setTimeout(() => {
          setIsEditComplianceOpen(false);
          setComplianceMsg(null);
        }, 1500);
      } else {
        setComplianceMsg({ text: data.error || "Failed to update compliance records.", isError: true });
      }
    } catch (err: any) {
      setComplianceMsg({ text: err.message || "Network error.", isError: true });
    } finally {
      setIsSavingCompliance(false);
    }
  };

  const handleDetectGps = () => {
    if (typeof window === "undefined" || !navigator.geolocation) {
      setGpsStatusMsg("Geolocation is not supported by your browser");
      return;
    }
    setIsDetectingGps(true);
    setGpsStatusMsg("Requesting GPS location permission...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsDetectingGps(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setNearbyUserLocation({
          latitude: lat,
          longitude: lng,
          label: `GPS Device Location (${lat}, ${lng})`,
        });
        setGpsStatusMsg("✓ GPS location detected successfully!");
        setTimeout(() => setGpsStatusMsg(null), 4000);
      },
      (err) => {
        setIsDetectingGps(false);
        let msg = "Could not retrieve GPS location.";
        if (err.code === err.PERMISSION_DENIED) {
          msg = "GPS permission denied. Please choose a preset location below.";
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = "Location unavailable. Please choose a preset location below.";
        } else if (err.code === err.TIMEOUT) {
          msg = "GPS request timed out. Please choose a preset location below.";
        }
        setGpsStatusMsg(msg);
        setTimeout(() => setGpsStatusMsg(null), 5000);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const fetchNearbyDistributors = useCallback(async () => {
    setIsLoadingNearby(true);
    try {
      const params = new URLSearchParams();
      params.set("lat", nearbyUserLocation.latitude.toString());
      params.set("lng", nearbyUserLocation.longitude.toString());
      params.set("radiusKm", nearbyRadius.toString());
      params.set("sortBy", nearbySortBy);
      if (nearbyInStockOnly) params.set("inStockOnly", "true");
      if (nearbySearch.trim()) params.set("search", nearbySearch.trim());

      const res = await fetch(`/api/distributors/nearby?${params.toString()}`);
      const data = await res.json();
      if (data.distributors) {
        setNearbyDistributors(data.distributors);
        if (data.distributors.length > 0 && !selectedDistributorId) {
          setSelectedDistributorId(data.distributors[0].distributor.id);
        }
      }

      const pharmParams = new URLSearchParams();
      pharmParams.set("lat", nearbyUserLocation.latitude.toString());
      pharmParams.set("lng", nearbyUserLocation.longitude.toString());
      pharmParams.set("radiusKm", nearbyRadius.toString());
      pharmParams.set("excludeId", currentPharmacy?.id || "pharm-01");

      const pharmRes = await fetch(`/api/pharmacies/nearby?${pharmParams.toString()}`);
      const pharmData = await pharmRes.json();
      if (pharmData.pharmacies) {
        setNearbyPharmacies(pharmData.pharmacies);
      }
    } catch (err) {
      console.error("Failed to load nearby distributors:", err);
    } finally {
      setIsLoadingNearby(false);
    }
  }, [nearbyUserLocation, nearbyRadius, nearbySortBy, nearbyInStockOnly, nearbySearch, selectedDistributorId, currentPharmacy]);

  useEffect(() => {
    if (activeScreen === "MAP" || (activeScreen === "INVENTORY" && inventorySubTab === "NEARBY_MAP")) {
      fetchNearbyDistributors();
    }
  }, [activeScreen, inventorySubTab, fetchNearbyDistributors]);

  // Actual Database Stock Calculation (Never fabricated)
  const inventoryItems = useMemo(() => {
    const meds = catalogMedicines && catalogMedicines.length > 0 ? catalogMedicines : initialMedicines;
    const allB = catalogBatches && catalogBatches.length > 0 ? catalogBatches : initialBatches;

    return meds.map((med) => {
      const medBatches = allB.filter((b) => b.medicineId === med.id);
      const totalUnits = medBatches.reduce((acc, b) => acc + b.availableLooseUnits, 0);
      const boxUnits = (med.piecesPerStrip || 10) * (med.stripsPerBox || 10);
      const availableBoxes = Math.floor(totalUnits / boxUnits);
      const availableStrips = Math.floor(totalUnits / (med.piecesPerStrip || 10));

      const sortedBatches = [...medBatches].sort(
        (a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime()
      );
      const primaryBatch = sortedBatches[0];
      const expiryStr = primaryBatch ? new Date(primaryBatch.expiryDate).toISOString().slice(0, 10) : "2026-12-31";
      const daysToExpiry = Math.ceil((new Date(expiryStr).getTime() - Date.now()) / (1000 * 3600 * 24));
      const isNearExpiry = daysToExpiry <= 90 && totalUnits > 0;

      let status: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK" = "IN_STOCK";
      if (totalUnits === 0) {
        status = "OUT_OF_STOCK";
      } else if (totalUnits < 200) {
        status = "LOW_STOCK";
      }

      return {
        id: med.id,
        name: med.brandName,
        generic: med.genericName,
        dosageForm: med.dosageForm,
        strength: med.strength,
        manufacturer: med.manufacturer,
        boxPrice: Number((med.tradePricePerPiece * boxUnits).toFixed(2)),
        unitPrice: med.tradePricePerPiece,
        totalUnits,
        availableBoxes,
        availableStrips,
        batchNumber: primaryBatch?.batchNumber || `BN-2025-${med.code?.slice(-6) || "001"}`,
        expiryDate: expiryStr,
        daysToExpiry,
        isNearExpiry,
        status,
        fefoRank: isNearExpiry ? 1 : 2,
      };
    });
  }, [catalogMedicines, catalogBatches]);

  const totalStockSkus = inventoryItems.length;
  const inStockCount = inventoryItems.filter((i) => i.status === "IN_STOCK").length;
  const lowStockCount = inventoryItems.filter((i) => i.status === "LOW_STOCK").length;
  const outOfStockCount = inventoryItems.filter((i) => i.status === "OUT_OF_STOCK").length;
  const nearExpiryCount = inventoryItems.filter((i) => i.isNearExpiry).length;

  const filteredInventoryItems = useMemo(() => {
    let list = inventoryItems;
    if (inventoryFilter === "IN_STOCK") {
      list = list.filter((i) => i.status === "IN_STOCK");
    } else if (inventoryFilter === "LOW_STOCK") {
      list = list.filter((i) => i.status === "LOW_STOCK");
    } else if (inventoryFilter === "OUT_OF_STOCK") {
      list = list.filter((i) => i.status === "OUT_OF_STOCK");
    } else if (inventoryFilter === "NEAR_EXPIRY") {
      list = list.filter((i) => i.isNearExpiry);
    }

    if (inventorySearchQuery.trim()) {
      const q = inventorySearchQuery.toLowerCase().trim();
      list = list.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.generic.toLowerCase().includes(q) ||
          i.manufacturer.toLowerCase().includes(q) ||
          i.batchNumber.toLowerCase().includes(q)
      );
    }
    return list;
  }, [inventoryItems, inventoryFilter, inventorySearchQuery]);

  // Authenticated User State
  const [userProfile, setUserProfile] = useState({
    name: "Dr. Rafiqul Islam",
    phone: "01711-409821",
    pharmacyName: "Green Care Pharmacy & Med Store",
    tradeLicense: "TRAD-DHK-2024-88492",
    dgdaLicense: "DL-DHK-2024-8841",
    tin: "eTIN-77492019482",
    address: "House 14, Road 7, Dhanmondi, Dhaka",
    creditLimit: 100000,
    outstandingDue: 14500,
  });

  // Sync profile when auth state updates
  useEffect(() => {
    if (authUser) {
      setUserProfile((prev) => ({
        ...prev,
        name: authUser.fullName || prev.name,
        phone: authUser.phone || prev.phone,
        pharmacyName: authPharmacy?.tradeName || authUser.pharmacyName || prev.pharmacyName,
        dgdaLicense: authPharmacy?.drugLicenseNo || prev.dgdaLicense,
        tin: authPharmacy?.taxId || prev.tin,
        address: authPharmacy?.address || prev.address,
        creditLimit: authPharmacy?.creditLimit || prev.creditLimit,
        outstandingDue: authPharmacy?.currentBalance ?? prev.outstandingDue,
      }));
      if (authUser.role) {
        setActiveRole(authUser.role);
      }
    }
  }, [authUser, authPharmacy]);

  // Role-Based Registration State
  const [regRole, setRegRole] = useState<UserRole>(UserRole.PHARMACY_OWNER);
  const [regStep, setRegStep] = useState<number>(1);
  const [regFormData, setRegFormData] = useState({
    fullName: "",
    phone: "",
    nidNumber: "",
    shopName: "",
    tradeLicense: "",
    tinNumber: "",
    address: "Tejgaon Commercial Area, Dhaka",
    companyName: "",
    corporateEmail: "",
    dgdaLicense: "",
    factoryLocation: "",
    depotName: "",
    managerName: "",
    capacitySqFt: "12500",
    hasColdChain: true,
    serviceArea: "Dhaka North & Gazipur",
    assignedCompany: "Square Pharmaceuticals Ltd",
    employeeId: "EMP-SQ-9942",
    territory: "Dhanmondi & Green Road Hub",
  });
  const [otpCode, setOtpCode] = useState(["", "", "", "", "", ""]);
  const [registrationTrackingId, setRegistrationTrackingId] = useState<string | null>(null);

  // Cart & POS State
  const [cart, setCart] = useState<{ [id: string]: number }>({});
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [homeSearchDraft, setHomeSearchDraft] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [paymentMethod, setPaymentMethod] = useState<"BKASH" | "NAGAD" | "BANK" | "CASH">("BKASH");

  // Sample Medicine Dataset (Realistic BD Pharmaceuticals)
  const medicineList: MedicineItem[] = [
    {
      id: "med-01",
      name: "Napa Extra",
      generic: "Paracetamol 500mg + Caffeine 65mg",
      company: "Square Pharmaceuticals",
      form: "Tablet",
      strength: "500mg+65mg",
      unitPrice: 2.5,
      boxPrice: 500,
      stock: 2400,
      tradeOffer: "10 + 1 FREE BOX",
      category: "Pain & Fever",
    },
    {
      id: "med-02",
      name: "Seclo 20mg",
      generic: "Omeprazole",
      company: "Square Pharmaceuticals",
      form: "Capsule",
      strength: "20mg",
      unitPrice: 6.0,
      boxPrice: 600,
      stock: 1850,
      tradeOffer: "10 + 1 FREE STRIP",
      category: "Gastric Care",
    },
    {
      id: "med-03",
      name: "Maxpro 20mg",
      generic: "Esomeprazole Magnesium Trihydrate",
      company: "Beximco Pharmaceuticals",
      form: "Tablet",
      strength: "20mg",
      unitPrice: 7.0,
      boxPrice: 700,
      stock: 920,
      tradeOffer: "15 + 1 SPECIAL",
      category: "Gastric Care",
    },
    {
      id: "med-04",
      name: "Sergel 20mg",
      generic: "Esomeprazole",
      company: "Incepta Pharmaceuticals",
      form: "Capsule",
      strength: "20mg",
      unitPrice: 7.0,
      boxPrice: 700,
      stock: 1400,
      tradeOffer: "10 + 1 FREE",
      category: "Gastric Care",
    },
    {
      id: "med-05",
      name: "Monas 10mg",
      generic: "Montelukast Sodium",
      company: "Acme Laboratories",
      form: "Tablet",
      strength: "10mg",
      unitPrice: 16.0,
      boxPrice: 480,
      stock: 580,
      tradeOffer: "5 + 1 FREE",
      category: "Respiratory",
    },
    {
      id: "med-06",
      name: "Ceevit 250mg",
      generic: "Ascorbic Acid (Vitamin C)",
      company: "Square Pharmaceuticals",
      form: "Chewable Tablet",
      strength: "250mg",
      unitPrice: 2.0,
      boxPrice: 400,
      stock: 3100,
      category: "Vitamins",
    },
    {
      id: "med-07",
      name: "Zimax 500mg",
      generic: "Azithromycin Dihydrate",
      company: "Beximco Pharmaceuticals",
      form: "Tablet",
      strength: "500mg",
      unitPrice: 35.0,
      boxPrice: 350,
      stock: 450,
      tradeOffer: "10 + 1 FREE BOX",
      category: "Antibiotics",
    },
    {
      id: "med-08",
      name: "Alatrol 10mg",
      generic: "Cetirizine Dihydrochloride",
      company: "Square Pharmaceuticals",
      form: "Tablet",
      strength: "10mg",
      unitPrice: 3.0,
      boxPrice: 300,
      stock: 1250,
      category: "Antihistamine",
    },
  ];

  // Top Pharmaceutical Company Brands for Home Marquee & All Brands Modal
  const topBrandList = [
    { name: "Square", fullName: "Square Pharmaceuticals Ltd.", query: "Square", origin: "Pabna / Dhaka", products: "450+ Products" },
    { name: "Beximco", fullName: "Beximco Pharmaceuticals Ltd.", query: "Beximco", origin: "Tongi, Gazipur", products: "380+ Products" },
    { name: "Incepta", fullName: "Incepta Pharmaceuticals Ltd.", query: "Incepta", origin: "Savar, Dhaka", products: "420+ Products" },
    { name: "Renata", fullName: "Renata Limited", query: "Renata", origin: "Mirpur, Dhaka", products: "290+ Products" },
    { name: "ACI Limited", fullName: "ACI Healthcare & Pharma", query: "ACI", origin: "Narayanganj", products: "260+ Products" },
    { name: "Eskayef", fullName: "Eskayef Pharmaceuticals Ltd.", query: "Eskayef", origin: "Gazipur", products: "280+ Products" },
    { name: "The ACME", fullName: "The ACME Laboratories Ltd.", query: "ACME", origin: "Dhamrai, Dhaka", products: "310+ Products" },
    { name: "Healthcare", fullName: "Healthcare Pharmaceuticals Ltd.", query: "Healthcare", origin: "Gazipur", products: "240+ Products" },
    { name: "Popular", fullName: "Popular Pharmaceuticals Ltd.", query: "Popular", origin: "Tongi, Gazipur", products: "220+ Products" },
    { name: "Aristopharma", fullName: "Aristopharma Ltd.", query: "Aristopharma", origin: "Dhaka", products: "270+ Products" },
    { name: "Opsonin", fullName: "Opsonin Pharma Ltd.", query: "Opsonin", origin: "Barishal", products: "230+ Products" },
    { name: "Radiant", fullName: "Radiant Pharmaceuticals Ltd.", query: "Radiant", origin: "Tongi, Gazipur", products: "180+ Products" },
    { name: "Beacon", fullName: "Beacon Pharmaceuticals PLC", query: "Beacon", origin: "Bhaluka, Mymensingh", products: "210+ Products" },
    { name: "Ibn Sina", fullName: "The Ibn Sina Pharmaceutical Ltd.", query: "Ibn Sina", origin: "Gazipur", products: "250+ Products" },
    { name: "Drug Int.", fullName: "Drug International Ltd.", query: "Drug International", origin: "Tongi, Gazipur", products: "190+ Products" },
    { name: "Orion", fullName: "Orion Pharma Ltd.", query: "Orion", origin: "Tejgaon, Dhaka", products: "160+ Products" },
    { name: "Delta", fullName: "Delta Pharma Ltd.", query: "Delta", origin: "Kishoreganj", products: "140+ Products" },
    { name: "General", fullName: "General Pharmaceuticals Ltd.", query: "General", origin: "Gazipur", products: "150+ Products" },
    { name: "UniMed", fullName: "UniMed UniHealth Pharmaceuticals", query: "UniMed", origin: "Gazipur", products: "130+ Products" },
    { name: "Globe", fullName: "Globe Pharmaceuticals Ltd.", query: "Globe", origin: "Noakhali", products: "120+ Products" },
  ];

  // Nearby Depots Dataset
  const nearbyDepots: DepotItem[] = [
    {
      id: "depot-1",
      name: "Tejgaon Central Pharma Depot",
      location: "Tejgaon Industrial Area, Dhaka",
      distance: "1.2 km",
      eta: "25 mins",
      coldChain: true,
      phone: "01711-001122",
      rating: 4.9,
      stockCoverage: 98,
      status: "DISPATCHING",
    },
    {
      id: "depot-2",
      name: "Dhanmondi Regional Logistics",
      location: "Road 27, Dhanmondi, Dhaka",
      distance: "2.8 km",
      eta: "40 mins",
      coldChain: false,
      phone: "01819-223344",
      rating: 4.8,
      stockCoverage: 94,
      status: "OPEN",
    },
    {
      id: "depot-3",
      name: "Uttara North Wholesale Hub",
      location: "Sector 7, Uttara, Dhaka",
      distance: "6.5 km",
      eta: "1 hr 10 min",
      coldChain: true,
      phone: "01912-334455",
      rating: 4.7,
      stockCoverage: 99,
      status: "OPEN",
    },
  ];

  // Active Orders Dataset
  const activeOrders = [
    {
      id: "ORD-2026-9041",
      date: "Today, 10:15 AM",
      depot: "Tejgaon Central Pharma Depot",
      itemsCount: 4,
      totalAmount: 14850,
      paidAmount: 5000,
      dueAmount: 9850,
      status: "IN_TRANSIT",
      statusLabel: "Delivery Van in Transit",
      driver: "Md. Kamal Hossain",
      vehicle: "Dhaka Metro-Ha-11-2024",
      driverPhone: "01799-445566",
      etaMinutes: 14,
      items: [
        { name: "Napa Extra 500mg", qty: 20, bonus: 2, price: 5000 },
        { name: "Seclo 20mg Capsule", qty: 10, bonus: 1, price: 6000 },
        { name: "Monas 10mg", qty: 5, bonus: 1, price: 2400 },
        { name: "Ceevit 250mg", qty: 5, bonus: 0, price: 1450 },
      ],
    },
  ];

  // Inventory Batches (FEFO priority)
  const inventoryBatches = [
    {
      id: "inv-1",
      name: "Napa Extra 500mg",
      batch: "BN-2024-NAPA-01",
      quantity: 1450,
      expiry: "2026-11 (1 month left)",
      status: "NEAR_EXPIRY",
      statusColor: "text-amber-700 bg-amber-50 border-amber-200",
      fefoRank: 1,
    },
    {
      id: "inv-2",
      name: "Seclo 20mg Capsule",
      batch: "BN-2025-SEC-09",
      quantity: 920,
      expiry: "2027-04 (Optimal)",
      status: "OPTIMAL",
      statusColor: "text-emerald-700 bg-emerald-50 border-emerald-200",
      fefoRank: 2,
    },
    {
      id: "inv-3",
      name: "Zimax 500mg Tablet",
      batch: "BN-2024-ZIM-03",
      quantity: 45,
      expiry: "2027-01",
      status: "LOW_STOCK",
      statusColor: "text-rose-700 bg-rose-50 border-rose-200",
      fefoRank: 3,
    },
  ];

  // Notifications
  const notificationsList = [
    {
      id: "notif-1",
      title: "Delivery Van Out for Delivery",
      time: "10 mins ago",
      desc: "Van #Dhaka-Metro-Ha-11-2024 is 1.2 km away. Estimated arrival: 14 mins.",
      unread: true,
    },
    {
      id: "notif-2",
      title: "Trade Offer: Square 10+1 Scheme",
      time: "2 hours ago",
      desc: "Order 10 boxes of Napa Extra or Seclo to get +1 Free Box automatically.",
      unread: true,
    },
    {
      id: "notif-3",
      title: "DGDA Compliance Verification Approved",
      time: "Yesterday",
      desc: "Your Pharmacy Trade License TRAD-DHK-2024 has been verified by DGDA.",
      unread: false,
    },
  ];

  // Helpers
  const addToCart = (medId: string, qty: number = 1) => {
    setCart((prev) => ({ ...prev, [medId]: (prev[medId] || 0) + (qty || 1) }));
  };

  const removeFromCart = (medId: string) => {
    setCart((prev) => {
      const next = { ...prev };
      if (next[medId] > 1) {
        next[medId] -= 1;
      } else {
        delete next[medId];
      }
      return next;
    });
  };

  const totalCartCount = Object.values(cart).reduce((a, b) => a + b, 0);

  // Full-catalog live search: every medicine ever shown (curated list or
  // fetched from the 41,000+ item database) is cached here by id so cart
  // totals and the cart screen still resolve correctly after the search
  // query changes or the screen is revisited.
  const [medicineCache, setMedicineCache] = useState<Record<string, MedicineItem>>(() =>
    Object.fromEntries(medicineList.map((m) => [m.id, m]))
  );
  const [searchResults, setSearchResults] = useState<MedicineItem[] | null>(null);
  const [isSearchingMedicines, setIsSearchingMedicines] = useState(false);

  const mapApiMedicine = (m: any): MedicineItem => ({
    id: m.id,
    name: m.name,
    generic: m.genericName,
    company: typeof m.manufacturer === "string" ? m.manufacturer : m.manufacturer?.name || "Unknown",
    form: m.dosageForm,
    strength: m.strength,
    unitPrice: m.tradePrice,
    boxPrice: m.tradePricePerBox,
    stock: m.availableStock,
    category: m.dosageForm,
  });

  useEffect(() => {
    if (activeScreen !== "MEDICINES") return;
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    setIsSearchingMedicines(true);
    const handle = setTimeout(() => {
      fetch(`/api/medicines?q=${encodeURIComponent(q)}&limit=60`)
        .then((r) => r.json())
        .then((data) => {
          if (data?.success) {
            const mapped: MedicineItem[] = (data.medicines || []).map(mapApiMedicine);
            setSearchResults(mapped);
            setMedicineCache((prev) => {
              const next = { ...prev };
              mapped.forEach((m) => {
                next[m.id] = m;
              });
              return next;
            });
          }
        })
        .catch(() => {})
        .finally(() => setIsSearchingMedicines(false));
    }, 300);
    return () => clearTimeout(handle);
  }, [searchQuery, activeScreen]);

  const calculateSubtotal = () => {
    return Object.entries(cart).reduce((sum, [id, qty]) => {
      const item = medicineCache[id] || medicineList.find((m) => m.id === id);
      return sum + (item ? item.unitPrice * 10 * qty : 0);
    }, 0);
  };

  const filteredMedicines =
    searchResults !== null
      ? searchResults
      : medicineList.filter((med) => selectedCategory === "ALL" || med.category === selectedCategory);

  const handleCompleteRegistration = () => {
    const generatedId = `REG-2026-${Math.floor(100000 + Math.random() * 900000)}`;
    setRegistrationTrackingId(generatedId);
    setRegStep(4);
    setActiveRole(regRole);
  };

  return (
    <div className="min-h-screen w-full bg-white py-0 sm:py-6 flex flex-col items-center justify-center font-sans antialiased text-slate-800 selection:bg-[#16A765] selection:text-white">
      

      {/* =================================================================== */}
      {/* REALISTIC MOBILE PHONE FRAME CONTAINER                              */}
      {/* =================================================================== */}
      <div className="relative w-full sm:w-[412px] h-[100dvh] sm:h-[860px] bg-slate-900 sm:rounded-[52px] sm:p-3 sm:shadow-[0_25px_60px_-15px_rgba(0,0,0,0.3),0_10px_25px_rgba(0,0,0,0.12),0_0_0_1px_rgba(0,0,0,0.08)] sm:border-[4px] sm:border-slate-800 flex flex-col overflow-hidden">
        
        {/* Physical Side Buttons (Visible on Desktop) */}
        <div className="hidden sm:block absolute -left-[7px] top-[120px] w-[3px] h-8 bg-slate-600 rounded-l" />
        <div className="hidden sm:block absolute -left-[7px] top-[165px] w-[3px] h-12 bg-slate-600 rounded-l" />
        <div className="hidden sm:block absolute -left-[7px] top-[225px] w-[3px] h-12 bg-slate-600 rounded-l" />
        <div className="hidden sm:block absolute -right-[7px] top-[180px] w-[3px] h-16 bg-slate-600 rounded-r" />

        {/* Mobile Device Screen Viewport */}
        <div
          className="w-full h-full sm:rounded-[42px] overflow-hidden flex flex-col relative bg-slate-50"
          style={{ transform: "translateZ(0)" }}
        >
          
          {/* Slide-in Mobile Drawer (Triggered by Hamburger Menu) */}
          {isDrawerOpen && (
            <div className="absolute inset-0 z-50 flex">
              {/* Backdrop */}
              <div
                onClick={() => setIsDrawerOpen(false)}
                className="absolute inset-0 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
              />

              {/* Drawer Content */}
              <div className="relative ml-auto w-64 h-full bg-white shadow-2xl flex flex-col z-10 animate-in slide-in-from-right duration-200">
                {/* Drawer Header */}
                <div className="bg-[#16A765] p-3 text-white flex items-center justify-between">
                  <button
                    onClick={() => {
                      setActiveScreen("DASHBOARD");
                      setIsDrawerOpen(false);
                    }}
                    className="flex items-center shrink-0 active:scale-95 transition-transform"
                    title="MedGo Home"
                  >
                    <img src="/bike-logo.png" alt="MedGo" style={{ maxHeight: "42px", width: "auto" }} className="h-10 sm:h-11 max-h-10 sm:max-h-11 w-auto object-contain shrink-0 drop-shadow-xs" />
                  </button>
                  <button
                    onClick={() => setIsDrawerOpen(false)}
                    className="p-1 rounded-lg hover:bg-white/10 text-white/80 hover:text-white transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Pharmacy Info Card (Click to View Profile) */}
                <div
                  onClick={() => {
                    setActiveScreen("PROFILE");
                    setIsDrawerOpen(false);
                  }}
                  className="p-3 bg-slate-50 border-b border-slate-200 cursor-pointer hover:bg-slate-100 transition-colors"
                  title="View Pharmacy Profile & DGDA Credentials"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#16A765] to-[#087F4D] text-white flex items-center justify-center font-bold text-xs shadow-xs">
                      MI
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 truncate">{userProfile.name}</span>
                        <span className="text-[10px] font-bold text-[#16A765] bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200 hover:bg-teal-100 transition-colors">
                          Profile &rarr;
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">{userProfile.pharmacyName}</div>
                    </div>
                  </div>
                </div>

                {/* Navigation Links */}
                <div className="flex-1 overflow-y-auto p-3 space-y-1 text-xs font-semibold text-slate-700 scrollbar-none">
                  {[
                    { screen: "BORROW", label: "Stock Borrow (+Borrow)", icon: Plus },
                    { screen: "DASHBOARD", label: "Dashboard", icon: LayoutDashboard },
                    { screen: "CART", label: "Wholesale Cart", icon: ShoppingCart },
                    { screen: "INVENTORY", label: "Stock Manager & Inventory", icon: Package },
                    { screen: "MAP", label: "Depots & Warehouses", icon: MapPin },
                    { screen: "ORDERS", label: "Orders & Truck GPS", icon: Truck },
                    { screen: "NOTIFICATIONS", label: "Notifications", icon: Bell },
                    { screen: "REGISTRATION", label: "Role Registration", icon: UserCheck },
                    { screen: "PROFILE", label: "Pharmacy Profile & DGDA", icon: User },
                  ].map((item) => {
                    const Icon = item.icon;
                    const isActive = activeScreen === item.screen;
                    return (
                      <button
                        key={item.screen}
                        onClick={() => {
                          setActiveScreen(item.screen as MobileScreen);
                          setIsDrawerOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-colors ${
                          isActive
                            ? "bg-teal-50 text-[#16A765] font-bold"
                            : "hover:bg-slate-100 text-slate-700"
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${isActive ? "text-[#16A765]" : "text-slate-500"}`} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Drawer Footer */}
                <div className="p-3 border-t border-slate-200 text-center">
                  <div className="text-[11px] text-slate-500">24/7 Helpline: <strong className="text-[#16A765]">16263</strong></div>
                  <div className="text-[9px] text-slate-400 mt-0.5">MedGo Mobile Prototype v2.4</div>
                </div>
              </div>
            </div>
          )}
          
          {/* Top Status Bar with Dynamic Island & Signal */}
          <div className="h-8 px-5 bg-white text-[#17233B] text-[11px] font-semibold flex items-center justify-between shrink-0 select-none z-50 border-b border-[#E9EDF0]">
            <span>9:41</span>

            {/* Dynamic Island / Camera Notch */}
            <div className="w-24 h-4 bg-black rounded-full flex items-center justify-center gap-1.5 px-2 shadow-inner">
              <div className="w-1.5 h-1.5 rounded-full bg-[#111] ring-1 ring-white/20" />
              <div className="w-6 h-1 bg-white/20 rounded-full" />
            </div>

            {/* Network / Battery Icons */}
            <div className="flex items-center gap-1.5 text-[#17233B]/80">
              <span className="text-[10px] font-bold">5G</span>
              {/* Battery */}
              <div className="w-5 h-2.5 rounded-sm border border-[#17233B]/60 p-0.5 flex items-center">
                <div className="w-full h-full bg-[#16A765] rounded-2xs" />
              </div>
            </div>
          </div>

          {/* =================================================================== */}
          {/* 1. NATIVE MOBILE APP TOP BAR                                        */}
          {/* =================================================================== */}
          <header className="sticky top-0 z-40 bg-white/75 backdrop-blur-xl backdrop-saturate-150 border-b border-[#E9EDF0] px-4 py-2.5 flex items-center justify-between shadow-[0_1px_0_rgba(23,35,59,0.03)] shrink-0">

        {/* Left: Brand Logo from Asset */}
        <button
          onClick={() => setActiveScreen("DASHBOARD")}
          className="flex items-center shrink-0 active:scale-95 transition-transform group"
          title="MedGo Home"
        >
          <img
            src="/bike-logo.png"
            alt="MedGo"
            style={{ maxHeight: "46px", width: "auto" }}
            className="h-11 max-h-11 sm:h-12 sm:max-h-12 w-auto object-contain group-hover:scale-105 transition-transform shrink-0"
          />
        </button>

        {/* Right: Cart & Notification Bell */}
        <div className="flex items-center gap-1.5">
          {/* Cart */}
          <button
            onClick={() => setActiveScreen("CART")}
            className="relative p-2 rounded-xl hover:bg-[#E8F7EF] text-[#17233B]/80 hover:text-[#087F4D] transition-colors"
            title="Cart"
          >
            <ShoppingCart className="w-[18px] h-[18px]" />
            {totalCartCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#16A765] text-white text-[9px] font-black flex items-center justify-center ring-2 ring-white">
                {totalCartCount}
              </span>
            )}
          </button>

          {/* Notifications Bell */}
          <button
            onClick={() => setActiveScreen("NOTIFICATIONS")}
            className="relative p-2 rounded-xl hover:bg-[#E8F7EF] text-[#17233B]/80 hover:text-[#087F4D] transition-colors"
            title="Notifications"
          >
            <Bell className="w-[18px] h-[18px]" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
          </button>
        </div>

      </header>

      {/* =================================================================== */}
      {/* 2. SCROLLABLE SCREEN CONTENT AREA                                   */}
      {/* =================================================================== */}
      <main className="flex-1 overflow-y-auto pb-24 scrollbar-none">
        
        {/* ----------------------------------------------------------------- */}
        {/* TAB 1: DASHBOARD (HOME)                                           */}
        {/* ----------------------------------------------------------------- */}
        {activeScreen === "DASHBOARD" && (
          <div className="p-4 space-y-4 animate-in fade-in duration-150">
            
            {/* Marketplace Search & Hub Location Card */}
            <div className="space-y-2.5">
              {/* Header Title */}
              <div className="px-1">
                <h1 className="text-[15px] font-bold text-[#17233B] tracking-tight">
                  Explore Medicines & Suppliers
                </h1>
                <p className="text-[11px] text-[#7B8495] mt-0.5">Search the full wholesale catalog, in seconds</p>
              </div>

              {/* Floating Filter & Search Card */}
              <div className="bg-white rounded-2xl p-3 shadow-[0_4px_12px_-2px_rgba(23,35,59,0.05)] border border-[#E9EDF0] relative">
                {/* Top Row: Location / Depot Hub Selector */}
                <div className="relative">
                  <div
                    onClick={() => setIsHubDropdownOpen(!isHubDropdownOpen)}
                    className="flex items-center justify-between cursor-pointer py-0.5 group"
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-full bg-[#16A765]/15 flex items-center justify-center text-[#16A765] shrink-0">
                        <MapPin className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-bold text-slate-800 group-hover:text-[#16A765] transition-colors truncate">
                        {selectedHub}
                      </span>
                    </div>
                    <ChevronDown className={`w-4 h-4 text-slate-400 group-hover:text-slate-600 transition-transform ${isHubDropdownOpen ? "rotate-180" : ""}`} />
                  </div>

                  {/* Hub Selection Dropdown */}
                  {isHubDropdownOpen && (
                    <div className="absolute top-8 left-0 right-0 z-30 bg-white rounded-xl shadow-xl border border-slate-200 p-1.5 animate-in fade-in zoom-in-95 text-xs">
                      {[
                        "All Hubs & Depots",
                        "Tejgaon Central Depot (1.2 km)",
                        "Dhanmondi Express Hub (0.8 km)",
                        "Bogura Regional Depot",
                        "Sylhet Logistics Hub",
                        "Chattogram Port Depot",
                      ].map((hub) => (
                        <button
                          key={hub}
                          type="button"
                          onClick={() => {
                            setSelectedHub(hub);
                            setIsHubDropdownOpen(false);
                            setActiveScreen("MAP");
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg font-semibold transition-colors ${
                            selectedHub === hub
                              ? "bg-teal-50 text-[#16A765] font-bold"
                              : "hover:bg-slate-50 text-slate-700"
                          }`}
                        >
                          {hub}
                        </button>
                      ))}

                      <div className="h-px bg-slate-100 my-1" />

                      <button
                        type="button"
                        onClick={() => {
                          setIsHubDropdownOpen(false);
                          setActiveScreen("MAP");
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg font-bold text-[#16A765] hover:bg-[#E8F7EF] transition-colors"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>View Map & Nearby Depots</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Divider Line */}
                <div className="h-px bg-slate-100 my-2" />

                {/* Bottom Row: Search Input + Teal Magnifying Search Button */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Search medicines, generics, brands..."
                    value={homeSearchDraft}
                    onChange={(e) => setHomeSearchDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && homeSearchDraft.trim()) {
                        setSearchQuery(homeSearchDraft);
                        setActiveScreen("MEDICINES");
                        setHomeSearchDraft("");
                      }
                    }}
                    className="flex-1 text-xs text-slate-800 placeholder-slate-400 bg-transparent focus:outline-none min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!homeSearchDraft.trim()) return;
                      setSearchQuery(homeSearchDraft);
                      setActiveScreen("MEDICINES");
                      setHomeSearchDraft("");
                    }}
                    className="w-8 h-8 rounded-xl bg-[#16A765] hover:bg-[#0F9A5A] text-white flex items-center justify-center shadow-xs active:scale-95 transition-all shrink-0"
                    title="Search Catalog"
                  >
                    <Search className="w-4 h-4 stroke-[2.4]" />
                  </button>
                </div>
              </div>
            </div>

            {/* Brands Section (Heading + Underline + View All + Animated Ticker) */}
            <div className="space-y-2 -mx-4 px-4">
              <div className="flex items-center justify-between">
                <div className="inline-flex flex-col items-start">
                  <span className="text-xs font-bold text-slate-800 tracking-tight">
                    Brands
                  </span>
                  <div className="h-[2px] bg-[#16A765] w-full rounded-full mt-0.5" />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBrandSearchModalQuery("");
                    setIsAllBrandsModalOpen(true);
                  }}
                  className="text-[11px] font-bold text-[#16A765] hover:text-[#0F9A5A] flex items-center gap-0.5 py-0.5 px-2 rounded-full hover:bg-teal-50/80 transition-colors cursor-pointer group"
                  title="View all pharmaceutical brands"
                >
                  <span>View All</span>
                  <ChevronRight className="w-3.5 h-3.5 stroke-[2.5] group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>

              {/* Top Brands Moving Marquee (Animated to the Left) */}
              <div className="-mx-4 overflow-hidden pt-0.5 pb-1.5 relative select-none">
                {/* Soft Gradient Fade on Left & Right Edges */}
                <div className="pointer-events-none absolute left-0 top-0 bottom-0 w-8 bg-gradient-to-r from-white via-white/80 to-transparent z-10" />
                <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-white via-white/80 to-transparent z-10" />

                {/* Ticker Track */}
                <div className="animate-marquee-left flex items-center gap-2.5">
                  {/* 1st copy */}
                  {topBrandList.map((brand, idx) => (
                    <button
                      key={`brand-1-${idx}`}
                      type="button"
                      onClick={() => {
                        setSearchQuery(brand.query);
                        setActiveScreen("MEDICINES");
                      }}
                      className="group inline-flex items-center gap-2 pl-1.5 pr-3.5 h-[34px] rounded-full bg-white hover:bg-teal-50/40 border border-slate-200/80 hover:border-[#16A765]/70 shadow-[0_2px_6px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_10px_rgba(0,0,0,0.12)] text-xs font-semibold text-slate-700 hover:text-[#16A765] transition-all duration-150 active:scale-95 shrink-0 cursor-pointer"
                      title={`Browse ${brand.name}`}
                    >
                      <div className="w-[22px] h-[22px] rounded-full overflow-hidden flex items-center justify-center shrink-0 bg-white ring-1 ring-slate-100 shadow-2xs group-hover:scale-105 transition-transform">
                        <BrandLogo name={brand.name} className="w-full h-full object-contain" />
                      </div>
                      <span className="tracking-tight whitespace-nowrap">{brand.name}</span>
                    </button>
                  ))}
                  {/* 2nd copy (for seamless infinite loop) */}
                  {topBrandList.map((brand, idx) => (
                    <button
                      key={`brand-2-${idx}`}
                      type="button"
                      onClick={() => {
                        setSearchQuery(brand.query);
                        setActiveScreen("MEDICINES");
                      }}
                      className="group inline-flex items-center gap-2 pl-1.5 pr-3.5 h-[34px] rounded-full bg-white hover:bg-teal-50/40 border border-slate-200/80 hover:border-[#16A765]/70 shadow-[0_2px_6px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_10px_rgba(0,0,0,0.12)] text-xs font-semibold text-slate-700 hover:text-[#16A765] transition-all duration-150 active:scale-95 shrink-0 cursor-pointer"
                      aria-hidden="true"
                      tabIndex={-1}
                    >
                      <div className="w-[22px] h-[22px] rounded-full overflow-hidden flex items-center justify-center shrink-0 bg-white ring-1 ring-slate-100 shadow-2xs group-hover:scale-105 transition-transform">
                        <BrandLogo name={brand.name} className="w-full h-full object-contain" />
                      </div>
                      <span className="tracking-tight whitespace-nowrap">{brand.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick Actions Panel */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-800 tracking-tight">Quick Actions</span>
              <div className="bg-white rounded-2xl border border-[#E9EDF0] shadow-[0_4px_12px_-2px_rgba(23,35,59,0.05)] px-2 py-3.5">
                <div className="grid grid-cols-4 gap-y-3.5 gap-x-1">
                  {[
                    {
                      screen: "BUSINESS_ANALYTICS",
                      label: "Dashboard",
                      icon: LayoutDashboard,
                      bg: "bg-[#E8F7EF] text-[#16A765] group-hover:bg-[#D1F0DF]",
                      onClick: () => setActiveScreen("BUSINESS_ANALYTICS"),
                    },
                    {
                      screen: "MEDICINES",
                      label: "Place Order",
                      icon: ShoppingCart,
                      bg: "bg-[#E8F7EF] text-[#16A765] group-hover:bg-[#D1F0DF]",
                      onClick: () => {
                        setSelectedCategory("ALL");
                        setActiveScreen("MEDICINES");
                      },
                    },
                    {
                      screen: "MEDICINES",
                      label: "Offers",
                      icon: Tag,
                      bg: "bg-rose-50 text-rose-600 group-hover:bg-rose-100",
                      onClick: () => setIsOffersModalOpen(true),
                    },
                    {
                      screen: "INVENTORY",
                      label: "Stock Status",
                      icon: Boxes,
                      bg: "bg-slate-100/80 text-slate-600 group-hover:bg-slate-200/70",
                      onClick: () => setIsStockStatusModalOpen(true),
                    },
                    {
                      screen: "ORDERS",
                      label: "Order Status",
                      icon: ClipboardList,
                      bg: "bg-slate-100/80 text-slate-600 group-hover:bg-slate-200/70",
                      onClick: () => setIsOrderStatusModalOpen(true),
                    },
                    {
                      screen: "MEDICINES",
                      label: "Price List",
                      icon: FileText,
                      bg: "bg-slate-100/80 text-slate-600 group-hover:bg-slate-200/70",
                      onClick: () => setIsPriceListModalOpen(true),
                    },
                    {
                      screen: "PROFILE",
                      label: "Credit Limit",
                      icon: CreditCard,
                      bg: "bg-amber-50 text-amber-600 group-hover:bg-amber-100",
                      onClick: () => setIsCreditLimitModalOpen(true),
                    },
                    {
                      screen: "ORDERS",
                      label: "Invoices",
                      icon: Receipt,
                      bg: "bg-slate-100/80 text-slate-600 group-hover:bg-slate-200/70",
                      onClick: () => setIsInvoicesModalOpen(true),
                    },
                    {
                      screen: "INVENTORY",
                      label: "Inventory",
                      icon: Package,
                      bg: "bg-[#E8F7EF] text-[#16A765] group-hover:bg-[#D1F0DF]",
                      onClick: () => setActiveScreen("INVENTORY"),
                    },
                    {
                      screen: "ORDERS",
                      label: "Returns",
                      icon: RotateCcw,
                      bg: "bg-rose-50 text-rose-600 group-hover:bg-rose-100",
                      onClick: () => setIsReturnsModalOpen(true),
                    },
                  ].map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={idx}
                        onClick={item.onClick}
                        className="flex flex-col items-center gap-1 transition-all active:scale-90 group text-center"
                      >
                        <div className={`w-[50px] h-[50px] rounded-2xl flex items-center justify-center transition-colors ${item.bg}`}>
                          <Icon className="w-5 h-5 stroke-[2.2]" />
                        </div>
                        <span className="text-[11px] font-bold text-slate-800 group-hover:text-slate-950 transition-colors leading-tight text-center px-0.5">
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB 2: MEDICINES SEARCH & WHOLESALE POS                           */}
        {/* ----------------------------------------------------------------- */}
        {activeScreen === "MEDICINES" && (
          <div className="p-4 space-y-3 animate-in fade-in duration-150">
            
            {/* Search Bar */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search Napa, Seclo, Esomeprazole, Square..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 text-xs rounded-2xl bg-white border border-slate-200/90 shadow-2xs focus:border-[#16A765] focus:outline-none"
              />
            </div>

            {/* Horizontal Category Filters */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs scrollbar-none">
              {["ALL", "Pain & Fever", "Gastric Care", "Respiratory", "Vitamins", "Antibiotics"].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap transition-colors ${
                    selectedCategory === cat
                      ? "bg-[#16A765] text-white shadow-2xs"
                      : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {isSearchingMedicines && (
              <div className="text-center py-6 text-xs font-bold text-slate-400">Searching the full catalog…</div>
            )}

            {!isSearchingMedicines && searchResults !== null && searchResults.length === 0 && (
              <div className="text-center py-10 space-y-1.5">
                <div className="text-sm font-black text-slate-700">No medicines found</div>
                <p className="text-xs text-slate-500">
                  Try a different brand, generic name, or manufacturer for "{searchQuery}".
                </p>
              </div>
            )}

            {/* Medicine List Cards */}
            <div className="space-y-2">
              {!isSearchingMedicines && filteredMedicines.map((med) => {
                const qtyInCart = cart[med.id] || 0;
                return (
                  <div
                    key={med.id}
                    className="p-3 bg-white rounded-2xl border border-[#E9EDF0] shadow-[0_2px_10px_-2px_rgba(23,35,59,0.06)] hover:shadow-[0_6px_18px_-4px_rgba(22,167,101,0.2)] hover:border-[#16A765]/30 transition-all"
                  >
                    <div className="flex items-start gap-2.5">
                      <MedicineThumb med={med} />

                      <div
                        onClick={() => {
                          const allM = catalogMedicines && catalogMedicines.length > 0 ? catalogMedicines : initialMedicines;
                          const fullMed = allM.find((m) => m.id === med.id) || {
                            id: med.id,
                            code: med.id,
                            brandName: med.name,
                            genericName: med.generic,
                            dosageForm: med.form as any,
                            strength: med.strength,
                            manufacturer: med.company,
                            piecesPerStrip: 10,
                            stripsPerBox: 10,
                            mrpPerPiece: med.unitPrice * 1.2,
                            tradePricePerPiece: med.unitPrice,
                            vatPercentage: 2.4,
                            isActive: true,
                          };
                          setSelectedMedicineForDetail(fullMed as any);
                        }}
                        className="cursor-pointer group flex-1 min-w-0"
                        title="Click to view packaging & chemist margin breakdown"
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-black text-slate-900 group-hover:text-[#16A765] transition-colors">{med.name}</span>
                              <span className="text-[10px] text-slate-500 font-semibold">({med.form})</span>
                            </div>
                            <div className="text-[11px] text-slate-500 leading-tight truncate">{med.generic}</div>
                            <div className="text-[10px] text-[#16A765] font-bold mt-0.5 truncate">{med.company}</div>
                          </div>
                          {med.tradeOffer && (
                            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-[#087F4D] border border-emerald-200 whitespace-nowrap shrink-0">
                              {med.tradeOffer}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100">
                          <div>
                            <span className="text-xs font-black text-slate-900">৳{med.boxPrice}</span>
                            <span className="text-[10px] text-slate-400 ml-1">/ box (৳{med.unitPrice}/pc)</span>
                          </div>

                          {/* Cart Counter Controls */}
                          {qtyInCart > 0 ? (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center gap-2 bg-slate-100 px-2 py-1 rounded-xl border border-slate-200"
                            >
                              <button
                                onClick={() => removeFromCart(med.id)}
                                className="w-5 h-5 rounded-md bg-white text-slate-700 flex items-center justify-center font-black shadow-2xs active:scale-90"
                              >
                                -
                              </button>
                              <span className="text-xs font-black text-slate-900 min-w-[16px] text-center">
                                {qtyInCart}
                              </span>
                              <button
                                onClick={() => addToCart(med.id)}
                                className="w-5 h-5 rounded-md bg-[#16A765] text-white flex items-center justify-center font-black shadow-2xs active:scale-90"
                              >
                                +
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                addToCart(med.id);
                                if (searchResults !== null) setSearchQuery("");
                              }}
                              className="px-3 py-1 rounded-xl bg-gradient-to-r from-[#16A765] to-[#087F4D] hover:brightness-110 text-white text-[11px] font-black flex items-center gap-1 shadow-sm transition-all active:scale-95"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Sticky Cart Summary Button */}
            {totalCartCount > 0 && (
              <div className="sticky bottom-2 bg-white p-3 rounded-2xl border border-slate-200 shadow-xl flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase">
                    {totalCartCount} Boxes Selected
                  </div>
                  <div className="text-sm font-black text-slate-900">
                    ৳{calculateSubtotal()} Subtotal
                  </div>
                </div>
                <button
                  onClick={() => setActiveScreen("CART")}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#16A765] to-[#087F4D] text-white text-xs font-black shadow-md flex items-center gap-1.5 active:scale-95 transition-transform"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span>View Cart ({totalCartCount})</span>
                </button>
              </div>
            )}

          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB 3: NEARBY DEPOTS & GPS ROUTE MAP                             */}
        {/* ----------------------------------------------------------------- */}
        {activeScreen === "MAP" && (
          <div className="p-4 space-y-3 animate-in fade-in duration-150">
            
            <div>
              <h1 className="text-base font-black text-slate-900">Nearby Pharmaceutical Depots</h1>
              <p className="text-xs text-slate-500">Live GPS warehouse inventory near Dhanmondi</p>
            </div>

            {/* Live Interactive Map (Real GPS, Leaflet) */}
            <div className="h-60 sm:h-72 w-full rounded-3xl overflow-hidden border border-slate-200 shadow-xs relative z-0">
              <DistributorMap
                userLocation={nearbyUserLocation}
                distributors={nearbyDistributors}
                selectedDistributorId={selectedDistributorId}
                onSelectDistributor={(d) => setSelectedDistributorId(d.distributor.id)}
                showCoverageRadius={true}
                nearbyPharmacies={nearbyPharmacies}
              />
            </div>

            {/* Depot Cards List */}
            <div className="space-y-2">
              {nearbyDepots.map((depot) => (
                <div
                  key={depot.id}
                  className="p-3.5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-2"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-xs font-black text-slate-900">{depot.name}</div>
                      <div className="text-[11px] text-slate-500">{depot.location}</div>
                    </div>
                    <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      {depot.eta}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-slate-600 font-medium">
                    <span>📍 {depot.distance}</span>
                    <span>📦 {depot.stockCoverage}% Stock Match</span>
                    {depot.coldChain && (
                      <span className="flex items-center gap-1 text-[#16A765] font-bold">
                        <ThermometerSnowflake className="w-3.5 h-3.5" /> Cold-Chain
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => alert(`Calling ${depot.name}: ${depot.phone}`)}
                      className="flex-1 py-1.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1 hover:bg-slate-50 active:scale-95"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#087F4D]" />
                      <span>Call Depot</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveScreen("MEDICINES")}
                      className="flex-1 py-1.5 rounded-xl bg-[#16A765] text-white font-black text-xs flex items-center justify-center gap-1 shadow-xs active:scale-95"
                    >
                      <Package className="w-3.5 h-3.5" />
                      <span>Order Directly</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB 3B: EMERGENCY STOCK BORROW (+BORROW)                          */}
        {/* ----------------------------------------------------------------- */}
        {activeScreen === "BORROW" && (
          <div className="p-4 space-y-4 animate-in fade-in duration-150">
            {/* Header Badge & Title */}
            <div className="flex items-start justify-between">
              <div>
                <h1 className="text-base font-black text-slate-900">Emergency Stock Borrow</h1>
                <p className="text-xs text-slate-500">
                  ইমার্জেন্সি ওষুধ ধার নিন • ১৫–৩০ মিনিটে ডেলিভারি
                </p>
              </div>
              <div className="w-10 h-10 rounded-2xl bg-teal-50 border border-teal-100 flex items-center justify-center text-[#16A765] shadow-xs">
                <Plus className="w-6 h-6 stroke-[3]" />
              </div>
            </div>

            {/* Quick Broadcast / Request Bar */}
            <div className="p-3.5 bg-gradient-to-br from-[#16A765] to-[#087F4D] rounded-3xl text-white shadow-md relative overflow-hidden">
              <div className="relative z-10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black tracking-tight flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-300" />
                    Urgent Lifesaving Item Need?
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/20 font-bold">
                    34 Hubs Active
                  </span>
                </div>
                <p className="text-[11px] text-white/90 leading-tight">
                  পেশেন্টের জন্য জরুরি ওষুধ শেষ? নিকটস্থ ২৪টি রেজিস্টার্ড ফার্মেসি ও এক্সপ্রেস হাবকে সরাসরি রিকোয়েস্ট পাঠান।
                </p>
                <button
                  type="button"
                  onClick={() => setBorrowBroadcastSent(!borrowBroadcastSent)}
                  className="w-full py-2 px-3 rounded-2xl bg-white hover:bg-slate-50 text-slate-900 text-xs font-black shadow-xs active:scale-95 transition-all flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4 stroke-[3] text-[#16A765]" />
                  <span>{borrowBroadcastSent ? "✓ Request Broadcast Sent (24 Notified)" : "Broadcast Emergency Need Now"}</span>
                </button>
              </div>
            </div>

            {/* Active Emergency Borrow Tracking */}
            <div className="p-3.5 bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-xs font-black text-slate-900">Active Borrow #EB-9281</span>
                </div>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-teal-50 text-[#16A765] border border-teal-100">
                  Rider 6 mins away
                </span>
              </div>

              <div className="flex items-start justify-between">
                <div>
                  <div className="text-xs font-extrabold text-slate-900">Clexane 40mg Inj (Enoxaparin)</div>
                  <div className="text-[11px] text-slate-500 font-medium">Quantity: 2 PFS • Sanofi Aventis</div>
                  <div className="text-[11px] text-[#16A765] font-bold mt-0.5">Lender: Popular Pharmacy Dhanmondi-2</div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 block font-medium">Handover OTP</span>
                  <span className="text-xs font-black font-mono tracking-widest bg-slate-100 px-2 py-0.5 rounded-md text-slate-900">
                    4 8 2 1
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                <a
                  href="tel:01712000000"
                  className="flex-1 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95"
                >
                  <Phone className="w-3.5 h-3.5 text-slate-500" />
                  <span>Call Rider</span>
                </a>
                <button
                  type="button"
                  onClick={() => setActiveScreen("ORDERS")}
                  className="flex-1 py-1.5 rounded-xl bg-[#16A765] text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-xs active:scale-95"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Live GPS</span>
                </button>
              </div>
            </div>

            {/* Nearby Verified Pharmacies Ready to Lend */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#16A765]" />
                  Nearby Verified Hubs (Instant Borrow)
                </h2>
                <span className="text-[10px] text-slate-500 font-bold">Dhanmondi Radius</span>
              </div>

              {[
                {
                  id: "pharm-1",
                  name: "Popular Pharmacy Dhanmondi",
                  distance: "350m away",
                  eta: "12 mins",
                  items: [
                    { name: "Insulin Glargine 100IU", qty: "2 units" },
                    { name: "Meropenem 1g IV", qty: "4 vials" },
                  ],
                  rating: 4.9,
                  phone: "01711-223344",
                },
                {
                  id: "pharm-2",
                  name: "Labaid Drug Point",
                  distance: "600m away",
                  eta: "16 mins",
                  items: [
                    { name: "Albumin 20% 50ml", qty: "1 vial" },
                    { name: "Rabies Vaccine (Rabipur)", qty: "3 doses" },
                  ],
                  rating: 4.8,
                  phone: "01722-334455",
                },
                {
                  id: "pharm-3",
                  name: "Green Life Pharma Care",
                  distance: "850m away",
                  eta: "20 mins",
                  items: [
                    { name: "Streptokinase 1.5M IU", qty: "1 vial" },
                    { name: "Hydrocortisone 100mg", qty: "10 vials" },
                  ],
                  rating: 4.9,
                  phone: "01733-445566",
                },
              ].map((hub) => (
                <div
                  key={hub.id}
                  className="p-3 bg-white rounded-2xl border border-slate-200/90 shadow-2xs space-y-2"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-xs font-black text-slate-900">{hub.name}</div>
                      <div className="flex items-center gap-2 text-[10px] text-slate-500 mt-0.5">
                        <span className="flex items-center gap-0.5">
                          <MapPin className="w-3 h-3 text-[#16A765]" />
                          {hub.distance}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-0.5 font-bold text-slate-700">
                          <Clock className="w-3 h-3 text-amber-500" />
                          {hub.eta}
                        </span>
                      </div>
                    </div>
                    <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-black border border-emerald-100">
                      ★ {hub.rating}
                    </span>
                  </div>

                  {/* Available Urgent Items */}
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
                    {hub.items.map((it, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[10px] font-bold"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#16A765]" />
                        {it.name} ({it.qty})
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory("ALL");
                        setActiveScreen("MEDICINES");
                      }}
                      className="flex-1 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-[#16A765] font-black text-xs flex items-center justify-center gap-1 active:scale-95 transition-all"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[3]" />
                      <span>Instant Borrow</span>
                    </button>
                    <a
                      href={`tel:${hub.phone}`}
                      className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 active:scale-95"
                      title="Call Pharmacy"
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>

            {/* How Inter-Pharmacy Stock Borrow Works */}
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 text-[11px] text-slate-600 space-y-1">
              <div className="font-black text-slate-800 text-xs flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#16A765]" />
                How MedSupplyBD Stock Borrow Works:
              </div>
              <p>১. রোগীর জরুরি প্রেসক্রিপশনের ওষুধ আপনার স্টকে না থাকলে আশপাশের ফার্মেসি থেকে ধার নিন।</p>
              <p>২. মেডেলির এক্সপ্রেস রাইডার ১৫-৩০ মিনিটে ডেলিভারি দিয়ে যাবে।</p>
              <p>৩. আগামীকাল ডিস্ট্রিবিউটর ডেলিভারি আসলে ওষুধ ফেরত দিন অথবা ওয়ালেটে স্বয়ংক্রিয় সমন্বয় করুন।</p>
            </div>
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB 4: ORDERS & DUES PAYMENT                                      */}
        {/* ----------------------------------------------------------------- */}
        {activeScreen === "ORDERS" && (
          <div className="p-4 space-y-4 animate-in fade-in duration-150">
            
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-base font-black text-slate-900">Orders & Dispatches</h1>
                <p className="text-xs text-slate-500">Track delivery fleet & settle distributor dues</p>
              </div>
              <button
                type="button"
                onClick={() => setIsOrderStatusModalOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-[#16A765] hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1 shadow-xs active:scale-95 transition-all"
              >
                <Truck className="w-3.5 h-3.5" />
                <span>All Orders</span>
              </button>
            </div>

            {/* Quick Actions Strip */}
            <div className="grid grid-cols-3 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setIsOrderStatusModalOpen(true)}
                className="p-2.5 bg-white rounded-2xl border border-slate-200 hover:border-teal-300 font-bold text-slate-800 shadow-2xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <Clock className="w-3.5 h-3.5 text-[#16A765]" />
                <span>Lifecycle</span>
              </button>
              <button
                type="button"
                onClick={() => setIsInvoicesModalOpen(true)}
                className="p-2.5 bg-white rounded-2xl border border-slate-200 hover:border-teal-300 font-bold text-slate-800 shadow-2xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <Receipt className="w-3.5 h-3.5 text-[#16A765]" />
                <span>Invoices</span>
              </button>
              <button
                type="button"
                onClick={() => setIsReturnsModalOpen(true)}
                className="p-2.5 bg-white rounded-2xl border border-slate-200 hover:border-teal-300 font-bold text-slate-800 shadow-2xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
                <span>Returns</span>
              </button>
            </div>

            {/* Active Order with Live GPS */}
            {activeOrders.map((order) => (
              <div
                key={order.id}
                className="p-4 bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                      Invoice Number
                    </span>
                    <div className="text-sm font-black text-slate-900">{order.id}</div>
                  </div>
                  <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full border bg-teal-50 text-[#16A765] border-teal-200 animate-pulse">
                    In Transit
                  </span>
                </div>

                <div className="text-xs text-slate-600">
                  Dispatched from: <strong>{order.depot}</strong>
                </div>

                {/* Items List in Order */}
                <div className="space-y-1.5 bg-slate-50 p-2.5 rounded-2xl border border-slate-200/80">
                  {order.items.map((it, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs">
                      <span className="text-slate-800 font-semibold">{it.name}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-500">{it.qty} Boxes</span>
                        {it.bonus > 0 && (
                          <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800">
                            +{it.bonus} Free
                          </span>
                        )}
                        <span className="font-bold text-slate-900 ml-1">৳{it.price}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Financials & Payment Dues */}
                <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-500">Total Billed:</span>
                    <span className="font-black text-slate-900 ml-1">৳{order.totalAmount}</span>
                  </div>
                  <div className="text-rose-600 font-bold">
                    Due: ৳{order.dueAmount}
                  </div>
                </div>

                {/* Driver & Call Action */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-700 text-xs">
                      KH
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900">{order.driver}</div>
                      <div className="text-[10px] text-slate-500">{order.vehicle}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => alert(`Calling driver: ${order.driverPhone}`)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1 shadow-xs active:scale-95"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call Driver</span>
                  </button>
                </div>
              </div>
            ))}

            {/* Settle Wholesale Dues Section */}
            <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-black text-slate-900 uppercase">Pay Wholesale Dues</h2>
                  <p className="text-[11px] text-slate-500">Instant bKash, Nagad or Bank settlement</p>
                </div>
                <CreditCard className="w-5 h-5 text-[#16A765]" />
              </div>

              <div className="grid grid-cols-4 gap-2">
                {[
                  { mode: "BKASH", label: "bKash", color: "bg-[#D12053] text-white" },
                  { mode: "NAGAD", label: "Nagad", color: "bg-[#F7941D] text-white" },
                  { mode: "BANK", label: "Bank", color: "bg-[#16A765] text-white" },
                  { mode: "CASH", label: "Cash", color: "bg-emerald-600 text-white" },
                ].map((p) => (
                  <button
                    key={p.mode}
                    onClick={() => setPaymentMethod(p.mode as any)}
                    className={`py-2 rounded-xl text-xs font-black transition-all ${
                      paymentMethod === p.mode
                        ? `${p.color} ring-2 ring-slate-900 shadow-md`
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => alert(`Paid ৳9,850 via ${paymentMethod} to Tejgaon Depot!`)}
                className="w-full py-2.5 rounded-xl bg-[#16A765] text-white text-xs font-black shadow-md active:scale-98 transition-transform"
              >
                Pay ৳9,850 Due via {paymentMethod}
              </button>
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB 5: PHARMACY INVENTORY & NEARBY MAP                            */}
        {/* ----------------------------------------------------------------- */}
        {activeScreen === "INVENTORY" && (
          <div className="p-4 space-y-3.5 animate-in fade-in duration-150">
            {/* Header & Sub-tab Pill Switcher */}
            <div className="space-y-2.5">
              <div className="flex items-start justify-between">
                <div>
                  <h1 className="text-base font-black text-slate-900">Pharmacy Stock & Inventory</h1>
                  <p className="text-xs text-slate-500">Live stock tracking, FEFO batch expiry & nearby supply hubs</p>
                </div>
                <div className="w-9 h-9 rounded-2xl bg-teal-50 border border-teal-100 flex items-center justify-center text-[#16A765] shadow-xs">
                  <Package className="w-5 h-5 stroke-[2.2]" />
                </div>
              </div>

              {/* Segmented Controller: My Stock vs Nearby Map */}
              <div className="grid grid-cols-2 p-1 rounded-2xl bg-slate-100/90 border border-slate-200/80 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setInventorySubTab("STOCK")}
                  className={`py-2 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                    inventorySubTab === "STOCK"
                      ? "bg-white text-slate-900 shadow-xs font-black"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Boxes className="w-4 h-4 text-[#16A765]" />
                  <span>My Stock ({totalStockSkus})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInventorySubTab("NEARBY_MAP");
                    fetchNearbyDistributors();
                  }}
                  className={`py-2 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                    inventorySubTab === "NEARBY_MAP"
                      ? "bg-white text-slate-900 shadow-xs font-black"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <MapPin className="w-4 h-4 text-[#16A765]" />
                  <span>Nearby Map ({nearbyDistributors.length || 8})</span>
                </button>
              </div>
            </div>

            {/* ============================================================= */}
            {/* SUB-VIEW 1: MY PHARMACY STOCK & FEFO BATCHES                  */}
            {/* ============================================================= */}
            {inventorySubTab === "STOCK" && (
              <div className="space-y-3">
                {/* 4 KPI Summary Cards */}
                <div className="grid grid-cols-4 gap-1.5">
                  <div className="p-2.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs text-center">
                    <span className="text-[10px] font-bold text-slate-500 block truncate">Total SKUs</span>
                    <span className="text-sm font-black text-slate-900">{totalStockSkus}</span>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-emerald-50/70 border border-emerald-100 shadow-2xs text-center">
                    <span className="text-[10px] font-bold text-emerald-700 block truncate">In Stock</span>
                    <span className="text-sm font-black text-emerald-800">{inStockCount}</span>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-amber-50/70 border border-amber-100 shadow-2xs text-center">
                    <span className="text-[10px] font-bold text-amber-700 block truncate">Low Stock</span>
                    <span className="text-sm font-black text-amber-800">{lowStockCount}</span>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-rose-50/70 border border-rose-100 shadow-2xs text-center">
                    <span className="text-[10px] font-bold text-rose-700 block truncate">Out/Near</span>
                    <span className="text-sm font-black text-rose-800">{outOfStockCount + nearExpiryCount}</span>
                  </div>
                </div>

                {/* Search Bar */}
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search medicine, generic, batch number..."
                    value={inventorySearchQuery}
                    onChange={(e) => setInventorySearchQuery(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 text-xs rounded-2xl bg-white border border-slate-200 shadow-2xs focus:border-[#16A765] focus:outline-none"
                  />
                  {inventorySearchQuery && (
                    <button
                      type="button"
                      onClick={() => setInventorySearchQuery("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Filter Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs scrollbar-none">
                  {[
                    { id: "ALL", label: `All (${totalStockSkus})` },
                    { id: "IN_STOCK", label: `In Stock (${inStockCount})` },
                    { id: "LOW_STOCK", label: `Low Stock (${lowStockCount})` },
                    { id: "OUT_OF_STOCK", label: `Out of Stock (${outOfStockCount})` },
                    { id: "NEAR_EXPIRY", label: `Near Expiry (${nearExpiryCount})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setInventoryFilter(f.id as any)}
                      className={`px-3 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap transition-colors ${
                        inventoryFilter === f.id
                          ? "bg-[#16A765] text-white shadow-2xs"
                          : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {/* Medicine Stock List */}
                <div className="space-y-2">
                  {filteredInventoryItems.length === 0 ? (
                    <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-slate-500 space-y-2">
                      <Package className="w-8 h-8 text-slate-300 mx-auto" />
                      <div className="text-xs font-bold text-slate-700">No matching medicines found</div>
                      <p className="text-[11px]">Try adjusting your search query or filter</p>
                    </div>
                  ) : (
                    filteredInventoryItems.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 bg-white rounded-2xl border border-slate-200/90 shadow-2xs space-y-2 hover:border-[#16A765]/40 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-black text-slate-900">{item.name}</span>
                              <span className="text-[10px] text-slate-500 font-semibold">({item.strength})</span>
                            </div>
                            <div className="text-[11px] text-slate-500 leading-tight">{item.generic}</div>
                            <div className="text-[10px] text-[#16A765] font-bold mt-0.5">{item.manufacturer}</div>
                          </div>

                          <div className="text-right shrink-0">
                            {item.status === "OUT_OF_STOCK" ? (
                              <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                                OUT OF STOCK
                              </span>
                            ) : item.status === "LOW_STOCK" ? (
                              <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                                LOW STOCK
                              </span>
                            ) : (
                              <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                                IN STOCK
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Available Stock Quantities */}
                        <div className="grid grid-cols-2 gap-2 p-2 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                          <div>
                            <span className="text-[10px] text-slate-400 block font-medium">Available Quantity</span>
                            <span className="font-extrabold text-slate-800">
                              {item.availableBoxes} Boxes <span className="text-slate-500 font-medium">({item.totalUnits} pcs)</span>
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block font-medium">Batch Number</span>
                            <span className="font-mono text-[11px] font-bold text-slate-700 block truncate">
                              {item.batchNumber}
                            </span>
                          </div>
                        </div>

                        {/* Expiry Date & Reorder Footer */}
                        <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px]">
                          <div className="flex items-center gap-1.5">
                            <Clock className={`w-3.5 h-3.5 ${item.isNearExpiry ? "text-rose-500" : "text-slate-400"}`} />
                            <span className={`font-semibold ${item.isNearExpiry ? "text-rose-700 font-bold" : "text-slate-600"}`}>
                              Exp: {item.expiryDate}
                            </span>
                            {item.isNearExpiry && (
                              <span className="px-1.5 py-0.2 rounded-md bg-rose-100 text-rose-800 text-[9px] font-black">
                                FEFO Priority
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedStockForAdjust({
                                  id: `pstk-${item.id}`,
                                  pharmacyId: "pharm-01",
                                  medicineId: item.id,
                                  brandName: item.name,
                                  genericName: item.generic,
                                  batchNumber: item.batchNumber,
                                  quantity: item.availableBoxes,
                                });
                              }}
                              className="px-2 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1 transition-colors"
                            >
                              <span>Adjust</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSearchQuery(item.name);
                                setActiveScreen("MEDICINES");
                              }}
                              className="px-2.5 py-1 rounded-xl bg-teal-50 hover:bg-teal-100 text-[#16A765] font-black text-xs flex items-center gap-1 active:scale-95 transition-all"
                            >
                              <ShoppingCart className="w-3.5 h-3.5" />
                              <span>Reorder SKU</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* ============================================================= */}
            {/* SUB-VIEW 2: NEARBY INVENTORY & INTERACTIVE MAP                */}
            {/* ============================================================= */}
            {inventorySubTab === "NEARBY_MAP" && (
              <div className="space-y-3">
                {/* Location Control Bar */}
                <div className="p-3 bg-emerald-50/70 rounded-2xl border border-emerald-100 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin className="w-4 h-4 text-[#16A765] shrink-0" />
                      <div className="min-w-0">
                        <span className="text-[10px] text-slate-500 font-bold block uppercase tracking-wider">
                          Active Search Location
                        </span>
                        <span className="text-xs font-black text-slate-900 truncate block">
                          {nearbyUserLocation.label}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleDetectGps}
                      disabled={isDetectingGps}
                      className="px-2.5 py-1.5 rounded-xl bg-[#16A765] hover:bg-[#087F4D] text-white text-[11px] font-bold flex items-center gap-1 shadow-xs active:scale-95 transition-all shrink-0"
                      title="Request GPS location permission"
                    >
                      <LocateFixed className={`w-3.5 h-3.5 ${isDetectingGps ? "animate-spin" : ""}`} />
                      <span>{isDetectingGps ? "Detecting..." : "Use GPS"}</span>
                    </button>
                  </div>

                  {/* GPS Permission / Status Message Banner */}
                  {gpsStatusMsg && (
                    <div className="text-[11px] font-medium px-2.5 py-1 rounded-xl bg-white border border-emerald-200 text-slate-700 animate-in fade-in">
                      {gpsStatusMsg}
                    </div>
                  )}

                  {/* Manual Location Presets Selector */}
                  <div className="pt-1 border-t border-emerald-100/70">
                    <div className="text-[10px] font-bold text-slate-500 mb-1">
                      Manual Location Preset Selection (Dhaka):
                    </div>
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs scrollbar-none">
                      {PRESET_DHAKA_LOCATIONS.map((loc) => {
                        const isSelected =
                          nearbyUserLocation.latitude === loc.lat && nearbyUserLocation.longitude === loc.lng;
                        return (
                          <button
                            key={loc.id}
                            type="button"
                            onClick={() => {
                              setNearbyUserLocation({
                                latitude: loc.lat,
                                longitude: loc.lng,
                                label: loc.label,
                              });
                            }}
                            className={`px-2.5 py-1 rounded-xl text-[10px] font-bold whitespace-nowrap transition-colors ${
                              isSelected
                                ? "bg-[#16A765] text-white shadow-2xs"
                                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            {loc.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Medicine Search & Filter Bar */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search medicine to inspect nearby availability (e.g. Napa, Seclo)..."
                      value={nearbySearch}
                      onChange={(e) => setNearbySearch(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 text-xs rounded-2xl bg-white border border-slate-200 shadow-2xs focus:border-[#16A765] focus:outline-none"
                    />
                    {nearbySearch && (
                      <button
                        type="button"
                        onClick={() => setNearbySearch("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Radius and In-Stock Toggles */}
                  <div className="flex items-center justify-between gap-2 overflow-x-auto pb-0.5 text-xs scrollbar-none">
                    <div className="flex items-center gap-1">
                      {[1, 5, 10, 20, 35].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setNearbyRadius(r)}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-colors ${
                            nearbyRadius === r
                              ? "bg-[#16A765] text-white shadow-xs"
                              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          {r} km
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setNearbyInStockOnly(!nearbyInStockOnly)}
                      className={`px-2.5 py-1 rounded-xl text-[10px] font-bold border transition-colors shrink-0 ${
                        nearbyInStockOnly
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {nearbyInStockOnly ? "✓ In-Stock Only" : "All Availability"}
                    </button>
                  </div>
                </div>

                {/* Interactive Leaflet Map Container */}
                <div className="h-60 sm:h-72 w-full rounded-2xl overflow-hidden border border-slate-200 shadow-xs relative z-0">
                  <DistributorMap
                    userLocation={nearbyUserLocation}
                    distributors={nearbyDistributors}
                    selectedDistributorId={selectedDistributorId}
                    onSelectDistributor={(d) => setSelectedDistributorId(d.distributor.id)}
                    showCoverageRadius={true}
                    nearbyPharmacies={nearbyPharmacies}
                  />
                </div>

                {/* Nearby Supply Hubs / Pharmacies List Header */}
                <div className="flex items-center justify-between pt-1">
                  <div className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-[#16A765]" />
                    <span>Nearby Verified Supply Hubs ({nearbyDistributors.length})</span>
                  </div>
                  <span className="text-[10px] text-slate-500 font-bold">
                    Radius: {nearbyRadius} km
                  </span>
                </div>

                {/* Nearby Hubs Cards */}
                <div className="space-y-2">
                  {isLoadingNearby ? (
                    <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-slate-500 space-y-2">
                      <div className="w-6 h-6 border-2 border-[#16A765] border-t-transparent rounded-full animate-spin mx-auto" />
                      <div className="text-xs font-bold text-slate-700">Loading nearby inventory...</div>
                    </div>
                  ) : nearbyDistributors.length === 0 ? (
                    <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-slate-500 space-y-2">
                      <MapPin className="w-8 h-8 text-slate-300 mx-auto" />
                      <div className="text-xs font-bold text-slate-700">No supply hubs found within {nearbyRadius} km</div>
                      <p className="text-[11px]">Expand search radius or try another location preset</p>
                    </div>
                  ) : (
                    nearbyDistributors.map((d) => {
                      const isSelected = selectedDistributorId === d.distributor.id;
                      return (
                        <div
                          key={d.distributor.id}
                          onClick={() => setSelectedDistributorId(d.distributor.id)}
                          className={`p-3 bg-white rounded-2xl border transition-all space-y-2 cursor-pointer ${
                            isSelected
                              ? "border-[#16A765] ring-2 ring-[#16A765]/15 shadow-sm"
                              : "border-slate-200/90 shadow-2xs hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-black text-slate-900">{d.distributor.name}</span>
                              </div>
                              <div className="text-[10px] text-slate-500 leading-tight mt-0.5">{d.distributor.address}</div>
                              <div className="flex items-center gap-2 mt-1">
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-[#16A765]">
                                  <Navigation className="w-3 h-3" />
                                  {d.distanceRoadKm} km
                                </span>
                                <span className="text-slate-300">•</span>
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-slate-600">
                                  <Clock className="w-3 h-3 text-amber-500" />
                                  ~{d.estimatedDriveTimeMinutes} mins
                                </span>
                                {d.distributor.rating && (
                                  <>
                                    <span className="text-slate-300">•</span>
                                    <span className="text-[10px] font-bold text-amber-600">
                                      ★ {d.distributor.rating}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[9px] font-black border border-emerald-200 shrink-0">
                              DGDA Verified
                            </span>
                          </div>

                          {/* Searched Target Medicine Stock or General Availability */}
                          {d.targetMedicineStock ? (
                            <div className="p-2 bg-teal-50/60 rounded-xl border border-teal-100 flex items-center justify-between text-xs">
                              <div>
                                <span className="text-[10px] text-teal-800 font-bold block">
                                  {d.targetMedicineStock.brandName} ({d.targetMedicineStock.strength})
                                </span>
                                <span className="text-xs font-black text-slate-900">
                                  In Stock: {d.targetMedicineStock.availableStockBoxes} Boxes ({d.targetMedicineStock.availableStockPieces} pcs)
                                </span>
                              </div>
                              <div className="text-right">
                                <span className="text-xs font-black text-[#16A765] block">
                                  ৳{d.targetMedicineStock.tradePricePerBox}/box
                                </span>
                                <span className="text-[9px] text-slate-500">Exp: {d.targetMedicineStock.nextBatchExpiry}</span>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between px-2.5 py-1.5 bg-slate-50 rounded-xl text-[11px] text-slate-600">
                              <span>Full Depot Catalog Available:</span>
                              <span className="font-extrabold text-[#16A765]">41,302 SKUs</span>
                            </div>
                          )}

                          {/* Action Buttons */}
                          <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                            <a
                              href={`tel:${d.distributor.contactNo}`}
                              onClick={(e) => e.stopPropagation()}
                              className="py-1.5 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center gap-1 active:scale-95"
                            >
                              <Phone className="w-3.5 h-3.5 text-slate-500" />
                              <span>Call Depot</span>
                            </a>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (d.targetMedicineStock) {
                                  setSearchQuery(d.targetMedicineStock.brandName);
                                }
                                setActiveScreen("MEDICINES");
                              }}
                              className="flex-1 py-1.5 rounded-xl bg-[#16A765] hover:bg-[#087F4D] text-white font-black text-xs flex items-center justify-center gap-1 shadow-xs active:scale-95 transition-all"
                            >
                              <ShoppingCart className="w-3.5 h-3.5" />
                              <span>Order / Borrow Stock</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB 6: NOTIFICATIONS                                              */}
        {/* ----------------------------------------------------------------- */}
        {activeScreen === "NOTIFICATIONS" && (
          <div className="p-4 space-y-3 animate-in fade-in duration-150">
            
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-base font-black text-slate-900">Alerts & Notifications</h1>
                <p className="text-xs text-slate-500">Regulatory, dispatch and scheme updates</p>
              </div>
              <span className="text-[10px] font-bold text-[#16A765] bg-[#E8F7EF] px-2 py-0.5 rounded-full border border-teal-200">
                2 Unread
              </span>
            </div>

            <div className="space-y-2">
              {notificationsList.map((n) => (
                <div
                  key={n.id}
                  className={`p-3.5 rounded-2xl border transition-all ${
                    n.unread
                      ? "bg-white border-teal-300 ring-1 ring-teal-100 shadow-xs"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-900">{n.title}</span>
                    <span className="text-[10px] text-slate-400">{n.time}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    {n.desc}
                  </p>
                </div>
              ))}
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB 7: 5-ROLE REGISTRATION FLOW                                   */}
        {/* ----------------------------------------------------------------- */}
        {activeScreen === "REGISTRATION" && (
          <div className="p-4 space-y-4 animate-in fade-in duration-150">
            
            {/* Step Progress Header */}
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-base font-black text-slate-900">
                  {regStep === 1 && "Choose Account Role"}
                  {regStep === 2 && "Fill Mandatory Details"}
                  {regStep === 3 && "Verify Phone (OTP)"}
                  {regStep === 4 && "Application Submitted"}
                </h1>
                <p className="text-[11px] text-slate-500">
                  {regStep === 1 && "Select the authorized entity you represent"}
                  {regStep === 2 && "DGDA verified credentials required"}
                  {regStep === 3 && "Enter 6-digit cryptographic PIN"}
                  {regStep === 4 && "Track your pending review status"}
                </p>
              </div>
              <span className="text-xs font-black text-[#16A765] bg-[#E8F7EF] px-2 py-1 rounded-full border border-teal-200">
                Step {regStep} of 4
              </span>
            </div>

            {/* Step 1: Role Chooser */}
            {regStep === 1 && (
              <div className="space-y-2">
                {[
                  {
                    role: UserRole.PHARMACY_OWNER,
                    title: "Pharmacy Owner",
                    desc: "Wholesale medicines, trade offers & depot credit",
                    icon: Store,
                    color: "text-blue-600 bg-blue-50",
                  },
                  {
                    role: UserRole.RETAIL_PHARMACY,
                    title: "Retail Pharmacy",
                    desc: "Independent retail chemist shop with prescription POS",
                    icon: Store,
                    color: "text-teal-600 bg-teal-50",
                  },
                  {
                    role: UserRole.PHARMA_COMPANY,
                    title: "Pharmaceutical Company",
                    desc: "DGDA licensed drug manufacturer & primary distributor",
                    icon: Factory,
                    color: "text-violet-600 bg-violet-50",
                  },
                  {
                    role: UserRole.DISTRIBUTOR,
                    title: "Distributor / Depot",
                    desc: "Regional logistics hub with cold-chain warehousing",
                    icon: Truck,
                    color: "text-emerald-600 bg-emerald-50",
                  },
                  {
                    role: UserRole.SALES_REP,
                    title: "Medical Representative (MPO / SR)",
                    desc: "Field officer booking orders from doctors & pharmacies",
                    icon: UserCheck,
                    color: "text-amber-600 bg-amber-50",
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  const isSelected = regRole === item.role;
                  return (
                    <button
                      key={item.role}
                      onClick={() => setRegRole(item.role)}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-start gap-3 ${
                        isSelected
                          ? "bg-white border-[#16A765] ring-2 ring-teal-100 shadow-md"
                          : "bg-white border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className={`w-9 h-9 rounded-xl ${item.color} flex items-center justify-center shrink-0`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="font-black text-xs text-slate-900">{item.title}</span>
                          {isSelected && <CheckCircle2 className="w-4 h-4 text-[#16A765]" />}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                          {item.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}

                <button
                  onClick={() => setRegStep(2)}
                  className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#16A765] to-[#087F4D] text-white font-black text-xs shadow-md shadow-teal-500/20 active:scale-98 transition-transform"
                >
                  Proceed to Role Form
                </button>
              </div>
            )}

            {/* Step 2: Form */}
            {regStep === 2 && (
              <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs space-y-3">
                <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700">
                  <Building2 className="w-4 h-4 text-[#16A765]" />
                  <span>Applying as: <strong>{regRole}</strong></span>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700">Full Name *</label>
                  <input
                    type="text"
                    placeholder="Mahfuzul Islam"
                    value={regFormData.fullName}
                    onChange={(e) => setRegFormData({ ...regFormData, fullName: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:border-[#16A765] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700">Mobile Number (for OTP) *</label>
                  <input
                    type="tel"
                    placeholder="01711-223344"
                    value={regFormData.phone}
                    onChange={(e) => setRegFormData({ ...regFormData, phone: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:border-[#16A765] focus:outline-none"
                  />
                </div>

                {(regRole === UserRole.PHARMACY_OWNER || regRole === UserRole.RETAIL_PHARMACY) && (
                  <>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700">Pharmacy / Shop Name *</label>
                      <input
                        type="text"
                        placeholder="Popular Model Pharmacy"
                        value={regFormData.shopName}
                        onChange={(e) => setRegFormData({ ...regFormData, shopName: e.target.value })}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:border-[#16A765] focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-700">NID Number *</label>
                        <input
                          type="text"
                          placeholder="NID Number"
                          value={regFormData.nidNumber}
                          onChange={(e) => setRegFormData({ ...regFormData, nidNumber: e.target.value })}
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:border-[#16A765] focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-700">Trade License *</label>
                        <input
                          type="text"
                          placeholder="TRAD-XXXX"
                          value={regFormData.tradeLicense}
                          onChange={(e) => setRegFormData({ ...regFormData, tradeLicense: e.target.value })}
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:border-[#16A765] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700">TIN Certificate Number *</label>
                      <input
                        type="text"
                        placeholder="TIN-XXXXXXXXXX"
                        value={regFormData.tinNumber}
                        onChange={(e) => setRegFormData({ ...regFormData, tinNumber: e.target.value })}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:border-[#16A765] focus:outline-none"
                      />
                    </div>
                  </>
                )}

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setRegStep(1)}
                    className="w-1/3 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegStep(3)}
                    className="w-2/3 py-2.5 rounded-xl bg-gradient-to-r from-[#16A765] to-[#087F4D] text-white text-xs font-black shadow-md active:scale-98 transition-transform"
                  >
                    Verify with OTP
                  </button>
                </div>
              </div>
            )}

            {/* Step 3: OTP */}
            {regStep === 3 && (
              <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs space-y-4 text-center">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#16A765] flex items-center justify-center mx-auto">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-slate-900">Enter Verification Code</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Sent to <strong>01711-223344</strong>
                  </p>
                </div>

                <div className="flex justify-center gap-1.5">
                  {[0, 1, 2, 3, 4, 5].map((idx) => (
                    <input
                      key={idx}
                      id={`otp-box-${idx}`}
                      type="text"
                      maxLength={1}
                      value={otpCode[idx] || ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        const updated = [...otpCode];
                        updated[idx] = val;
                        setOtpCode(updated);
                        if (val && idx < 5) {
                          const next = document.getElementById(`otp-box-${idx + 1}`);
                          if (next) next.focus();
                        }
                      }}
                      className="w-10 h-12 text-center text-lg font-black rounded-xl border-2 border-slate-200 focus:border-[#16A765] focus:outline-none"
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setOtpCode(["2", "5", "9", "9", "5", "3"])}
                  className="text-[11px] font-bold text-[#16A765] hover:underline block mx-auto"
                >
                  Auto-fill Demo Code (259953)
                </button>

                <button
                  type="button"
                  onClick={handleCompleteRegistration}
                  className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#16A765] to-[#087F4D] text-white font-black text-xs shadow-md active:scale-98 transition-transform"
                >
                  Confirm & Submit Registration
                </button>
              </div>
            )}

            {/* Step 4: Tracking Receipt */}
            {regStep === 4 && (
              <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-md text-center space-y-4 animate-in zoom-in-95">
                <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>

                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Application Tracking Number
                  </span>
                  <div className="text-xl font-mono font-black text-slate-900 mt-1">
                    {registrationTrackingId}
                  </div>
                </div>

                <div className="inline-block px-3 py-1 rounded-full text-xs font-black uppercase bg-amber-50 text-amber-700 border border-amber-200">
                  Status: PENDING_VERIFICATION
                </div>

                <p className="text-xs text-slate-500 leading-relaxed">
                  Your <strong>{regRole}</strong> registration application has been received and queued for DGDA premises audit.
                </p>

                <button
                  onClick={() => setActiveScreen("DASHBOARD")}
                  className="w-full py-3 rounded-2xl bg-[#16A765] text-white font-black text-xs shadow-md active:scale-98 transition-transform"
                >
                  Enter Mobile Dashboard as {regRole}
                </button>
              </div>
            )}

          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB 8: PROFILE & CREDENTIALS                                      */}
        {/* ----------------------------------------------------------------- */}
        {activeScreen === "PROFILE" && (
          <div className="p-4 space-y-4 animate-in fade-in duration-150">
            
            {/* Profile Header */}
            <div className="p-4 bg-white rounded-3xl border border-slate-200 shadow-xs flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#16A765] to-[#087F4D] text-white flex items-center justify-center font-black text-lg shadow-md">
                MI
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-black text-slate-900">{userProfile.name}</span>
                  <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded bg-emerald-50 text-[#087F4D] border border-emerald-200">
                    Verified
                  </span>
                </div>
                <div className="text-xs text-slate-500">{userProfile.pharmacyName}</div>
                <div className="text-[11px] text-[#16A765] font-bold">{userProfile.phone}</div>
              </div>
            </div>

            {/* Credit Facilities Progress Card */}
            <div className="p-4 bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#16A765]" />
                  <h2 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Wholesale Credit Facilities
                  </h2>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  DGDA Authorized
                </span>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 font-medium">Used Credit (৳{userProfile.outstandingDue.toLocaleString()})</span>
                  <span className="font-bold text-slate-800">
                    {Math.round((userProfile.outstandingDue / userProfile.creditLimit) * 100)}% Used
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-teal-500 to-[#16A765] rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.round((userProfile.outstandingDue / userProfile.creditLimit) * 100))}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] pt-0.5">
                  <span className="text-slate-400">Total Limit: ৳{userProfile.creditLimit.toLocaleString()}</span>
                  <span className="text-emerald-700 font-black">
                    Available: ৳{(userProfile.creditLimit - userProfile.outstandingDue).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Credentials Card */}
            <div className="p-4 bg-white rounded-3xl border border-slate-200 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                  DGDA & Trade Verification
                </h2>
                <button
                  type="button"
                  onClick={() => setIsEditComplianceOpen(true)}
                  className="text-[11px] font-bold text-[#16A765] hover:underline cursor-pointer"
                >
                  Edit Regulatory Info
                </button>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Operational Role</span>
                  <span className="font-black text-slate-900">{activeRole}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">DGDA Drug License</span>
                  <span className="font-mono font-bold text-slate-900">{userProfile.dgdaLicense}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Trade License No</span>
                  <span className="font-mono font-bold text-slate-900">{userProfile.tradeLicense}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">e-TIN Number</span>
                  <span className="font-mono font-bold text-slate-900">{userProfile.tin}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Store Geolocation</span>
                  <span className="font-mono font-bold text-emerald-700">23.7465° N, 90.3760° E (Verified)</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Premises Address</span>
                  <span className="font-medium text-slate-700 text-right max-w-[180px]">{userProfile.address}</span>
                </div>
              </div>
            </div>

            {/* Emergency Hotline */}
            <div className="p-4 bg-white rounded-3xl border border-slate-200 shadow-xs space-y-2.5">
              <h2 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                Support & Emergency Hotlines
              </h2>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50">
                  <span>MedGo 24/7 B2B Dispatch Helpline</span>
                  <span className="font-black text-[#16A765]">16263</span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50">
                  <span>DGDA Central Regulatory Cell</span>
                  <span className="font-black text-[#087F4D]">02-9556633</span>
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <button
                onClick={() => setIsAuthModalOpen(true)}
                className="w-full py-2.5 rounded-2xl bg-[#16A765] hover:bg-[#087F4D] text-white text-xs font-bold shadow-xs active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <UserCheck className="w-4 h-4" />
                <span>Sign In with Mobile OTP / Switch Role</span>
              </button>

              <button
                onClick={() => setActiveScreen("REGISTRATION")}
                className="w-full py-2.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold active:scale-95 transition-transform cursor-pointer"
              >
                Register Another Business Entity
              </button>

              {isAuthenticated && (
                <button
                  onClick={async () => {
                    await authLogout();
                    setActiveScreen("DASHBOARD");
                  }}
                  className="w-full py-2.5 rounded-2xl border border-rose-200 bg-rose-50/60 hover:bg-rose-100 text-rose-700 text-xs font-bold active:scale-95 transition-transform flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Sign Out of Session</span>
                </button>
              )}
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB 9: WHOLESALE CART & CHECKOUT                                  */}
        {/* ----------------------------------------------------------------- */}
        {activeScreen === "CART" && (
          <div className="p-4 space-y-3.5 animate-in fade-in duration-150 pb-20">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-base font-black text-slate-900">Wholesale Cart</h1>
                <p className="text-xs text-slate-500">
                  {totalCartCount > 0
                    ? `${totalCartCount} boxes selected from verified depots`
                    : "Your cart is currently empty"}
                </p>
              </div>
              <div className="w-9 h-9 rounded-2xl bg-teal-50 border border-teal-100 flex items-center justify-center text-[#16A765] shadow-xs">
                <ShoppingCart className="w-5 h-5 stroke-[2.2]" />
              </div>
            </div>

            {totalCartCount === 0 ? (
              <div className="p-8 text-center bg-white rounded-3xl border border-slate-200/90 shadow-2xs space-y-3 my-4">
                <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
                  <ShoppingCart className="w-7 h-7" />
                </div>
                <div>
                  <div className="text-sm font-black text-slate-800">Your Cart is Empty</div>
                  <p className="text-xs text-slate-500 mt-1 max-w-[240px] mx-auto">
                    Browse the catalog to add wholesale medicines from verified depots to your cart.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveScreen("MEDICINES")}
                  className="px-4 py-2 rounded-xl bg-[#16A765] hover:bg-[#087F4D] text-white font-black text-xs shadow-xs active:scale-95 transition-all inline-flex items-center gap-1.5"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Explore Medicines</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Cart Items Grouped by Pharmaceutical Company */}
                <div className="space-y-2.5">
                  {Object.entries(
                    Object.entries(cart).reduce<Record<string, Array<{ medId: string; qty: number; med: (typeof medicineList)[0] }>>>((acc, [medId, qty]) => {
                      if (qty <= 0) return acc;
                      const med = medicineCache[medId] || medicineList.find((m) => m.id === medId);
                      if (!med) return acc;
                      const company = med.company || "Direct Depot Supply";
                      if (!acc[company]) acc[company] = [];
                      acc[company].push({ medId, qty, med });
                      return acc;
                    }, {})
                  ).map(([company, items]) => {
                    const minOrder = company.includes("Beximco") ? 2000 : company.includes("Square") ? 2000 : 1500;
                    const companySubtotal = items.reduce((sum, item) => sum + item.med.unitPrice * 10 * item.qty, 0);
                    const isMovMet = companySubtotal >= minOrder;

                    return (
                      <div key={company} className="p-3 bg-white rounded-2xl border border-slate-200/90 shadow-2xs space-y-2">
                        {/* Company Header & Subtotal */}
                        <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                          <div className="flex items-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full ${isMovMet ? "bg-[#16A765]" : "bg-amber-500"}`} />
                            <span className="text-xs font-black text-slate-900">{company}</span>
                          </div>
                          <div className="text-right">
                            <span className="text-[11px] font-extrabold text-[#16A765]">
                              ৳{companySubtotal.toFixed(0)} ({items.length} SKUs)
                            </span>
                            {!isMovMet && (
                              <div className="text-[9px] text-amber-600 font-bold">
                                Add ৳{(minOrder - companySubtotal).toFixed(0)} for min order
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Company Line Items */}
                        <div className="space-y-1.5">
                          {items.map(({ medId, qty, med }) => {
                            const itemTotal = med.unitPrice * 10 * qty;
                            const bonusQty = Math.floor(qty / 10);
                            return (
                              <div
                                key={medId}
                                className="p-2 bg-slate-50/80 rounded-xl flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="font-black text-slate-900 truncate">{med.name}</div>
                                  <div className="text-[10px] text-slate-500 mt-0.5">
                                    ৳{itemTotal.toFixed(0)} <span className="text-slate-400">(৳{med.unitPrice * 10}/box)</span>
                                    {bonusQty > 0 ? (
                                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold border border-emerald-200 text-[9px]">
                                        🎁 Scheme: +{bonusQty} Strip Free
                                      </span>
                                    ) : med.tradeOffer ? (
                                      <span className="ml-1.5 px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 font-bold border border-amber-200 text-[9px]">
                                        {med.tradeOffer}
                                      </span>
                                    ) : null}
                                  </div>
                                </div>

                                {/* Stepper */}
                                <div className="flex items-center gap-1.5 bg-white px-2 py-0.5 rounded-lg border border-slate-200 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => removeFromCart(med.id)}
                                    className="w-4 h-4 rounded text-slate-600 hover:text-slate-900 flex items-center justify-center font-bold text-xs"
                                  >
                                    -
                                  </button>
                                  <span className="text-xs font-black text-slate-900 min-w-[16px] text-center">
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => addToCart(med.id)}
                                    className="w-4 h-4 rounded text-[#16A765] font-black flex items-center justify-center text-xs"
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Bill Breakdown Card */}
                <div className="p-3.5 bg-white rounded-2xl border border-slate-200/90 shadow-2xs space-y-2 text-xs">
                  <div className="font-black text-slate-900 text-xs pb-1 border-b border-slate-100 flex items-center justify-between">
                    <span>Order Bill Summary</span>
                    <span className="text-[10px] font-bold text-slate-400">B2B Wholesale</span>
                  </div>

                  <div className="flex items-center justify-between text-slate-600">
                    <span>Items Subtotal ({totalCartCount} boxes)</span>
                    <span className="font-bold text-slate-900">৳{calculateSubtotal().toFixed(0)}</span>
                  </div>

                  <div className="flex items-center justify-between text-emerald-600">
                    <span>DGDA Wholesale Scheme Discount (3%)</span>
                    <span className="font-bold">-৳{(calculateSubtotal() * 0.03).toFixed(0)}</span>
                  </div>

                  <div className="flex items-center justify-between text-slate-600">
                    <span>Depot Delivery Fee</span>
                    <span className="font-bold text-emerald-600">FREE</span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-black text-slate-900">Total Payable Amount</span>
                    <span className="text-base font-black text-[#16A765]">
                      ৳{(calculateSubtotal() * 0.97).toFixed(0)}
                    </span>
                  </div>
                </div>

                {/* Payment Method Selector */}
                <div className="p-3 bg-white rounded-2xl border border-slate-200/90 shadow-2xs space-y-2">
                  <div className="text-xs font-black text-slate-900">Select Payment Terms</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "CASH", label: "Cash on Delivery" },
                      { id: "BANK", label: "15-Day Credit" },
                      { id: "BKASH", label: "bKash B2B" },
                    ].map((pm) => (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id as any)}
                        className={`p-2 rounded-xl text-center border text-[10px] font-bold transition-all ${
                          paymentMethod === pm.id
                            ? "bg-teal-50 border-[#16A765] text-[#16A765] ring-1 ring-[#16A765]/20 font-black"
                            : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        <div>{pm.label}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Checkout Button */}
                <button
                  type="button"
                  disabled={isCheckingOut}
                  onClick={async () => {
                    setIsCheckingOut(true);
                    try {
                      const payloadItems = Object.entries(cart)
                        .filter(([_, q]) => q > 0)
                        .map(([medicineId, orderedQty]) => ({
                          medicineId,
                          orderedUnit: "BOX" as const,
                          orderedQty,
                        }));

                      const res = await fetch("/api/orders/checkout", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          pharmacyId: "pharm-01",
                          items: payloadItems,
                          paymentMethod,
                          deliveryNotes: "Wholesale Mobile Order via MedGo B2B Portal",
                        }),
                      });

                      const data = await res.json();
                      if (data.success) {
                        alert(
                          data.isMultiCompany
                            ? `✓ Multi-Company Orders Created!\n\n${data.companyOrders.map((o: any) => `• ${o.companyName}: #${o.orderNumber} (৳${o.netPayableAmount})`).join("\n")}\n\nGrand Total: ৳${data.consolidatedSummary?.grandTotal}`
                            : `✓ Order #${data.data?.orderNumber || "CONFIRMED"} placed successfully with FEFO batch allocation!`
                        );
                        setCart({});
                        setActiveScreen("ORDERS");
                      } else {
                        alert(data.error || "Failed to place order.");
                      }
                    } catch (err: any) {
                      alert(err.message || "Failed to submit checkout.");
                    } finally {
                      setIsCheckingOut(false);
                    }
                  }}
                  className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#16A765] to-[#087F4D] hover:from-[#087F4D] hover:to-[#087F4D] text-white font-black text-xs shadow-md shadow-[#16A765]/25 flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-50"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span>
                    {isCheckingOut
                      ? "Decomposing & Processing Orders..."
                      : `Confirm Wholesale Order (৳${(calculateSubtotal() * 0.97).toFixed(0)})`}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB 10: BUSINESS ANALYTICS & EXECUTIVE INTELLIGENCE               */}
        {/* ----------------------------------------------------------------- */}
        {activeScreen === "BUSINESS_ANALYTICS" && (
          <BusinessAnalyticsScreen
            onBack={() => setActiveScreen("DASHBOARD")}
            onNavigateToMap={() => setActiveScreen("MAP")}
            onNavigateToCart={() => setActiveScreen("CART")}
            onOpenAuth={() => setIsAuthModalOpen(true)}
          />
        )}

      </main>

          {/* =================================================================== */}
          {/* 3. NATIVE MOBILE APP BOTTOM NAVIGATION BAR                          */}
          {/* =================================================================== */}
          <nav className="absolute bottom-0 left-0 right-0 z-40 bg-white sm:rounded-b-[40px] border-t border-slate-200/90 px-3 pt-2 pb-1.5 flex flex-col">
            <div className="flex items-center justify-around w-full">
              {[
                { tab: "DASHBOARD", label: "Home", icon: HomeNavIcon },
                { tab: "MEDICINES", label: "Explore", icon: Search },
                { tab: "BORROW", label: "Borrow", icon: Plus },
                { tab: "INVENTORY", label: "Inventory", icon: Package },
                { tab: "PROFILE", label: "Profile", icon: User },
              ].map((item) => {
                const Icon = item.icon;
                const isCurrent = activeScreen === item.tab;

                if (item.tab === "BORROW") {
                  return (
                    <button
                      key={item.tab}
                      type="button"
                      onClick={() => setActiveScreen("BORROW")}
                      className="flex flex-col items-center relative px-2 active:scale-95 transition-all group"
                      title="Emergency Stock Borrow (+Borrow)"
                    >
                      <div className="relative -mt-[38px] mb-1">
                        <div
                          className={`w-12 h-12 rounded-full flex items-center justify-center text-white shadow-lg border-[3.5px] border-white transition-all ${
                            isCurrent
                              ? "bg-[#16A765] shadow-[#16A765]/45 ring-2 ring-[#16A765]/30 scale-105"
                              : "bg-[#16A765] hover:bg-[#0F9A5A] shadow-[#16A765]/35"
                          }`}
                        >
                          <Icon className="w-6 h-6 stroke-[3]" />
                        </div>
                      </div>
                      <span
                        className={`text-[10px] tracking-tight transition-colors ${
                          isCurrent
                            ? "text-[#16A765] font-black"
                            : "text-slate-600 font-bold group-hover:text-slate-900"
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                  );
                }

                return (
                  <button
                    key={item.tab}
                    type="button"
                    onClick={() => setActiveScreen(item.tab as MobileScreen)}
                    className={`flex flex-col items-center gap-0.5 py-0.5 px-2.5 rounded-xl transition-all relative ${
                      isCurrent
                        ? "text-[#16A765] font-extrabold"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    <div className="relative">
                      <Icon className={`w-5 h-5 ${isCurrent ? "stroke-[2.2]" : "stroke-[1.8]"}`} />
                      {item.badge !== undefined && (
                        <span className="absolute -top-1.5 -right-2 px-1 rounded-full bg-[#16A765] text-white text-[8px] font-black">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] tracking-tight">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Android / iPhone Bottom Gesture Pill */}
            <div className="w-28 h-1 bg-slate-300 rounded-full mx-auto mt-2 mb-0.5" />
          </nav>

          {/* =============================================================== */}
          {/* ALL PHARMACEUTICAL BRANDS MODAL / BOTTOM SHEET                  */}
          {/* =============================================================== */}
          {isAllBrandsModalOpen && (
            <div className="absolute inset-0 z-50 flex flex-col justify-end sm:justify-center animate-in fade-in duration-200">
              {/* Backdrop */}
              <div
                onClick={() => setIsAllBrandsModalOpen(false)}
                className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs cursor-pointer"
              />

              {/* Sheet Container */}
              <div className="relative w-full max-h-[90%] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col z-10 animate-in slide-in-from-bottom-8 duration-200 overflow-hidden border border-slate-100">
                {/* Mobile Drag Handle */}
                <div className="pt-2 pb-1 flex justify-center sm:hidden">
                  <div className="w-10 h-1 rounded-full bg-slate-300" />
                </div>

                {/* Header */}
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-teal-50 flex items-center justify-center text-[#16A765] font-black border border-teal-100 shadow-2xs">
                      <Building2 className="w-4 h-4 stroke-[2.2]" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900 leading-tight">All Brands</h3>
                        <span className="text-[10px] font-black text-[#16A765] bg-teal-50 border border-teal-200 px-1.5 py-0.2 rounded-full">
                          {topBrandList.length} Brands
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 font-medium">Licensed Pharmaceutical Manufacturers</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setIsAllBrandsModalOpen(false)}
                    className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                    title="Close"
                  >
                    <X className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </div>

                {/* Search Bar */}
                <div className="p-3 bg-white border-b border-slate-100">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search company (Square, Incepta, Beximco...)"
                      value={brandSearchModalQuery}
                      onChange={(e) => setBrandSearchModalQuery(e.target.value)}
                      className="w-full pl-8 pr-7 py-2 text-xs rounded-xl bg-slate-50 border border-slate-200/90 focus:bg-white focus:border-[#16A765] focus:outline-none transition-colors"
                      autoFocus
                    />
                    {brandSearchModalQuery && (
                      <button
                        onClick={() => setBrandSearchModalQuery("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Brands Grid */}
                <div className="p-3 overflow-y-auto max-h-[62vh] space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    {topBrandList
                      .filter((brand) =>
                        brand.name.toLowerCase().includes(brandSearchModalQuery.toLowerCase()) ||
                        (brand.fullName && brand.fullName.toLowerCase().includes(brandSearchModalQuery.toLowerCase())) ||
                        brand.query.toLowerCase().includes(brandSearchModalQuery.toLowerCase())
                      )
                      .map((brand, idx) => (
                        <button
                          key={`modal-brand-${idx}`}
                          onClick={() => {
                            setSearchQuery(brand.query);
                            setActiveScreen("MEDICINES");
                            setIsAllBrandsModalOpen(false);
                          }}
                          className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200/80 hover:border-[#16A765] bg-white hover:bg-teal-50/40 shadow-2xs hover:shadow-xs transition-all duration-150 group text-left cursor-pointer active:scale-95"
                          title={`Browse ${brand.name}`}
                        >
                          <div className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center shrink-0 bg-white ring-1 ring-slate-100 shadow-2xs group-hover:scale-105 transition-transform">
                            <BrandLogo name={brand.name} className="w-full h-full object-contain" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="text-xs font-bold text-slate-800 group-hover:text-[#16A765] transition-colors truncate">
                              {brand.name}
                            </h4>
                            <p className="text-[10px] text-slate-400 font-medium truncate">
                              {brand.products || "Pharma"}
                            </p>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#16A765] group-hover:translate-x-0.5 transition-all shrink-0" />
                        </button>
                      ))}
                  </div>

                  {/* Empty Search Result */}
                  {topBrandList.filter((b) =>
                    b.name.toLowerCase().includes(brandSearchModalQuery.toLowerCase()) ||
                    (b.fullName && b.fullName.toLowerCase().includes(brandSearchModalQuery.toLowerCase()))
                  ).length === 0 && (
                    <div className="py-8 text-center text-slate-400">
                      <Building2 className="w-8 h-8 mx-auto mb-2 stroke-[1.5] text-slate-300" />
                      <p className="text-xs font-semibold text-slate-600">No brand found</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">No manufacturer matches "{brandSearchModalQuery}"</p>
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 font-medium">{topBrandList.length} Top Brands Available</span>
                  <button
                    onClick={() => {
                      setSearchQuery("");
                      setActiveScreen("MEDICINES");
                      setIsAllBrandsModalOpen(false);
                    }}
                    className="font-bold text-[#16A765] hover:underline"
                  >
                    View All Medicines →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MedGo Pharmaceutical Authentication & OTP Modal */}
          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={() => setIsAuthModalOpen(false)}
            defaultRole={activeRole}
            onSuccess={() => {
              setActiveScreen("DASHBOARD");
            }}
            onSignUpClick={() => setActiveScreen("REGISTRATION")}
          />

          {/* Trade Offers Hub Modal */}
          <OffersHubModal
            isOpen={isOffersModalOpen}
            onClose={() => setIsOffersModalOpen(false)}
            onClaimOffer={(medId, qty) => {
              addToCart(medId, qty);
            }}
          />

          {/* Company Depot Stock Status Modal */}
          <CompanyStockStatusModal
            isOpen={isStockStatusModalOpen}
            onClose={() => setIsStockStatusModalOpen(false)}
            onSelectToOrder={() => {
              setIsStockStatusModalOpen(false);
              setActiveScreen("MEDICINES");
            }}
            onAddToCart={(medId, qty) => {
              addToCart(medId, qty);
            }}
          />

          {/* Order Tracking & Lifecycle Modal */}
          <OrderStatusModal
            isOpen={isOrderStatusModalOpen}
            onClose={() => setIsOrderStatusModalOpen(false)}
            onOpenInvoice={() => {
              setIsOrderStatusModalOpen(false);
              setIsInvoicesModalOpen(true);
            }}
            onOpenReturn={() => {
              setIsOrderStatusModalOpen(false);
              setIsReturnsModalOpen(true);
            }}
          />

          {/* Price List Modal */}
          <PriceListModal
            isOpen={isPriceListModalOpen}
            onClose={() => setIsPriceListModalOpen(false)}
            onAddToCart={(medId, qty) => {
              addToCart(medId, qty);
            }}
          />

          {/* Wholesale Credit Facility Modal */}
          <CreditLimitModal
            isOpen={isCreditLimitModalOpen}
            onClose={() => setIsCreditLimitModalOpen(false)}
          />

          {/* Commercial Invoices Modal */}
          <InvoicesModal
            isOpen={isInvoicesModalOpen}
            onClose={() => setIsInvoicesModalOpen(false)}
          />

          {/* Returns & Refund Claims Modal */}
          <ReturnsManagerModal
            isOpen={isReturnsModalOpen}
            onClose={() => setIsReturnsModalOpen(false)}
          />

          {/* Medicine Detail Modal */}
          <MedicineDetailModal
            medicine={selectedMedicineForDetail}
            isOpen={!!selectedMedicineForDetail}
            onClose={() => setSelectedMedicineForDetail(null)}
            onAddToCart={(medId, qty) => {
              addToCart(medId, qty);
            }}
          />

          {/* Physical Stock Adjust Modal */}
          <StockAdjustModal
            stockItem={selectedStockForAdjust}
            isOpen={!!selectedStockForAdjust}
            onClose={() => setSelectedStockForAdjust(null)}
            onSuccess={() => {
              // Stock updated
            }}
          />

          {/* DGDA Compliance & Geolocation Edit Modal */}
          {isEditComplianceOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
              <div className="relative w-full max-w-sm bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden">
                <div className="bg-[#16A765] p-4 text-white flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5" />
                    <span className="font-bold text-sm">DGDA Compliance & Geolocation</span>
                  </div>
                  <button
                    onClick={() => {
                      setIsEditComplianceOpen(false);
                      setComplianceMsg(null);
                    }}
                    className="p-1 rounded-full hover:bg-white/10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 space-y-3 text-xs">
                  {complianceMsg && (
                    <div
                      className={`p-2.5 rounded-xl border font-medium ${
                        complianceMsg.isError
                          ? "bg-rose-50 text-rose-700 border-rose-200"
                          : "bg-emerald-50 text-emerald-800 border-emerald-200"
                      }`}
                    >
                      {complianceMsg.text}
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      DGDA Drug License Number
                    </label>
                    <input
                      type="text"
                      value={editLicenseNo}
                      onChange={(e) => setEditLicenseNo(e.target.value)}
                      placeholder="DL-DHK-2024-8841"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-teal-500"
                    />
                    <p className="text-[10px] text-slate-400 mt-0.5">Format: DL-DHK-YYYY-XXXX or DGDA-PH-XXXX</p>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Registered Pharmacist in Charge
                    </label>
                    <input
                      type="text"
                      value={editPharmacist}
                      onChange={(e) => setEditPharmacist(e.target.value)}
                      placeholder="Pharmacist Name, B.Pharm"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-teal-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Latitude</label>
                      <input
                        type="text"
                        value={editLat}
                        onChange={(e) => setEditLat(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Longitude</label>
                      <input
                        type="text"
                        value={editLng}
                        onChange={(e) => setEditLng(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (navigator.geolocation) {
                        navigator.geolocation.getCurrentPosition((pos) => {
                          setEditLat(pos.coords.latitude.toFixed(6));
                          setEditLng(pos.coords.longitude.toFixed(6));
                        });
                      }
                    }}
                    className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5 text-teal-600" />
                    <span>Detect Device GPS Coordinates</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveCompliance}
                    disabled={isSavingCompliance}
                    className="w-full py-2.5 bg-[#16A765] hover:bg-[#087F4D] text-white font-bold rounded-xl shadow-xs active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {isSavingCompliance ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>Save & Validate DGDA License</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
