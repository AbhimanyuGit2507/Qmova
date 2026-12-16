import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '../lib/api';
import { useAuth } from './AuthContext';
import { resolveActiveLocation } from '../lib/active-location';

interface LocationContextType {
  activeLocationId: string | null;
  setActiveLocationId: (id: string | null) => void;
  allowedLocations: AnyFixMe[];
  isLoading: boolean;
}

const LocationContext = createContext<LocationContextType>({
  activeLocationId: null,
  setActiveLocationId: () => {},
  allowedLocations: [],
  isLoading: true,
});

export const useLocation = () => useContext(LocationContext);

export const LocationProvider = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  const [chosenLocationId, setActiveLocationId] = useState<string | null>(null);

  // Fetch all locations for the tenant
  const { data: tenant, isLoading: isTenantLoading } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me').catch(() => null),
    enabled: !!user,
  });

  // Determine allowed locations based on RBAC
  const allowedLocations = useMemo(() => {
    if (!tenant || !tenant.locations) return [];
    
    // Admins see all locations
    if (user?.role === 'SUPER_ADMIN' || user?.role === 'OWNER' || user?.role === 'ADMIN') {
      return tenant.locations;
    }
    
    // Operators/Managers see only assigned locations
    if (user?.allowedLocationIds && user.allowedLocationIds.length > 0) {
      return tenant.locations.filter((loc: AnyFixMe) => user.allowedLocationIds.includes(loc.id));
    }
    
    // Default fallback (no locations assigned)
    return [];
  }, [tenant, user]);

  const activeLocationId = resolveActiveLocation(
    chosenLocationId,
    typeof window !== 'undefined' && allowedLocations.length
      ? localStorage.getItem('qmova_active_location_id')
      : null,
    allowedLocations.map((l: AnyFixMe) => l.id),
    user?.role === 'SUPER_ADMIN' || user?.role === 'OWNER' || user?.role === 'ADMIN',
  );

  // Persist changes. Nothing is removed while the branches are still loading,
  // so a reload keeps the saved branch.
  useEffect(() => {
    if (activeLocationId) localStorage.setItem('qmova_active_location_id', activeLocationId);
  }, [activeLocationId]);

  return (
    <LocationContext.Provider
      value={{
        activeLocationId,
        setActiveLocationId,
        allowedLocations,
        isLoading: isTenantLoading,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
};
