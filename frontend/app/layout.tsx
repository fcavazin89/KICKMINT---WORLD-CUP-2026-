import type { Metadata } from "next";
import { Montserrat, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["400", "700", "800", "900"],
  variable: "--font-display",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "KickMint | Álbum de Figurinhas NFT",
  description:
    "Colecione figurinhas NFT, abra pacotes, monte seu time e ganhe pontos com dados reais do futebol!",
  keywords: ["NFT", "futebol", "figurinhas", "blockchain", "fantasy"],
  openGraph: {
    title: "KickMint - Álbum de Figurinhas NFT",
    description:
      "Colecione figurinhas NFT, abra pacotes e monte o time dos campeões.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="pt-BR"
      className={`${montserrat.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
        />
      </head>
      <body className="font-body antialiased bg-background text-on-surface">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
