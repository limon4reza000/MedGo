"use client";

import React, { useEffect, useRef, useState } from "react";
import { Loader } from "@googlemaps/js-api-loader";
import { IDistributorSearchResult, ILiveDeliveryVehicle, IPharmacy } from "@/types/domain";

interface NearbyPharmacyResult {
  pharmacy: IPharmacy;
  distanceKm: number;
}

interface GoogleDistributorMapProps {
  userLocation: { latitude: number; longitude: number; label?: string };
  distributors: IDistributorSearchResult[];
  selectedDistributorId?: string;
  onSelectDistributor: (distributor: IDistributorSearchResult) => void;
  routeCoordinates?: [number, number][];
  activeLiveVehicle?: ILiveDeliveryVehicle;
  showCoverageRadius?: boolean;
  nearbyPharmacies?: NearbyPharmacyResult[];
  onSelectPharmacy?: (pharmacy: IPharmacy) => void;
}

let sharedLoader: Loader | null = null;
function getLoader(apiKey: string) {
  if (!sharedLoader) {
    sharedLoader = new Loader({ apiKey, version: "weekly" });
  }
  return sharedLoader;
}

function companyBadgeColor(companyName: string): string {
  if (companyName.includes("Beximco")) return "#1e40af";
  if (companyName.includes("Incepta")) return "#7c3aed";
  if (companyName.includes("Renata")) return "#b45309";
  if (companyName.includes("ACI")) return "#0e7490";
  if (companyName.includes("Eskayef")) return "#be123c";
  return "#16A765";
}

