import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { MotionProvider } from "@/components/providers/motion-provider";
import { RegistroServiceWorker } from "@/components/pwa/registro-service-worker";
import { PromptInstalacion } from "@/components/pwa/prompt-instalacion";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: {
    default: "Koontar — Cada decisión cuenta",
    template: "%s · Koontar",
  },
  description:
    "Sistema integral de finanzas personales. Presupuestos, metas, deudas y patrimonio en un solo lugar.",
  applicationName: "Koontar",
  appleWebApp: {
    capable: true,
    // `default` deja la barra de estado legible sobre el fondo claro de la app.
    statusBarStyle: "default",
    title: "Koontar",
  },
  formatDetection: { telephone: false },

  // Apple ignora por completo el manifest, así que su icono se declara aquí.
  icons: {
    icon: [
      { url: "/icons/favicon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  // Pinta la barra de estado cuando la app corre instalada. Debe igualar el
  // fondo real del TopBar (`bg-background/85`) o se ve una franja de otro color
  // sobre él. Son los tokens `--background` de `globals.css` convertidos de
  // OKLCH a sRGB — los valores verdes anteriores (#0f5a41/#0f231f) no
  // correspondían a ningún color del sistema de diseño.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f6f9" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1624" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className={`${jakarta.variable} font-sans antialiased`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          {/*
            Envuelve TODO, no solo el onboarding: el dashboard anima contadores,
            las hojas modales entran deslizando y los gráficos tienen
            transiciones. La preferencia de movimiento reducido es del sistema y
            del usuario, no de una pantalla.
          */}
          <MotionProvider>
            {children}
            <RegistroServiceWorker />
            <PromptInstalacion />
          </MotionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
