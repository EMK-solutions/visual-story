import type { Metadata } from 'next';
import { SiteBar } from '@/components/SiteBar';
import './project-fonts';
import './globals.css';

export const metadata: Metadata = {
  title: 'Visual Story',
  description: 'Preview a story by seeking element state on a 16:9 stage.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SiteBar />
        {children}
      </body>
    </html>
  );
}
