
import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "NHBA | National High School Basketball Association",
  description: "One Nation. One Game.",
};

const navigation = [
  { name: "Home", href: "/" },
  { name: "Rankings", href: "/rankings" },
  { name: "Schools", href: "/schools" },
  { name: "Players", href: "/players" },
  { name: "Schedule", href: "/schedule" },
  { name: "Statistics", href: "/statistics" },
  { name: "Championships", href: "/championships" },
  { name: "Awards", href: "/awards" },
  { name: "Portal", href: "/portal" },
  { name: "Register", href: "/register" },
];

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#080d18] text-white">
        <header className="sticky top-0 z-50 border-b border-white/10 bg-[#080d18]/95 backdrop-blur-xl">
          <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <Link href="/" className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-600 text-lg font-black tracking-tight">
                N
              </div>

              <div>
                <div className="text-lg font-black tracking-[0.12em]">
                  NHBA
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-400">
                  One Nation. One Game.
                </div>
              </div>
            </Link>

            <nav className="flex flex-wrap items-center gap-x-5 gap-y-3">
              {navigation.map((item) => (
                <Link
                  key={item.name}
                  href={item.href}
                  className="text-sm font-semibold text-gray-400 transition-colors hover:text-white"
                >
                  {item.name}
                </Link>
              ))}
            </nav>
          </div>
        </header>

        <div className="flex-1">{children}</div>

        <footer className="border-t border-white/10 bg-[#060a12] px-5 py-8">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
            <div>
              <p className="font-black tracking-widest">NHBA</p>
              <p className="mt-1 text-xs text-gray-500">
                National High School Basketball Association
              </p>
            </div>

            <p className="text-xs text-gray-500">
              One Nation. One Game.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
