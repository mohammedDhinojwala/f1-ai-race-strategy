
"use client";

import { createContext, useContext, useState } from "react";

const DashboardContext = createContext(null);

export function DashboardProvider({ children }) {
  const [actions, setActions] = useState({
    addPanel: null,
    resetLayout: null,
  });

  return (
    <DashboardContext.Provider value={{ actions, setActions }}>
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const context = useContext(DashboardContext);
  if (!context) throw new Error("DashboardProvider is missing");
  return context;
}
