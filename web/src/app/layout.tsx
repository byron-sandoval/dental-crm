import type { Metadata } from "next";
import "@fontsource-variable/geist";
import "./globals.css";

export const metadata: Metadata = {
  title: "Panel | Dental CRM",
  description: "Acceso del equipo de la clínica a Dental CRM.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="antialiased">
      <body>{children}</body>
    </html>
  );
}
