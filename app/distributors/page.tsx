"use client";

import React, { useState, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import {
  MapPin,
  Search,
  Navigation,
  Building2,
  Package,
  Layers,
  ArrowRight,
  AlertCircle,
  ShoppingCart,
  List,
  Map as MapIcon,
  LocateFixed,
  X,
  Check,
  Truck,
  ShieldCheck,
  Star,
  Plus,
  ChevronDown,
  Clock,
  User,
  Wallet,
} from "lucide-react";
import {
  IDistributorSearchResult,
  IDistributorMedicineInventory,
  ILiveDeliveryVehicle,
  PackagingUnit,
  OrderStatus,
} from "@/types/domain";
import { LiveTrackingModal } from "@/components/distributors/LiveTrackingModal";
import { useApp } from "@/lib/context/AppContext";

// Dynamic import of Leaflet Map to avoid Next.js SSR window errors
const DistributorMap = dynamic(
  () => import("@/components/map/DistributorMap").then((mod) => mod.DistributorMap),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[450px] rounded-2xl bg-slate-100 flex flex-col items-center justify-center text-slate-500 gap-3 border border-slate-200">
        <div className="w-8 h-8 border-3 border-[#16A765] border-t-transparent rounded-full animate-spin"></div>
        <span className="text-xs font-bold text-slate-600">Initializing Interactive Leaflet Map...</span>
      </div>
    ),
  }
);

// Location Presets across Dhaka metropolitan area
const PRESET_LOCATIONS = [
  { id: "pharm-01", label: "Green Care Pharmacy (Dhanmondi Central)", lat: 23.7465, lng: 90.376 },
  { id: "pharm-02", label: "Popular Medico (Shamoli / Mirpur Rd)", lat: 23.7705, lng: 90.364 },
  { id: "pharm-03", label: "Khidmah Pharma Care (Uttara Sector 4)", lat: 23.865, lng: 90.399 },
  { id: "loc-tejgaon", label: "Tejgaon Industrial Zone Hub", lat: 23.764, lng: 90.391 },
  { id: "loc-motijheel", label: "Motijheel Commercial District", lat: 23.731, lng: 90.417 },
  { id: "loc-mirpur", label: "Mirpur-10 Circle", lat: 23.807, lng: 90.368 },
];

const RADIUS_OPTIONS = [
  { value: 1, label: "1 km" },
  { value: 5, label: "5 km" },
  { value: 10, label: "10 km" },
  { value: 20, label: "20 km" },
  { value: 50, label: "50 km" },
  { value: 0, label: "All Covered" },
];

