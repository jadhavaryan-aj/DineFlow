import "@fontsource-variable/inter";
import "./globals.css";
import { Toaster } from "sonner";
export const metadata = {
  title:
    (process.env.NEXT_PUBLIC_BRAND || "DineFlow") +
    " | QR ordering for restaurants",
  description:
    "Digital menus, live kitchen tickets and table service for Indian restaurants.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Toaster richColors />
      </body>
    </html>
  );
}
