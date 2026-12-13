import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { Range } from "./api";

export type Preset = "all" | "last12" | "year" | "custom";

export interface FilterState {
  preset: Preset;
  year: string;
  start: string;
  end: string;
}

interface FilterContextValue {
  state: FilterState;
  setState: (patch: Partial<FilterState>) => void;
  range: Range;
}

const DEFAULT_STATE: FilterState = {
  preset: "all",
  year: String(new Date().getFullYear() - 1),
  start: "",
  end: "",
};

function localIso(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function computeRange(state: FilterState): Range {
  switch (state.preset) {
    case "last12": {
      const end = new Date();
      const start = new Date();
      start.setFullYear(start.getFullYear() - 1);
      return { start: localIso(start), end: localIso(end) };
    }
    case "year":
      return { start: `${state.year}-01-01`, end: `${state.year}-12-31` };
    case "custom":
      return { start: state.start || undefined, end: state.end || undefined };
    default:
      return {};
  }
}

const FilterContext = createContext<FilterContextValue | null>(null);

export function FilterProvider({ children }: { children: ReactNode }) {
  const [state, setStateRaw] = useState<FilterState>(DEFAULT_STATE);
  const setState = (patch: Partial<FilterState>) =>
    setStateRaw((prev) => ({ ...prev, ...patch }));
  const range = useMemo(() => computeRange(state), [state]);
  return (
    <FilterContext.Provider value={{ state, setState, range }}>
      {children}
    </FilterContext.Provider>
  );
}

export function useFilters() {
  const ctx = useContext(FilterContext);
  if (!ctx) throw new Error("useFilters doit être utilisé dans FilterProvider");
  return ctx;
}
