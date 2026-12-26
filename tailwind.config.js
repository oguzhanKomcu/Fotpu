/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./App.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}"
  ],
  presets: [require("nativewind/preset")],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Stitch Brand Colors
        primary: {
          DEFAULT: "#6C4CF5", // AI / Brand Violet
          coral: "#F4603F",   // Splash & Accent Coral
          50: "#EFEBFF",
          100: "#EFEBFF",
          200: "#CFE7E2",
          300: "#9FD3CA",
          400: "#8F75FF",
          500: "#6C4CF5",
          600: "#5236D6",
          700: "#5236D6",
        },
        // Backgrounds (Light & Dark)
        background: {
          light: "#FCFCFC",
          lightAlt: "#f8f6f5",
          dark: "#121417",
          darkAlt: "#1a191d",
          darkDeep: "#23100f",
        },
        // Pastels for Outfits, Gradient & Cards
        pastel: {
          cream: "#FFFDD0",
          peach: "#F1E4D3",
          lavender: "#EFEBFF",
          pink: "#F3E9DC",
          mint: "#CFFDE1",
          sky: "#DDF3FF",
        },
        // Text & Content
        content: {
          dark: "#131118",
          charcoal: "#333333",
          muted: "#6B7280",
          subtle: "#888888",
          light: "#e3e3e3",
          white: "#FFFFFF",
        },
        // Rating & Accent Stars
        rating: {
          star: "#F4603F",
          gold: "#F4603F",
          heart: "#EF4444",
        }
      },
      fontFamily: {
        sans: ["Plus Jakarta Sans", "Inter", "sans-serif"],
        display: ["Plus Jakarta Sans", "Inter", "sans-serif"],
      },
      borderRadius: {
        DEFAULT: "0.5rem",
        lg: "0.75rem",
        xl: "1rem",
        "2xl": "1.5rem",
        full: "9999px"
      }
    },
  },
  plugins: [],
};
