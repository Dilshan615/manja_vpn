/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cyber: {
          bg: "#07090E",
          card: "rgba(13, 17, 26, 0.75)",
          cardHover: "rgba(19, 24, 38, 0.85)",
          border: "rgba(0, 240, 255, 0.15)",
          borderGlow: "rgba(0, 240, 255, 0.4)",
          purpleBorder: "rgba(139, 92, 246, 0.25)",
          cyan: "#00F0FF",
          purple: "#8B5CF6",
          emerald: "#10B981",
          rose: "#F43F5E",
          amber: "#F59E0B",
          dark: "#0B0E17",
          subtext: "#94A3B8"
        }
      },
      fontFamily: {
        mono: ["JetBrains Mono", "Fira Code", "Courier New", "monospace"],
        sans: ["Inter", "system-ui", "sans-serif"]
      },
      boxShadow: {
        "neon-cyan": "0 0 25px rgba(0, 240, 255, 0.35)",
        "neon-purple": "0 0 25px rgba(139, 92, 246, 0.35)",
        "neon-emerald": "0 0 25px rgba(16, 185, 129, 0.35)",
        "glass": "0 8px 32px 0 rgba(0, 0, 0, 0.37)"
      },
      animation: {
        'pulse-glow': 'pulseGlow 2.5s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'spin-slow': 'spin 12s linear infinite',
      },
      keyframes: {
        pulseGlow: {
          '0%, 100%': { opacity: '0.4', transform: 'scale(1)' },
          '50%': { opacity: '0.9', transform: 'scale(1.05)' },
        }
      }
    },
  },
  plugins: [],
}
