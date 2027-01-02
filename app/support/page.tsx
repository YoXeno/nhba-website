import type { Metadata } from "next";
import SupportCenter from "./support-center";
import "../portal.css";

export const metadata: Metadata = { title: "Support | NHBA", robots: { index: false, follow: false } };

export default function SupportPage() {
  return <SupportCenter />;
}
