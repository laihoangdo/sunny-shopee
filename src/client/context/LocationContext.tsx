import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiFetch } from '../lib/api';

export interface Province {
  id: number;
  code: string;
  name: string;
}
export interface District {
  id: number;
  provinceId: number;
  code: string;
  name: string;
}
export interface Ward {
  id: number;
  districtId: number;
  code: string;
  name: string;
  latitude?: number | null;
  longitude?: number | null;
}

interface LocationState {
  provinceId: number | null;
  districtId: number | null;
  wardId: number | null;
}

interface GpsState {
  lat: number | null;
  lng: number | null;
  source: 'GPS' | 'WARD_FALLBACK';
}

interface LocationContextValue extends LocationState {
  provinces: Province[];
  districts: District[];
  wards: Ward[];
  setLocation: (next: LocationState) => void;
  locationLabel: string;
  refreshLocations: () => Promise<void>;
  // V4 Smart GPS ("Quanh đây")
  userLat: number;
  userLng: number;
  gpsSource: 'GPS' | 'WARD_FALLBACK';
  gpsLoading: boolean;
  radiusKm: number;
  setRadiusKm: (r: number) => void;
  requestGpsLocation: () => Promise<boolean>;
}

const STORAGE_KEY = 'choxa_location_v1';
const GPS_STORAGE_KEY = 'choxa_gps_v4';

const LocationContext = createContext<LocationContextValue | null>(null);

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [radiusKm, setRadiusKm] = useState<number>(10);

  const [selected, setSelected] = useState<LocationState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return { provinceId: 1, districtId: 1, wardId: 1 };
  });

  const [gps, setGps] = useState<GpsState>(() => {
    try {
      const saved = localStorage.getItem(GPS_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return { lat: null, lng: null, source: 'WARD_FALLBACK' };
  });

  const refreshLocations = async () => {
    try {
      const data = await apiFetch<{
        provinces: Province[];
        districts: District[];
        wards: Ward[];
      }>('/api/locations/tree');
      setProvinces(data.provinces);
      setDistricts(data.districts);
      setWards(data.wards);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    refreshLocations();
  }, []);

  const setLocation = (next: LocationState) => {
    setSelected(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const requestGpsLocation = useCallback(async (): Promise<boolean> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return false;
    }
    setGpsLoading(true);
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const next: GpsState = {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            source: 'GPS',
          };
          setGps(next);
          try {
            localStorage.setItem(GPS_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
          setGpsLoading(false);
          resolve(true);
        },
        () => {
          setGpsLoading(false);
          resolve(false);
        },
        { enableHighAccuracy: true, timeout: 7000 }
      );
    });
  }, []);

  const w = wards.find((x) => x.id === selected.wardId);
  const d = districts.find((x) => x.id === selected.districtId);
  const p = provinces.find((x) => x.id === selected.provinceId);
  const locationLabel = [w?.name, d?.name, p?.name].filter(Boolean).join(', ') || 'Toàn quốc';

  // Automatic fallback to selected Ward center coordinates if GPS not granted
  const userLat = gps.lat ?? w?.latitude ?? 21.1408;
  const userLng = gps.lng ?? w?.longitude ?? 105.8475;

  return (
    <LocationContext.Provider
      value={{
        ...selected,
        provinces,
        districts,
        wards,
        setLocation,
        locationLabel,
        refreshLocations,
        userLat,
        userLng,
        gpsSource: gps.source,
        gpsLoading,
        radiusKm,
        setRadiusKm,
        requestGpsLocation,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export function useLocationArea() {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error('useLocationArea must be used inside LocationProvider');
  return ctx;
}

export function useUserLocation() {
  return useLocationArea();
}
