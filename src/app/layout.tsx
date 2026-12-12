import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import MotionProvider from '@/components/MotionProvider';
import { SITE } from '@/lib/site';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

const DESCRIPTION =
  'A community for sickle cell warriors and everyone touched by sickle cell to share stories, find resources and feel understood.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: 'Beyond the Pain',
  description: DESCRIPTION,
  keywords: ['beyond the pain', 'sickle cell', 'sickle cell disease', 'sickle cell warrior', 'caregivers', 'stories', 'community'],
  openGraph: {
    title: 'Beyond the Pain',
    description: DESCRIPTION,
    url: 'https://beyondthepain.vercel.app',
    siteName: 'Beyond the Pain',
    images: [
      {
        url: '/logo.png', // Assuming logo.png is in public folder
        width: 800,
        height: 600,
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Beyond the Pain',
    description: DESCRIPTION,
    images: ['/logo.png'],
  },
  icons: {
    icon: '/logo.png',
  },
  verification: {
    google: 'MKL__ul2APApMxxaR9i3zYBV79qDfb0PwYsHxD7rhCI',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} min-h-screen`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                navigator.serviceWorker.getRegistrations().then((registrations) => {
                  if (registrations.length > 0) {
                    Promise.all(registrations.map(r => r.unregister())).then(() => {
                      console.log('Stale service worker(s) cleared. Reloading page...');
                      window.location.reload();
                    });
                  }
                });
              }
            `,
          }}
        />
      </head>
      <body className="antialiased min-h-screen flex flex-col bg-background text-foreground" suppressHydrationWarning>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-white focus:text-gray-900 focus:shadow-lg focus:ring-2 focus:ring-accent"
        >
          Skip to content
        </a>
        <MotionProvider>
          <Navbar />
          <main id="main-content" tabIndex={-1} className="flex-grow pt-28 pb-16 focus:outline-none">
            {children}
          </main>
          <Footer />
        </MotionProvider>
      </body>
    </html>
  );
}
