import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        obsidian: "#070b14",
        panel: "#0f172a",
        panelAlt: "#111c33",
        borderSubtle: "#1e293b",
        cyanAccent: "#22d3ee",
        emeraldAccent: "#10b981",
        amberAccent: "#f59e0b",
        roseAccent: "#f43f5e",
      },
      fontFamily: {
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
