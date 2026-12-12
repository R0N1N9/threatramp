import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/components/**/*.{ts,tsx}", "./src/app/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        mat: "#ECEFEB", // the desk surface
        sheet: "#FCFDFB", // paper on the desk
        ink: "#15202B",
        dim: "#56636F",
        rule: "#D2D9D3",
        marker: "#DDF04B", // highlighter: only ever means "you have this"
        alarm: "#B83227",
        caution: "#9A5F0B",
        clear: "#1C7355",
        link: "#2450B8",
      },
      fontFamily: {
        display: ['"Bricolage Grotesque Variable"', "system-ui", "sans-serif"],
        sans: ['"Public Sans Variable"', "system-ui", "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "Menlo", "monospace"],
      },
      fontSize: {
        // 1.2 minor-third scale on a 16px base
        xs: ["0.8125rem", { lineHeight: "1.2rem" }],
        sm: ["0.9rem", { lineHeight: "1.4rem" }],
        base: ["1rem", { lineHeight: "1.6rem" }],
        lg: ["1.2rem", { lineHeight: "1.7rem" }],
        xl: ["1.44rem", { lineHeight: "1.9rem" }],
        "2xl": ["1.728rem", { lineHeight: "2.1rem" }],
        "3xl": ["2.488rem", { lineHeight: "2.6rem" }],
        "4xl": ["3.583rem", { lineHeight: "3.5rem" }],
      },
      maxWidth: { prose: "68ch" },
    },
  },
  plugins: [],
};

export default config;
