import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Waffo Test — ScanInsta",
  robots: { index: false, follow: false },
};

export default function WaffoTestLayout({ children }: { children: React.ReactNode }) {
  return children;
}
