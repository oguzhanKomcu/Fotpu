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
          DEFAULT: "#0F8B7E", // AI / Brand Violet
          coral: "#E8A33D",   // Splash & Accent Coral
          50: "#E3F2EF",
          100: "#E3F2EF",
          200: "#CFE7E2",
          300: "#9FD3CA",
          400: "#3FA99B",
          500: "#0F8B7E",
          600: "#0B6B61",
          700: "#0B6B61",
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
          lavender: "#E3F2EF",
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
          star: "#E8A33D",
          gold: "#E8A33D",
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
