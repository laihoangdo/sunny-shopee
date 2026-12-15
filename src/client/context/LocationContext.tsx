import React, { createContext, useContext, useEffect, useState } from 'react';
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
}

interface LocationState {
  provinceId: number | null;
  districtId: number | null;
  wardId: number | null;
}

interface LocationContextValue extends LocationState {
  provinces: Province[];
  districts: District[];
  wards: Ward[];
  setLocation: (next: LocationState) => void;
  locationLabel: string;
  refreshLocations: () => Promise<void>;
}

const STORAGE_KEY = 'choxa_location_v1';

const LocationContext = createContext<LocationContextValue | null>(null);

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);

  const [selected, setSelected] = useState<LocationState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    // Default to Hà Nội -> Đông Anh -> Xã Uy Nỗ for instant hyper-local experience
    return { provinceId: 1, districtId: 1, wardId: 1 };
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

  const w = wards.find((x) => x.id === selected.wardId);
  const d = districts.find((x) => x.id === selected.districtId);
  const p = provinces.find((x) => x.id === selected.provinceId);
  const locationLabel = [w?.name, d?.name, p?.name].filter(Boolean).join(', ') || 'Toàn quốc';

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
