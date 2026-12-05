import React, { createContext, useContext, useState, ReactNode } from 'react';

interface MyDeskContextType {
  activeVisit: AnyFixMe | null;
  setActiveVisit: (visit: AnyFixMe | null) => void;
  refetchVisits: () => void;
  staffId?: string;
  locationId?: string;
}

const MyDeskContext = createContext<MyDeskContextType | undefined>(undefined);

export const MyDeskProvider = ({
  children,
  staffId,
  locationId,
}: {
  children: ReactNode;
  staffId?: string;
  locationId?: string;
}) => {
  const [activeVisit, setActiveVisit] = useState<AnyFixMe | null>(null);

  const refetchVisits = () => {
    window.dispatchEvent(new Event('my-desk-refetch'));
  };

  return (
    <MyDeskContext.Provider
      value={{
        activeVisit,
        setActiveVisit,
        refetchVisits,
        staffId,
        locationId,
      }}
    >
      {children}
    </MyDeskContext.Provider>
  );
};

export const useMyDesk = () => {
  const context = useContext(MyDeskContext);
  if (!context) {
    throw new Error('useMyDesk must be used within a MyDeskProvider');
  }
  return context;
};
