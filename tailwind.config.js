/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./services/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Override Tailwind's built-in `teal` and `indigo` scales so every
        // existing `teal-*` / `indigo-*` utility class across the app
        // (there were two separate legacy color systems) recolors to the
        // new green palette without touching each component individually.
        teal: {
          50: "#E8F7EF",
          100: "#D1F0DF",
          200: "#A3E0C0",
          300: "#71CC9D",
          400: "#3DB67D",
          500: "#16A765",
          600: "#0F9A5A",
          700: "#087F4D",
          800: "#066B40",
          900: "#055330",
          950: "#023A20",
        },
        indigo: {
          50: "#E8F7EF",
          100: "#D1F0DF",
          200: "#A3E0C0",
          300: "#71CC9D",
          400: "#3DB67D",
          500: "#16A765",
          600: "#0F9A5A",
          700: "#087F4D",
          800: "#066B40",
          900: "#055330",
          950: "#023A20",
        },
        brand: {
          bg: "#F7F8FA", // Main Background
          card: "#FFFFFF", // Card Background: Pure White
          navbar: "#087F4D", // Navbar: Deep Green
          heroFrom: "#16A765", // Hero Start: Primary Green
          heroTo: "#087F4D", // Hero End: Deep Green
          primary: "#16A765", // Primary Button & Active Pill: Primary Green
          primaryHover: "#087F4D", // Button Hover: Deep Green
          primaryLight: "#E8F7EF", // Light Green tint for badges/backgrounds
          accent: "#16A765", // Accent now matches Primary Green
          coral: "#FB923C", // Warm Highlight (kept for status/offer use)
          navy: "#17233B", // Main Text
          slate: "#7B8495", // Secondary Text
          border: "#E9EDF0", // Border
        },
      },
      fontFamily: {
        sans: ['var(--font-open-sans)', 'Open Sans', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
