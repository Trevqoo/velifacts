import type { Metadata, Viewport } from 'next';
import './globals.css';
import { PlatformProvider } from '../context/PlatformContext';

export const metadata: Metadata = {
  title: 'VeliFacts — Autonomous Software Auditing, Security & Beta Readiness',
  description:
    'The deterministic cloud platform to test, audit, secure, and improve websites, APIs, and software systems with hard RFC/W3C evidence in seconds.'
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="light" suppressHydrationWarning>
      <body className="antialiased selection:bg-brand-600 selection:text-white">
        <PlatformProvider>{children}</PlatformProvider>
      </body>
    </html>
  );
}
