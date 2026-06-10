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
    <html lang="ru">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
        <link rel="stylesheet" href="/css/styles.css" />
        <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='13' fill='none' stroke='%232b36ff' stroke-width='2.5'/%3E%3Cellipse cx='16' cy='16' rx='13' ry='5' fill='none' stroke='%23ff5a1f' stroke-width='2'/%3E%3C/svg%3E" />
      </head>
      <body>
        {children}
        <script src="https://api-maps.yandex.ru/2.1/?apikey=6d0d355d-8b26-4ff4-91a5-b35345d207d3&lang=ru_RU" async></script>
        <script src="/js/main.js" defer></script>
      </body>
    </html>
  );
}
