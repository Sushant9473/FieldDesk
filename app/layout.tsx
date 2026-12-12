import "@fontsource-variable/inter/index.css";
import "./globals.css";
export const metadata = {
  title: "FieldDesk · Field operations",
  description:
    "Plan visits, review field reports and track materials and payments.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/favicon.svg", apple: "/icon-192.png" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
