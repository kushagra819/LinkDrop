import type { Metadata } from "next";
import localFont from "next/font/local";
import { ThemeProvider } from "./_components/ThemeProvider";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});
export const metadata: Metadata = { title:'LinkDrop · Instagram automation', robots:{index:false,follow:false} };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable}  font-sans min-h-screen bg-[#f8f9fd] text-[#191a30] antialiased selection:bg-[#22221f] selection:text-[#faf9f6] dark:bg-[#09090b] dark:text-neutral-100 dark:selection:bg-neutral-100 dark:selection:text-neutral-950`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange={false}
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
