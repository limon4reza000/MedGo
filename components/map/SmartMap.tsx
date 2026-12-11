"use client";

import React from "react";
import { IDistributorSearchResult, ILiveDeliveryVehicle, IPharmacy } from "@/types/domain";
import { DistributorMap } from "./DistributorMap";
import { GoogleDistributorMap } from "./GoogleDistributorMap";

interface NearbyPharmacyResult {
  pharmacy: IPharmacy;
  distanceKm: number;
}

interface SmartMapProps {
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

// Uses the real Google Maps JS API when NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is
// configured; otherwise falls back to the free Leaflet/OpenStreetMap map so
// the app works out of the box with no API key or billing required.
export const SmartMap: React.FC<SmartMapProps> = (props) => {
  const hasGoogleKey = !!process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  if (hasGoogleKey) {
    return <GoogleDistributorMap {...props} />;
  }

  return <DistributorMap {...props} />;
};
