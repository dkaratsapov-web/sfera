import { Manrope, Space_Grotesk } from 'next/font/google';

const manrope = Manrope({
  subsets: ['latin', 'cyrillic'],
  variable: '--font-manrope',
  display: 'swap'
});
const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-grotesk',
  display: 'swap'
});

export const metadata = {
  metadataBase: new URL('https://проектирование-под-ключ.рф'),
  title: 'СФЕРА — Проектирование объектов коммерческой недвижимости под ключ',
  description: 'Сфера — проектирование объектов коммерческой недвижимости под ключ. Получение разрешения на строительство (РНС), рабочая документация, согласования, сопровождение. Срок от 15 дней.',
  keywords: 'проектирование коммерческой недвижимости, разрешение на строительство, получение РНС, проектная документация, проектирование склада, проектирование магазина, проектирование производства, ГПЗУ, согласование строительства, проект под ключ, проектирование Москва',
  robots: { index: true, follow: true },
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website', locale: 'ru_RU', url: '/',
    title: 'СФЕРА — проектирование коммерческой недвижимости под ключ',
    description: 'Проектирование промышленных, складских и торговых объектов под ключ. Получение РНС, рабочая документация, сопровождение. Срок от 15 дней.'
  }
};

export default function RootLayout({ children }) {
  return (
    <html lang="ru" className={`${manrope.variable} ${spaceGrotesk.variable}`}>
      <head>
        <link rel="stylesheet" href="/css/styles.css?v=10" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=2" />
      </head>
      <body>
        {children}
        <script src="/js/main.js?v=2" defer></script>
      </body>
    </html>
  );
}