export default function DistributorsMapPage() {
  const { currentPharmacy, addToCart, setIsQuickOrderOpen, orders } = useApp();

  // Location State
  const [userLocation, setUserLocation] = useState({
    latitude: 23.7465,
    longitude: 90.376,
    label: currentPharmacy?.tradeName || "Green Care Pharmacy (Dhanmondi)",
  });
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Filters State
  const [selectedRadius, setSelectedRadius] = useState<number>(20);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedMedicineId, setSelectedMedicineId] = useState<string | null>(null);
  const [selectedMedicineName, setSelectedMedicineName] = useState<string | null>(null);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<"distance" | "price" | "stock" | "delivery">("distance");
  const [viewMode, setViewMode] = useState<"map" | "list">("map");
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [showLocationMenu, setShowLocationMenu] = useState(false);
  const [showRadiusMenu, setShowRadiusMenu] = useState(false);
  const [showSortMenu, setShowSortMenu] = useState(false);

  // Depot/location search (separate from the global medicine search in the
  // navbar) — filters by depot name, distributor/company name, or area.
  const [depotSearchQuery, setDepotSearchQuery] = useState("");

  // Distributor Results & Selections
  const [distributors, setDistributors] = useState<IDistributorSearchResult[]>([]);
  const [isLoadingDistributors, setIsLoadingDistributors] = useState(true);
  const [selectedDistributorId, setSelectedDistributorId] = useState<string | undefined>(undefined);

  // Selected Depot's Medicine Inventory (middle panel)
  const [depotInventory, setDepotInventory] = useState<IDistributorMedicineInventory[]>([]);
  const [isLoadingInventory, setIsLoadingInventory] = useState(false);
  const [checkedInventoryIds, setCheckedInventoryIds] = useState<Set<string>>(new Set());
  const [selectedRouteOrderId, setSelectedRouteOrderId] = useState<string | null>(null);

  // Road Route & Live Vehicle
  const [routeCoordinates, setRouteCoordinates] = useState<[number, number][] | undefined>(undefined);
  const [activeLiveVehicle, setActiveLiveVehicle] = useState<ILiveDeliveryVehicle | null>(null);
  const [lastRouteInfo, setLastRouteInfo] = useState<{ distanceKm: number; minutes: number } | null>(null);

  // Quick Cart Feedback
  const [addedItemIds, setAddedItemIds] = useState<Record<string, boolean>>({});
  const [justAddedSelection, setJustAddedSelection] = useState(false);

  // Fetch Nearby Distributors
  const fetchDistributors = useCallback(async () => {
    setIsLoadingDistributors(true);
    try {
      const params = new URLSearchParams();
      params.set("lat", userLocation.latitude.toString());
      params.set("lng", userLocation.longitude.toString());
      params.set("radiusKm", selectedRadius.toString());
      params.set("sortBy", sortBy);
      if (inStockOnly) params.set("inStockOnly", "true");
      if (selectedMedicineId) {
        params.set("medicineId", selectedMedicineId);
      } else if (searchQuery.trim().length > 0) {
        params.set("q", searchQuery.trim());
      }

      const res = await fetch(`/api/distributors/nearby?${params.toString()}`);
      const data = await res.json();

      if (data.distributors) {
        setDistributors(data.distributors);
        if (data.distributors.length > 0 && !selectedDistributorId) {
          setSelectedDistributorId(data.distributors[0].distributor.id);
        }
      }
    } catch (err) {
      console.error("Failed to load nearby distributors:", err);
    } finally {
      setIsLoadingDistributors(false);
    }
  }, [userLocation, selectedRadius, sortBy, inStockOnly, selectedMedicineId, searchQuery, selectedDistributorId]);

  useEffect(() => {
    fetchDistributors();
  }, [fetchDistributors]);

  // Fetch the selected depot's medicine inventory (middle panel)
  useEffect(() => {
    if (!selectedDistributorId) {
      setDepotInventory([]);
      return;
    }
    setIsLoadingInventory(true);
    setCheckedInventoryIds(new Set());
    fetch(`/api/distributors/${selectedDistributorId}/inventory?limit=12`)
      .then((r) => r.json())
      .then((data) => {
        if (data.success) setDepotInventory(data.inventory || []);
      })
      .catch((err) => console.error("Failed to load depot inventory:", err))
      .finally(() => setIsLoadingInventory(false));
  }, [selectedDistributorId]);

  // Request Road Route from Pharmacy to selected Distributor
  const handleRequestRoute = async (distributor: IDistributorSearchResult) => {
    setSelectedDistributorId(distributor.distributor.id);
    setLastRouteInfo({ distanceKm: distributor.distanceRoadKm, minutes: distributor.estimatedDriveTimeMinutes });
    try {
      const res = await fetch("/api/distributors/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startLat: userLocation.latitude,
          startLng: userLocation.longitude,
          destLat: distributor.distributor.latitude,
          destLng: distributor.distributor.longitude,
        }),
      });
      const data = await res.json();
      if (data.route && data.route.coordinates) {
        setRouteCoordinates(data.route.coordinates);
      }
    } catch (err) {
      console.error("Failed to calculate route:", err);
    }
  };

  // Browser Geolocation Detection
  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      setGpsError("Geolocation is not supported by your browser");
      return;
    }

    setIsDetectingGps(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          label: "Current GPS Location (Live)",
        });
        setIsDetectingGps(false);
      },
      (err) => {
        setIsDetectingGps(false);
        setGpsError(
          err.code === 1
            ? "Location permission denied. Please allow location access or choose a preset."
            : "Unable to detect GPS position. Using default location."
        );
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  const handleClearMedicineFilter = () => {
    setSelectedMedicineId(null);
    setSelectedMedicineName(null);
    setSearchQuery("");
  };

  const handleQuickAddToCart = (dist: IDistributorSearchResult, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!dist.targetMedicineStock) return;
    addToCart({
      medicineId: dist.targetMedicineStock.medicineId,
      orderedUnit: PackagingUnit.BOX,
      orderedQty: 1,
    });

    setAddedItemIds((prev) => ({ ...prev, [dist.distributor.id]: true }));
    setTimeout(() => {
      setAddedItemIds((prev) => ({ ...prev, [dist.distributor.id]: false }));
    }, 2000);
  };

  const toggleInventoryItem = (medicineId: string) => {
    setCheckedInventoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(medicineId)) next.delete(medicineId);
      else next.add(medicineId);
      return next;
    });
  };

  const handleAddSelectedToOrder = () => {
    depotInventory
      .filter((item) => checkedInventoryIds.has(item.medicineId))
      .forEach((item) => {
        addToCart({ medicineId: item.medicineId, orderedUnit: PackagingUnit.BOX, orderedQty: 1 });
      });
    setCheckedInventoryIds(new Set());
    setJustAddedSelection(true);
    setTimeout(() => setJustAddedSelection(false), 2000);
  };

  const handleCompareFirstInventoryItem = () => {
    const target =
      depotInventory.find((item) => checkedInventoryIds.has(item.medicineId)) || depotInventory[0];
    if (!target) return;
    setSelectedMedicineId(target.medicineId);
    setSelectedMedicineName(`${target.brandName} (${target.strength})`);
    setSearchQuery(target.brandName);
  };

  const selectedDepot = distributors.find((d) => d.distributor.id === selectedDistributorId);

  const depotSearchFiltered = (() => {
    const q = depotSearchQuery.trim().toLowerCase();
    if (!q) return distributors;
    return distributors.filter((d) => {
      const dist = d.distributor;
      return (
        dist.name.toLowerCase().includes(q) ||
        dist.companyName.toLowerCase().includes(q) ||
        dist.thana.toLowerCase().includes(q) ||
        dist.district.toLowerCase().includes(q)
      );
    });
  })();

  return (
    <div className="space-y-4 animate-in fade-in duration-300 pb-20">

      {/* =================================================================== */}
      {/* 2. TOOLBAR: SEARCH BAR, THEN A COMPACT ICON ACTION STRIP            */}
      {/* =================================================================== */}
      <div>
        <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-slate-50">
          {/* Depot/location search — searches depot name, distributor/company
              name, and area (separate from the global medicine search). */}
          <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <div className="w-px h-5 bg-slate-200 shrink-0" />
            <input
              type="text"
              placeholder="Search depot, distributor, or location..."
              value={depotSearchQuery}
              onChange={(e) => setDepotSearchQuery(e.target.value)}
              className="bg-transparent outline-none flex-1 min-w-0 text-sm font-medium"
            />
            {depotSearchQuery && (
              <button onClick={() => setDepotSearchQuery("")} className="text-slate-400 hover:text-slate-600 shrink-0">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Compact icon action strip, same line */}
          <div className="flex items-center gap-1.5 shrink-0">
          {/* Location icon-dropdown */}
          <div className="relative">
            <button
              onClick={() => {
                setShowLocationMenu((v) => !v);
                setShowRadiusMenu(false);
                setShowSortMenu(false);
                setShowFiltersPanel(false);
              }}
              title="Pharmacy location"
              className="flex items-center gap-0.5 pl-3 pr-2 h-9 rounded-full text-slate-600 hover:text-[#16A765] transition-all"
            >
              <MapPin className="w-4 h-4" />
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>
            {showLocationMenu && (
              <div className="absolute top-11 right-0 z-50 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 w-64 space-y-0.5">
                {PRESET_LOCATIONS.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => {
                      setUserLocation({ latitude: preset.lat, longitude: preset.lng, label: preset.label });
                      setRouteCoordinates(undefined);
                      setShowLocationMenu(false);
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[#E8F7EF]/60 text-xs font-semibold text-slate-700 truncate"
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  onClick={() => {
                    handleDetectGps();
                    setShowLocationMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[#E8F7EF]/60 text-xs font-bold text-[#16A765] flex items-center gap-1.5 border-t border-slate-100 mt-1 pt-2"
                >
                  <LocateFixed className={`w-3.5 h-3.5 ${isDetectingGps ? "animate-spin" : ""}`} />
                  {isDetectingGps ? "Locating..." : "Use my GPS location"}
                </button>
              </div>
            )}
          </div>

          {/* Radius / delivery coverage icon-dropdown */}
          <div className="relative">
            <button
              onClick={() => {
                setShowRadiusMenu((v) => !v);
                setShowLocationMenu(false);
                setShowSortMenu(false);
                setShowFiltersPanel(false);
              }}
              title="Delivery radius"
              className="flex items-center gap-0.5 pl-3 pr-2 h-9 rounded-full text-slate-600 hover:text-[#16A765] transition-all"
            >
              <Truck className="w-4 h-4" />
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>
            {showRadiusMenu && (
              <div className="absolute top-11 right-0 z-50 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 w-44">
                {RADIUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => {
                      setSelectedRadius(opt.value);
                      setShowRadiusMenu(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                      selectedRadius === opt.value ? "bg-[#E8F7EF] text-[#087F4D]" : "hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Filters icon */}
          <div className="relative">
            <button
              onClick={() => {
                setShowFiltersPanel((v) => !v);
                setShowLocationMenu(false);
                setShowRadiusMenu(false);
                setShowSortMenu(false);
              }}
              title="Filters"
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                showFiltersPanel || inStockOnly
                  ? "bg-[#16A765] text-white"
                  : "text-slate-600 hover:text-[#16A765]"
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
            </button>
            {showFiltersPanel && (
              <div className="absolute top-11 right-0 z-50 bg-white rounded-2xl shadow-xl border border-slate-200 p-3.5 w-56 space-y-2.5">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 select-none">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="w-3.5 h-3.5 rounded text-[#16A765] focus:ring-[#16A765] border-slate-300"
                  />
                  <span>In-Stock Only</span>
                </label>
                <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-100">
                  Found <strong className="text-slate-600">{distributors.length}</strong> authorized depots within{" "}
                  {selectedRadius === 0 ? "all coverage" : `${selectedRadius} km`}
                </div>
              </div>
            )}
          </div>

          {/* Sort icon */}
          <div className="relative">
            <button
              onClick={() => {
                setShowSortMenu((v) => !v);
                setShowLocationMenu(false);
                setShowRadiusMenu(false);
                setShowFiltersPanel(false);
              }}
              title="Sort"
              className="w-9 h-9 rounded-full text-slate-600 hover:text-[#16A765] flex items-center justify-center transition-all"
            >
              <Star className="w-4 h-4" />
            </button>
            {showSortMenu && (
              <div className="absolute top-11 right-0 z-50 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 w-48">
                {[
                  { value: "distance", label: "Nearest" },
                  { value: "price", label: "Lowest Price" },
                  { value: "stock", label: "Highest Stock" },
                  { value: "delivery", label: "Fastest Delivery" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => {
                      setSortBy(opt.value as any);
                      setShowSortMenu(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                      sortBy === opt.value ? "bg-[#E8F7EF] text-[#087F4D]" : "hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="w-px h-6 bg-slate-200 mx-1" />

          {/* View mode pill */}
          <button
            onClick={() => setViewMode((v) => (v === "map" ? "list" : "map"))}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#17233B] text-white text-xs font-bold hover:bg-[#0F172A] transition-all"
          >
            {viewMode === "map" ? <MapIcon className="w-3.5 h-3.5" /> : <List className="w-3.5 h-3.5" />}
            <span>{viewMode === "map" ? "Map View" : "List View"}</span>
          </button>

          {/* Quick order add button */}
          <button
            onClick={() => setIsQuickOrderOpen(true)}
            title="Place Quick Order"
            className="w-9 h-9 rounded-full bg-[#17233B] hover:bg-[#0F172A] text-white flex items-center justify-center transition-all"
          >
            <Plus className="w-4 h-4" />
          </button>
          </div>
        </div>
      </div>

      {/* GPS Permission Error Alert */}
      {gpsError && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{gpsError}</span>
          </div>
          <button onClick={() => setGpsError(null)} className="text-amber-700 font-bold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* 2.5. MEDICINE PRICE & STOCK COMPARISON ACROSS DEPOTS               */}
      {/* =================================================================== */}
      {selectedMedicineName && distributors.some((d) => d.targetMedicineStock) && (
        <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-x-auto">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#16A765]" />
              <h3 className="font-bold text-sm text-slate-900">
                Comparing {selectedMedicineName} across {distributors.filter((d) => d.targetMedicineStock).length} Depots
              </h3>
            </div>
            <button onClick={handleClearMedicineFilter} className="text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          </div>
          <table className="w-full min-w-[640px] text-xs">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-100">
                <th className="font-semibold py-2 pr-3">Depot</th>
                <th className="font-semibold py-2 pr-3">Distance</th>
                <th className="font-semibold py-2 pr-3">Price / Box</th>
                <th className="font-semibold py-2 pr-3">Stock</th>
                <th className="font-semibold py-2 pr-3">Status</th>
                <th className="font-semibold py-2"></th>
              </tr>
            </thead>
            <tbody>
              {[...distributors]
                .filter((d) => d.targetMedicineStock)
                .sort(
                  (a, b) =>
                    (a.targetMedicineStock?.tradePricePerBox ?? 0) -
                    (b.targetMedicineStock?.tradePricePerBox ?? 0)
                )
                .map((item, idx) => {
                  const stock = item.targetMedicineStock!;
                  const isCheapest = idx === 0;
                  const statusTone =
                    stock.inStockStatus === "IN_STOCK"
                      ? "bg-[#E8F7EF] text-[#087F4D]"
                      : stock.inStockStatus === "LOW_STOCK"
                      ? "bg-amber-50 text-amber-700"
                      : "bg-rose-50 text-rose-700";
                  return (
                    <tr key={item.distributor.id} className="border-b border-slate-50 last:border-0">
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-slate-900">{item.distributor.name}</div>
                        <div className="text-[10px] text-slate-400">{item.distributor.companyName}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">{item.distanceRoadKm} km</td>
                      <td className="py-2.5 pr-3">
                        <span className={`font-mono font-bold ${isCheapest ? "text-[#087F4D]" : "text-slate-900"}`}>
                          ৳{stock.tradePricePerBox}
                        </span>
                        {isCheapest && (
                          <span className="ml-1.5 px-1.5 py-0.2 rounded-full bg-[#E8F7EF] text-[#087F4D] text-[9px] font-bold">
                            Lowest
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">{stock.availableStockBoxes} boxes</td>
                      <td className="py-2.5 pr-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusTone}`}>
                          {stock.inStockStatus.replace("_", " ")}
                        </span>
                      </td>
                      <td className="py-2.5">
                        <button
                          onClick={(e) => handleQuickAddToCart(item, e)}
                          disabled={stock.inStockStatus === "OUT_OF_STOCK"}
                          className="px-2.5 py-1 rounded-lg bg-[#16A765] hover:bg-[#087F4D] disabled:bg-slate-200 disabled:cursor-not-allowed text-white font-bold text-[11px] transition-all"
                        >
                          {addedItemIds[item.distributor.id] ? "Added!" : "Add to Cart"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}

      {/* =================================================================== */}
      {/* 3. MAP ON TOP, THEN DEPOTS | INVENTORY SIDE BY SIDE BELOW           */}
      {/* =================================================================== */}
      <div className="space-y-4">

        {/* MAP (Map View only) — full width, on top */}
        {viewMode === "map" && (
          <div className="h-[560px]">
            <DistributorMap
              userLocation={userLocation}
              distributors={depotSearchFiltered}
              selectedDistributorId={selectedDistributorId}
              onSelectDistributor={(dist) => {
                setSelectedDistributorId(dist.distributor.id);
                handleRequestRoute(dist);
              }}
              routeCoordinates={routeCoordinates}
              activeLiveVehicle={activeLiveVehicle || distributors.find((d) => d.distributor.id === selectedDistributorId)?.activeLiveVehicle}
              showCoverageRadius={true}
            />
          </div>
        )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">

        {/* COLUMN 1: DEPOT LIST */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden flex flex-col h-full">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between shrink-0">
            <h3 className="font-bold text-sm text-slate-900">Nearby Depots</h3>
            <span className="text-[11px] text-slate-400">
              {depotSearchFiltered.length} depot{depotSearchFiltered.length === 1 ? "" : "s"} within{" "}
              {selectedRadius === 0 ? "all" : `${selectedRadius} km`}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {isLoadingDistributors ? (
              <div className="py-16 flex flex-col items-center justify-center text-slate-500 gap-2">
                <div className="w-7 h-7 border-3 border-[#16A765] border-t-transparent rounded-full animate-spin"></div>
                <span className="text-xs font-bold">Scanning nearby depots...</span>
              </div>
            ) : depotSearchFiltered.length === 0 ? (
              <div className="p-6 text-center text-slate-500 space-y-2">
                <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-xs text-slate-500">
                  {depotSearchQuery ? "No depots match your search." : "No distributors in this radius."}
                </p>
                {depotSearchQuery ? (
                  <button
                    onClick={() => setDepotSearchQuery("")}
                    className="px-3 py-1.5 rounded-xl bg-[#16A765] text-white font-bold text-xs"
                  >
                    Clear Search
                  </button>
                ) : (
                  <button
                    onClick={() => setSelectedRadius(50)}
                    className="px-3 py-1.5 rounded-xl bg-[#16A765] text-white font-bold text-xs"
                  >
                    Expand to 50 km
                  </button>
                )}
              </div>
            ) : (
              depotSearchFiltered.map((item) => {
                const isSelected = item.distributor.id === selectedDistributorId;
                const dist = item.distributor;
                return (
                  <button
                    key={dist.id}
                    onClick={() => {
                      setSelectedDistributorId(dist.id);
                      handleRequestRoute(item);
                    }}
                    className={`w-full text-left p-3.5 transition-all ${
                      isSelected ? "bg-[#E8F7EF]/50 border-l-4 border-l-[#16A765]" : "border-l-4 border-l-transparent hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-[#E8F7EF] text-[#16A765] flex items-center justify-center shrink-0">
                        <Building2 className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="font-bold text-xs text-slate-900 truncate">{dist.name}</h4>
                          <span className="px-1.5 py-0.2 rounded-full bg-[#E8F7EF] text-[#087F4D] text-[9px] font-bold shrink-0">
                            Verified
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {dist.thana}, {dist.district}
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-500">
                          <span className="flex items-center gap-0.5">
                            <MapPin className="w-2.5 h-2.5" /> {item.distanceRoadKm} km
                          </span>
                          <span className="flex items-center gap-0.5">
                            <Navigation className="w-2.5 h-2.5" /> ~{item.estimatedDriveTimeMinutes} mins
                          </span>
                          {item.targetMedicineStock && (
                            <span
                              className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${
                                item.targetMedicineStock.inStockStatus === "IN_STOCK"
                                  ? "bg-[#E8F7EF] text-[#087F4D]"
                                  : item.targetMedicineStock.inStockStatus === "LOW_STOCK"
                                  ? "bg-amber-50 text-amber-700"
                                  : "bg-rose-50 text-rose-700"
                              }`}
                            >
                              {item.targetMedicineStock.inStockStatus.replace("_", " ")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 flex justify-end">
                    <div
                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold text-center transition-all ${
                        isSelected
                          ? "bg-[#16A765] text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {isSelected ? "Depot Selected" : "Select Depot"}
                    </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* COLUMN 2: SELECTED DEPOT'S MEDICINE INVENTORY */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden flex flex-col h-full">
          {!selectedDepot ? (
            <div className="p-8 text-center text-slate-400 text-xs">Select a depot to view its inventory.</div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-slate-100">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="font-bold text-sm text-slate-900">{selectedDepot.distributor.name}</h3>
                  <span className="px-1.5 py-0.2 rounded-full bg-[#E8F7EF] text-[#087F4D] text-[9px] font-bold">
                    Verified
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {selectedDepot.distributor.thana}, {selectedDepot.distributor.district}
                </div>
                <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-500">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> {selectedDepot.distanceRoadKm} km
                  </span>
                  <span className="flex items-center gap-1">
                    <Navigation className="w-3 h-3" /> ~{selectedDepot.estimatedDriveTimeMinutes} mins delivery
                  </span>
                </div>
              </div>

              <div className="px-4 pt-3 pb-1 flex items-center justify-between">
                <h4 className="font-bold text-xs text-slate-900">
                  Medicine Inventory ({depotInventory.length})
                </h4>
                <button
                  onClick={handleCompareFirstInventoryItem}
                  className="text-[11px] font-bold text-[#16A765] hover:text-[#087F4D] flex items-center gap-1"
                >
                  <Layers className="w-3 h-3" /> Compare Price
                </button>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-50 px-4">
                {isLoadingInventory ? (
                  <div className="py-10 flex flex-col items-center justify-center text-slate-500 gap-2">
                    <div className="w-6 h-6 border-3 border-[#16A765] border-t-transparent rounded-full animate-spin"></div>
                    <span className="text-[11px] font-bold">Loading inventory...</span>
                  </div>
                ) : depotInventory.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">No inventory available.</div>
                ) : (
                  depotInventory.map((item) => {
                    const isChecked = checkedInventoryIds.has(item.medicineId);
                    const statusTone =
                      item.inStockStatus === "IN_STOCK"
                        ? "bg-[#E8F7EF] text-[#087F4D]"
                        : item.inStockStatus === "LOW_STOCK"
                        ? "bg-amber-50 text-amber-700"
                        : "bg-rose-50 text-rose-700";
                    return (
                      <label
                        key={item.medicineId}
                        className="flex items-center gap-3 py-2.5 cursor-pointer"
                      >
                        <span
                          onClick={(e) => {
                            e.preventDefault();
                            toggleInventoryItem(item.medicineId);
                          }}
                          className={`w-4 h-4 rounded shrink-0 flex items-center justify-center border transition-all ${
                            isChecked ? "bg-[#16A765] border-[#16A765]" : "border-slate-300 bg-white"
                          }`}
                        >
                          {isChecked && <Check className="w-3 h-3 text-white" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {item.brandName} {item.strength}
                            </span>
                            <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold shrink-0 ${statusTone}`}>
                              {item.inStockStatus.replace("_", " ")}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400">SKU {item.code}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-bold text-slate-900 font-mono">
                            ৳{item.tradePricePerPiece.toFixed(2)}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Stock: {item.availableStockPieces.toLocaleString()}
                          </div>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>

              <div className="p-3.5 border-t border-slate-100">
                <button
                  onClick={handleAddSelectedToOrder}
                  disabled={checkedInventoryIds.size === 0}
                  className="w-full py-2.5 rounded-xl bg-[#16A765] hover:bg-[#087F4D] disabled:bg-slate-200 disabled:cursor-not-allowed text-white font-bold text-xs transition-all flex items-center justify-center gap-1.5"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>
                    {justAddedSelection
                      ? "Added to Order!"
                      : `Add Selected (${checkedInventoryIds.size}) to Order`}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* COLUMN 3: MY ORDER ROUTES */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden flex flex-col h-full">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between shrink-0">
            <h3 className="font-bold text-sm text-slate-900">My Orders</h3>
            <span className="text-[11px] text-slate-400">
              {orders.length} order{orders.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {orders.length === 0 ? (
              <div className="py-10 text-center text-slate-400 space-y-2">
                <Package className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-xs">No orders yet.</p>
              </div>
            ) : (
              orders.slice(0, 20).map((order) => {
                const isSelected = order.id === selectedRouteOrderId;
                const statusTone =
                  order.status === OrderStatus.DELIVERED || order.status === OrderStatus.COMPLETED
                    ? { dot: "bg-[#16A765]", text: "text-[#087F4D]", bg: "bg-[#E8F7EF]" }
                    : order.status === OrderStatus.CANCELLED || order.status === OrderStatus.REJECTED
                    ? { dot: "bg-rose-500", text: "text-rose-700", bg: "bg-rose-50" }
                    : order.status === OrderStatus.DISPATCHED
                    ? { dot: "bg-blue-500", text: "text-blue-700", bg: "bg-blue-50" }
                    : { dot: "bg-amber-500", text: "text-amber-700", bg: "bg-amber-50" };
                return (
                  <button
                    key={order.id}
                    onClick={() => setSelectedRouteOrderId(order.id)}
                    className={`w-full text-left p-3 rounded-xl border-2 transition-all ${
                      isSelected ? "border-blue-500 bg-blue-50/30" : "border-slate-100 hover:border-slate-200"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[10px] font-bold text-slate-400">
                        {order.totalItems} item{order.totalItems === 1 ? "" : "s"}
                      </span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${statusTone.bg} ${statusTone.text}`}>
                        {order.status.replace(/_/g, " ")}
                      </span>
                    </div>
                    <div className="font-bold text-xs text-slate-900 mt-0.5">{order.orderNumber}</div>
                    <div className="mt-1.5 space-y-1 text-[10px] text-slate-500">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span className="truncate">{order.expectedDelivery}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <User className="w-3 h-3 shrink-0" />
                        <span className="truncate">{order.assignedSalesRep}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Wallet className="w-3 h-3 shrink-0" />
                        <span className="font-mono font-bold text-slate-700">
                          ৳{order.netPayableAmount.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

      </div>
      </div>

      {/* =================================================================== */}
      {/* 4. BOTTOM STICKY ROUTE / CONFIRM BAR                                */}
      {/* =================================================================== */}
      {selectedDepot && lastRouteInfo && (
        <div className="sticky bottom-4 z-30">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="w-8 h-8 rounded-full bg-[#E8F7EF] text-[#16A765] flex items-center justify-center shrink-0">
                <Navigation className="w-4 h-4" />
              </span>
              <div>
                <div className="font-bold text-slate-900">Route to {selectedDepot.distributor.name}</div>
                <div className="text-slate-500 flex items-center gap-2">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> {lastRouteInfo.distanceKm} km
                  </span>
                  <span className="flex items-center gap-1">
                    <Navigation className="w-3 h-3" /> ~{lastRouteInfo.minutes} mins
                  </span>
                </div>
              </div>
            </div>
            <a
              href="/cart"
              className="px-4 py-2.5 rounded-xl bg-[#16A765] hover:bg-[#087F4D] text-white font-bold text-xs transition-all flex items-center gap-1.5"
            >
              <span>Confirm Route &amp; Place Order</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* 5. LIVE TRACKING MODAL                                              */}
      {/* =================================================================== */}
      {activeLiveVehicle && (
        <LiveTrackingModal
          vehicle={activeLiveVehicle}
          onClose={() => setActiveLiveVehicle(null)}
          onFocusOnMap={(lat, lng) => {
            setUserLocation({ latitude: lat, longitude: lng, label: "Live Courier Point" });
          }}
        />
      )}

    </div>
  );
}
