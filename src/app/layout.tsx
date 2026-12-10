import type { Metadata } from "next";
import { Archivo, Source_Serif_4 } from "next/font/google";
import { Header } from "@/components/Header";
import "./globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });
const serif = Source_Serif_4({ variable: "--font-source-serif", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Yieldpoint", template: "%s | Yieldpoint" },
  description: "Stress-test AI agents against their own policy. Find where your agent yields, before your users do.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivo.variable} ${serif.variable}`}>
      <body className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 w-full max-w-[1240px] mx-auto px-5 sm:px-8 pb-24">{children}</main>
      </body>
    </html>
  );
}
