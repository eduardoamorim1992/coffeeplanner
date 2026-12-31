import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

const token = (name: string) => `hsl(var(--${name}) / <alpha-value>)`;
/** Cor de estado: o nome puro pinta bolinhas, barras e fundos; "-ink" é a mesma cor para texto. */
const status = (name: string) => ({ DEFAULT: token(name), ink: token(`${name}-ink`) });
/** Cor de estado por cima de um fundo cheio (bg-card): o desenho de fundo do tema não passa por trás do texto. */
const tint = (name: string) => `linear-gradient(hsl(var(--${name}) / 0.1), hsl(var(--${name}) / 0.1))`;

// As cores, letras e formas vêm do tema escolhido (src/looks.css).
export default {
  darkMode: ["class"],

  content: [
    "./index.html",
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],

  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },

    extend: {
      fontFamily: {
        sans: ["var(--font-sans)"],
        mono: ["var(--font-mono)"],
      },
      fontWeight: {
        semibold: "var(--semibold)",
      },

      letterSpacing: {
        tight: "var(--tight-spacing)",
      },

      colors: {
        border: token("border"),
        input: token("input"),
        ring: token("ring"),

        background: token("background"),
        foreground: token("foreground"),

        primary: {
          DEFAULT: token("primary"),
          foreground: token("primary-foreground"),
        },
        muted: {
          DEFAULT: token("muted"),
          foreground: token("muted-foreground"),
        },
        popover: {
          DEFAULT: token("popover"),
          foreground: token("popover-foreground"),
        },
        card: {
          DEFAULT: token("card"),
          foreground: token("card-foreground"),
        },

        danger: {
          ...status("danger"),
          solid: token("danger-solid"),
          foreground: token("danger-foreground"),
        },
        info: status("info"),
        quiet: status("quiet"),
        success: {
          ...status("success"),
          foreground: token("success-foreground"),
        },
        warning: status("warning"),

        sidebar: {
          DEFAULT: token("sidebar-background"),
          foreground: token("sidebar-foreground"),
          accent: token("sidebar-accent"),
          border: token("sidebar-border"),
        },
      },
      // Texto na cor principal usa o tom que se lê sobre o fundo; botões e barras usam o tom cheio.
      textColor: {
        primary: { DEFAULT: token("primary-ink") },
      },

      backgroundImage: {
        "tint-danger": tint("danger"),
        "tint-success": tint("success"),
        "tint-warning": tint("warning"),
      },

      borderRadius: {
        "3xl": "calc(var(--radius) * 2)",
        "2xl": "calc(var(--radius) * 4 / 3)",
        xl: "var(--radius)",
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        DEFAULT: "calc(var(--radius) / 3)",
      },

      boxShadow: {
        button: "var(--button-shadow)",
        control: "var(--control-shadow)",
        menu: "var(--menu-shadow)",
        dialog: "var(--dialog-shadow)",
      },

      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },

        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },

        "fade-in": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },

        "slide-in": {
          from: { opacity: "0", transform: "translateX(-12px)" },
          to: { opacity: "1", transform: "translateX(0)" },
        },

        "pulse-glow": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.6" },
        },

        /* 🔥 CORRETO PARA LOOP INFINITO */
        marquee: {
          "0%": { transform: "translateX(0%)" },
          "100%": { transform: "translateX(-50%)" },
        },
      },

      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in": "fade-in 0.4s ease-out",
        "slide-in": "slide-in 0.3s ease-out",
        "pulse-glow": "pulse-glow 2s ease-in-out infinite",

        /* 🔥 TICKER SUAVE */
        marquee: "marquee 25s linear infinite",
      },
    },
  },

  plugins: [tailwindcssAnimate],
} satisfies Config;