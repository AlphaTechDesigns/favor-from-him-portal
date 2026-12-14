import type { Config } from "tailwindcss";

// Brand tokens measured from favorfromhim.org (see the Stage 1 spec).
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Tokens from the Favor From Him Wix Headless site (css/styles.css :root).
        brand: {
          teal: "#02A3B8", // --gold: secondary buttons, progress, wordmark on navy (decorative on white)
          light: "#3CC3D6", // --gold-light: hover, focus ring
          strong: "#00788A", // --gold-text: teal text, links, selected borders (4.9:1 on white)
          deep: "#0B1215", // hover / pressed
          tint: "#DDF3F6", // --gold-tint: selected option background
        },
        navy: { DEFAULT: "#0B1215", 2: "#16252A", 3: "#24363C" },
        ink: "#0B1215",
        body: "#36464B",
        cream: "#F2F6F7", // --mist: soft section / callout background
        ondark: { DEFAULT: "#D9E2E4", 2: "#AFBEC2" },
        grey: { DEFAULT: "#AFBCC1", soft: "#E2E8EA", line: "#D3DCDF", text: "#56676C" },
      },
      fontFamily: {
        display: ["var(--font-body)", "system-ui", "sans-serif"], // Plus Jakarta Sans, like the site
        body: ["var(--font-body)", "system-ui", "sans-serif"],
        brand: ["var(--font-brand)", "Georgia", "serif"], // Cinzel wordmark
      },
      borderRadius: { card: "20px", media: "24px" },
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
