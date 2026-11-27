import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { accessibleShade, darker } from '@/lib/color';
import { getSettings } from '@/lib/server/context';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettings();
  return {
    title: { default: `Marcações · ${settings.companyName}`, template: `%s · Marcações ${settings.companyName}` },
    description: 'Marcação de massagens e consultas médicas para colaboradores.',
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0092bc' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();
  const style = {
    '--brand': settings.brandPrimary,
    '--brand-strong': accessibleShade(settings.brandPrimary),
    '--brand-deep': darker(settings.brandPrimary),
    '--brand-secondary': accessibleShade(settings.brandSecondary),
  } as React.CSSProperties;
  return (
    <html lang="pt-PT" className={inter.variable} style={style}>
      <body className="flex min-h-screen flex-col font-sans">
        <a href="#conteudo" className="skip-link">
          Saltar para o conteúdo
        </a>
        <SiteHeader />
        <main id="conteudo" className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
