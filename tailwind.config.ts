import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0E1626",
        paper: "#F3F0E9",
        amber: "#F2A93B",
        teal: "#3FB8AF",
        critical: "#E5484D",
        high: "#F2A93B",
        medium: "#E6C34A",
        low: "#3FB8AF",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "Arial", "sans-serif"],
        display: ["var(--font-space-grotesk)", "Space Grotesk", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