export const GoogleDistributorMap: React.FC<GoogleDistributorMapProps> = ({
  userLocation,
  distributors,
  selectedDistributorId,
  onSelectDistributor,
  routeCoordinates,
  activeLiveVehicle,
  showCoverageRadius = true,
  nearbyPharmacies = [],
  onSelectPharmacy,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const userMarkerRef = useRef<google.maps.Marker | null>(null);
  const distributorMarkersRef = useRef<google.maps.Marker[]>([]);
  const pharmacyMarkersRef = useRef<google.maps.Marker[]>([]);
  const vehicleMarkerRef = useRef<google.maps.Marker | null>(null);
  const routePolylineRef = useRef<google.maps.Polyline | null>(null);
  const coverageCircleRef = useRef<google.maps.Circle | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";

  // Initialize map
  useEffect(() => {
    if (!apiKey || !mapContainerRef.current || mapRef.current) return;

    let cancelled = false;
    getLoader(apiKey)
      .importLibrary("maps")
      .then(({ Map }) => {
        if (cancelled || !mapContainerRef.current) return;
        mapRef.current = new Map(mapContainerRef.current, {
          center: { lat: userLocation.latitude, lng: userLocation.longitude },
          zoom: 13,
          disableDefaultUI: true,
          zoomControl: true,
          clickableIcons: false,
        });
        setIsReady(true);
      })
      .catch((err) => {
        console.error("Google Maps failed to load:", err);
        setLoadError("Could not load Google Maps. Check the API key and billing status.");
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey]);

  // User pharmacy marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isReady) return;

    userMarkerRef.current?.setMap(null);
    userMarkerRef.current = new google.maps.Marker({
      map,
      position: { lat: userLocation.latitude, lng: userLocation.longitude },
      title: userLocation.label || "Your Pharmacy",
      zIndex: 1000,
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        scale: 12,
        fillColor: "#087F4D",
        fillOpacity: 1,
        strokeColor: "#ffffff",
        strokeWeight: 2,
      },
      label: { text: "🏥", fontSize: "14px" },
    });

    const info = new google.maps.InfoWindow({
      content: `<div style="font-family:sans-serif;font-size:12px"><strong style="color:#087F4D">🏥 ${
        userLocation.label || "Your Registered Pharmacy"
      }</strong></div>`,
    });
    userMarkerRef.current.addListener("click", () => info.open({ map, anchor: userMarkerRef.current! }));
  }, [isReady, userLocation]);

  // Distributor markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isReady) return;

    distributorMarkersRef.current.forEach((m) => m.setMap(null));
    distributorMarkersRef.current = [];

    distributors.forEach((item) => {
      const dist = item.distributor;
      const isSelected = dist.id === selectedDistributorId;
      const color = companyBadgeColor(dist.companyName);
      const stock = item.targetMedicineStock;
      const stockLabel = stock
        ? stock.inStockStatus === "IN_STOCK"
          ? `৳${stock.tradePricePerBox} • In Stock`
          : stock.inStockStatus === "LOW_STOCK"
          ? "Low Stock"
          : "Out of Stock"
        : "";

      const marker = new google.maps.Marker({
        map,
        position: { lat: dist.latitude, lng: dist.longitude },
        title: `${dist.name} (${item.distanceRoadKm} km)`,
        zIndex: isSelected ? 500 : 100,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: isSelected ? 13 : 10,
          fillColor: color,
          fillOpacity: 1,
          strokeColor: "#ffffff",
          strokeWeight: 2,
        },
        label: { text: "🏢", fontSize: "12px" },
      });

      const info = new google.maps.InfoWindow({
        content: `
          <div style="font-family:sans-serif;font-size:12px;max-width:220px">
            <strong style="color:${color}">🏢 ${dist.name}</strong>
            <div style="color:#64748b;margin-top:2px">${dist.address}</div>
            <div style="margin-top:4px">${item.distanceRoadKm} km &middot; ~${item.estimatedDriveTimeMinutes} min</div>
            ${stockLabel ? `<div style="margin-top:4px;font-weight:700;color:${color}">${stockLabel}</div>` : ""}
          </div>
        `,
      });

      marker.addListener("click", () => {
        info.open({ map, anchor: marker });
        onSelectDistributor(item);
      });

      distributorMarkersRef.current.push(marker);
    });
  }, [isReady, distributors, selectedDistributorId, onSelectDistributor]);

  // Nearby pharmacy markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isReady) return;

    pharmacyMarkersRef.current.forEach((m) => m.setMap(null));
    pharmacyMarkersRef.current = [];

    nearbyPharmacies.forEach(({ pharmacy, distanceKm }) => {
      if (pharmacy.latitude == null || pharmacy.longitude == null) return;

      const marker = new google.maps.Marker({
        map,
        position: { lat: pharmacy.latitude, lng: pharmacy.longitude },
        title: `${pharmacy.tradeName} (${distanceKm} km)`,
        zIndex: 50,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 9,
          fillColor: "#f43f5e",
          fillOpacity: 1,
          strokeColor: "#ffffff",
          strokeWeight: 2,
        },
        label: { text: "🏪", fontSize: "11px" },
      });

      const info = new google.maps.InfoWindow({
        content: `
          <div style="font-family:sans-serif;font-size:12px;max-width:220px">
            <strong style="color:#e11d48">🏪 ${pharmacy.tradeName}</strong>
            <div style="color:#64748b;margin-top:2px">${pharmacy.address}</div>
            <div style="margin-top:4px">License: <strong>${pharmacy.drugLicenseNo}</strong></div>
            <div style="margin-top:2px">${distanceKm} km &middot; ${pharmacy.phone}</div>
            <div style="margin-top:4px;font-weight:700;color:#e11d48">Contact to check live stock &amp; request a Borrow</div>
          </div>
        `,
      });

      marker.addListener("click", () => {
        info.open({ map, anchor: marker });
        onSelectPharmacy?.(pharmacy);
      });

      pharmacyMarkersRef.current.push(marker);
    });
  }, [isReady, nearbyPharmacies, onSelectPharmacy]);

  // Selected distributor coverage radius + route + pan
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isReady) return;

    coverageCircleRef.current?.setMap(null);
    coverageCircleRef.current = null;
    routePolylineRef.current?.setMap(null);
    routePolylineRef.current = null;

    const selected = distributors.find((d) => d.distributor.id === selectedDistributorId);
    if (!selected) return;

    if (showCoverageRadius) {
      coverageCircleRef.current = new google.maps.Circle({
        map,
        center: { lat: selected.distributor.latitude, lng: selected.distributor.longitude },
        radius: selected.distributor.coverageRadiusKm * 1000,
        strokeColor: "#087F4D",
        fillColor: "#16A765",
        fillOpacity: 0.08,
        strokeWeight: 1.5,
      });
    }

    if (routeCoordinates && routeCoordinates.length > 0) {
      const path = routeCoordinates.map(([lat, lng]) => ({ lat, lng }));
      routePolylineRef.current = new google.maps.Polyline({
        map,
        path,
        strokeColor: "#16A765",
        strokeOpacity: 0.85,
        strokeWeight: 5,
      });

      const bounds = new google.maps.LatLngBounds();
      bounds.extend({ lat: userLocation.latitude, lng: userLocation.longitude });
      bounds.extend({ lat: selected.distributor.latitude, lng: selected.distributor.longitude });
      path.forEach((p) => bounds.extend(p));
      map.fitBounds(bounds, 50);
    } else {
      map.panTo({ lat: selected.distributor.latitude, lng: selected.distributor.longitude });
    }
  }, [isReady, selectedDistributorId, distributors, routeCoordinates, showCoverageRadius, userLocation]);

  // Live delivery vehicle
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isReady) return;

    vehicleMarkerRef.current?.setMap(null);
    vehicleMarkerRef.current = null;

    if (activeLiveVehicle && activeLiveVehicle.isLiveSharing) {
      vehicleMarkerRef.current = new google.maps.Marker({
        map,
        position: { lat: activeLiveVehicle.currentLatitude, lng: activeLiveVehicle.currentLongitude },
        zIndex: 900,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 11,
          fillColor: "#f59e0b",
          fillOpacity: 1,
          strokeColor: "#ffffff",
          strokeWeight: 2,
        },
        label: { text: "🚚", fontSize: "12px" },
      });

      const info = new google.maps.InfoWindow({
        content: `
          <div style="font-family:sans-serif;font-size:12px">
            <strong style="color:#b45309">🚚 Live Courier in Transit</strong>
            <div style="margin-top:2px">${activeLiveVehicle.driverName} (${activeLiveVehicle.driverPhone})</div>
            <div>Speed: <strong>${activeLiveVehicle.speedKmh} km/h</strong></div>
            <div style="color:#16A765;font-weight:700;margin-top:2px">ETA ~${activeLiveVehicle.estimatedArrivalMinutes || 12} mins</div>
          </div>
        `,
      });
      vehicleMarkerRef.current.addListener("click", () => info.open({ map, anchor: vehicleMarkerRef.current! }));
    }
  }, [isReady, activeLiveVehicle]);

  const handleRecenter = () => {
    mapRef.current?.panTo({ lat: userLocation.latitude, lng: userLocation.longitude });
    mapRef.current?.setZoom(13);
  };

  if (!apiKey) {
    return null;
  }

  return (
    <div className="relative w-full h-full min-h-[420px] rounded-2xl overflow-hidden border border-slate-200 shadow-md">
      <div ref={mapContainerRef} className="w-full h-full min-h-[420px] z-0" />

      {loadError && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/95 p-4 text-center text-xs text-rose-600 font-semibold">
          {loadError}
        </div>
      )}

      {isReady && (
        <>
          <div className="absolute top-3 left-3 z-[400] flex flex-col gap-2">
            <button
              onClick={handleRecenter}
              className="p-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 shadow-lg border border-slate-200 text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 hover:shadow-xl"
              title="Recenter on your pharmacy location"
            >
              <span>🎯</span>
              <span className="hidden sm:inline">My Pharmacy</span>
            </button>
          </div>

          <div className="absolute bottom-3 left-3 z-[400] bg-white/95 backdrop-blur-md px-3 py-2 rounded-xl shadow-lg border border-slate-200 text-[11px] text-slate-700 hidden sm:flex items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-[#087F4D] border border-white"></span>
              <span>Your Pharmacy</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-[#16A765]"></span>
              <span>Distributor Depot</span>
            </div>
            {nearbyPharmacies.length > 0 && (
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-rose-500"></span>
                <span>Nearby Pharmacy</span>
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-amber-500 animate-pulse"></span>
              <span>Live Courier Van</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
