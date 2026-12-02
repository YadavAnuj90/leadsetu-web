import type { Metadata } from 'next';
import { Inter, Space_Grotesk } from 'next/font/google';
import AuthUxOverlays from '@/components/shared/AuthUxOverlays';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-brand',
});

export const metadata: Metadata = {
  title: 'DialMint — Mint Every Lead Into Revenue',
  description:
    "India's AI-powered B2B CRM for SMEs. Capture, qualify, and close leads 3x faster with WhatsApp integration and smart pipelines.",
  keywords: [
    'CRM',
    'AI CRM',
    'Indian B2B CRM',
    'WhatsApp CRM',
    'Lead Management',
    'Sales CRM India',
  ],
  icons: {
    icon: '/logo.png',
    apple: '/logo.png',
  },
  openGraph: {
    title: 'DialMint — Mint Every Lead Into Revenue',
    description: "India's AI-powered B2B CRM for SMEs.",
    type: 'website',
    locale: 'en_IN',
  },
};

const themeInitScript = `
(function() {
  try {
    var savedMode = localStorage.getItem('leadsetu-theme') || localStorage.getItem('leadsetu_theme');
    var isDark = savedMode === 'dark';
    var savedColor = localStorage.getItem('leadsetu-color-theme') || 'static-blue';
    var root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
    }
    root.setAttribute('data-color-theme', savedColor);
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${spaceGrotesk.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className={inter.className}>
        {children}
        <AuthUxOverlays />
      </body>
    </html>
  );
}
