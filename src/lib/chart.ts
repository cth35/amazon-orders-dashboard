export const C = {
  accent: "#5fb8a4",
  sage: "#8fb39a",
  rust: "#c86a45",
  slate: "#7d9cc0",
  grid: "#7b8497",
  axis: "#7b8497",
};

export const PALETTE = [C.accent, C.sage, C.slate, C.rust, "#b8a7d9", "#e6c87a", "#6fb3b8", "#d98f8f"];

export const axisProps = {
  stroke: C.axis,
  fontSize: 11,
  tickLine: false,
  axisLine: false,
};

export const tooltipProps = {
  contentStyle: {
    background: "rgb(var(--c-tooltip))",
    border: "1px solid rgb(var(--c-border-strong))",
    borderRadius: 6,
    fontSize: 12,
    color: "rgb(var(--c-paper))",
    boxShadow: "0 10px 28px rgba(0,0,0,0.25)",
    padding: "8px 10px",
  },
  labelStyle: { color: "rgb(var(--c-paper-dim))", marginBottom: 4, fontWeight: 600 },
  itemStyle: { color: "rgb(var(--c-paper))" },
};
