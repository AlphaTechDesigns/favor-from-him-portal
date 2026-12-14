import type { Config } from "tailwindcss";

// Brand tokens measured from favorfromhim.org (see the Stage 1 spec).
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          teal: "#09D0D0", // decorative only: accent words ≥24px, borders, progress, focus rings
          strong: "#087F7F", // text, links, primary buttons (4.82:1 on white)
          deep: "#065F5F", // hover / pressed
          tint: "#E6FAFA", // selected option background
        },
        ink: "#000000",
        cream: "#FEFAEF",
        grey: { DEFAULT: "#A8A9AB", soft: "#EEEEEE", text: "#5B5C5E" },
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        body: ["var(--font-body)", "Arial", "sans-serif"],
      },
      borderRadius: { card: "25px", media: "28px" },
      keyframes: {
        "step-in": { from: { opacity: "0", transform: "translateY(12px)" }, to: { opacity: "1", transform: "none" } },
        "drawer-in": { from: { transform: "translateX(100%)" }, to: { transform: "none" } },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
      },
      animation: {
        "step-in": "step-in 320ms cubic-bezier(.2,.7,.2,1) both",
        "drawer-in": "drawer-in 260ms cubic-bezier(.2,.7,.2,1) both",
        "fade-in": "fade-in 200ms ease both",
      },
    },
  },
  plugins: [],
};
export default config;
