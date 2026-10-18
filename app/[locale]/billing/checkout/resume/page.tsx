import type { Metadata } from "next";
import PassCheckoutResume from "@/components/PassCheckoutResume";

export const metadata: Metadata = {
  title: "Continue checkout — ScanInsta",
  robots: { index: false, follow: false },
};

export default function PassCheckoutResumePage() {
  return <PassCheckoutResume />;
}
