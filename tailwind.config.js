/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { 950: v("ink-950"), 900: v("ink-900"), 800: v("ink-800"), 700: v("ink-700") },
        paper: { DEFAULT: v("paper"), dim: v("paper-dim") },
        accent: v("accent"),
        sage: "#8fb39a",
        rust: v("rust"),
        slate: "#7d9cc0",
      },
      fontFamily: {
        display: ['"Geist Variable"', "Geist", "system-ui", "sans-serif"],
        sans: ['"Geist Variable"', "Geist", "system-ui", "-apple-system", '"Segoe UI"', "Roboto", "sans-serif"],
      },
    },
  },
  plugins: [],
};
