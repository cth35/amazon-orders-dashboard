import { NavLink, Outlet } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { LayoutDashboard, Moon, Package, RotateCcw, Sun, Upload } from "lucide-react";
import { useState } from "react";
import { getTheme, setTheme, type Theme } from "../lib/theme";
import { api } from "../lib/api";
import { useFilters, type Preset } from "../lib/FilterContext";

const NAV = [
  { to: "/", label: "Vue d'ensemble", icon: LayoutDashboard, end: true },
  { to: "/retours", label: "Retours", icon: RotateCcw },
  { to: "/produits", label: "Produits", icon: Package },
  { to: "/import", label: "Import", icon: Upload },
];

function FilterBar() {
  const { state, setState } = useFilters();
  const meta = useQuery({ queryKey: ["meta"], queryFn: api.meta });
  const years = meta.data?.years ?? [];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        className="field"
        aria-label="Période"
        value={state.preset}
        onChange={(e) => setState({ preset: e.target.value as Preset })}
      >
        <option value="all">Toute la période</option>
        <option value="last12">12 derniers mois</option>
        <option value="year">Une année</option>
        <option value="custom">Dates personnalisées</option>
      </select>

      {state.preset === "year" && (
        <select
          className="field"
          aria-label="Année"
          value={state.year}
          onChange={(e) => setState({ year: e.target.value })}
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      )}

      {state.preset === "custom" && (
        <>
          <input
            type="date"
            className="field"
            aria-label="Date de début"
            value={state.start}
            onChange={(e) => setState({ start: e.target.value })}
          />
          <span className="text-paper-dim">→</span>
          <input
            type="date"
            className="field"
            aria-label="Date de fin"
            value={state.end}
            onChange={(e) => setState({ end: e.target.value })}
          />
        </>
      )}
    </div>
  );
}

function ThemeToggle() {
  const [theme, setThemeState] = useState<Theme>(getTheme);
  const next: Theme = theme === "dark" ? "light" : "dark";
  const Icon = theme === "dark" ? Sun : Moon;
  return (
    <button
      type="button"
      className="field inline-flex shrink-0 items-center gap-2"
      aria-label={next === "light" ? "Passer en mode clair" : "Passer en mode sombre"}
      onClick={() => {
        setTheme(next);
        setThemeState(next);
      }}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {theme === "dark" ? "Clair" : "Sombre"}
    </button>
  );
}

export default function Layout() {
  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-ink-700 md:sticky md:top-0 md:h-screen md:w-52 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex items-center gap-2.5 px-4 py-4">
          <div className="grid h-7 w-7 place-items-center rounded border border-accent/40 text-xs font-semibold text-accent">
            €
          </div>
          <div>
            <p className="text-sm font-semibold leading-none">Carnet d'achats</p>
            <p className="mt-1 whitespace-nowrap text-xs text-paper-dim">Vos commandes Amazon</p>
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto px-3 pb-4 md:flex-col">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex shrink-0 items-center gap-3 whitespace-nowrap rounded-md px-3 py-2 text-sm transition-colors ${
                  isActive
                    ? "bg-ink-800 text-paper"
                    : "text-paper-dim hover:bg-ink-900 hover:text-paper"
                }`
              }
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 border-b border-ink-700 bg-ink-950/90 px-4 py-2.5 backdrop-blur">
          <div className="flex items-center justify-between gap-3">
            <FilterBar />
            <ThemeToggle />
          </div>
        </header>
        <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-5">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
