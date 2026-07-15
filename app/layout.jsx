import Script from 'next/script';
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
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website', locale: 'ru_RU', url: '/', siteName: 'СФЕРА',
    title: 'СФЕРА — проектирование коммерческой недвижимости под ключ',
    description: 'Проектирование промышленных, складских и торговых объектов под ключ. Получение РНС, рабочая документация, сопровождение. Срок от 15 дней.',
    images: [{ url: '/og.png?v=2', width: 1200, height: 630, alt: 'СФЕРА — проектирование коммерческой недвижимости под ключ' }]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'СФЕРА — проектирование коммерческой недвижимости под ключ',
    description: 'Проектирование под ключ. Получение РНС, рабочая документация, сопровождение. Срок от 15 дней.',
    images: ['/og.png?v=2']
  }
};

export const viewport = { themeColor: '#ffffff' };

export default function RootLayout({ children }) {
  return (
    <html lang="ru" className={`${manrope.variable} ${spaceGrotesk.variable}`}>
      <head>
        <meta name="yandex-verification" content="dd25e47bfaa20076" />
        <meta name="google-site-verification" content="ktK8k6pecUDaVQEFuP5IlRkopcDFiJrPSEUTIkungVk" />
        <link rel="stylesheet" href="/css/styles.css?v=53" />
        <link rel="icon" type="image/png" href="/favicon.png?v=3" />
        <link rel="apple-touch-icon" href="/favicon.png?v=3" />
        <link rel="manifest" href="/site.webmanifest" />
        <link rel="dns-prefetch" href="https://api-maps.yandex.ru" />
        <link rel="preconnect" href="https://api-maps.yandex.ru" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://mc.yandex.ru" />
      </head>
      <body>
        {children}
        <script src="/js/main.js?v=18" defer></script>
        <Script id="yandex-metrika" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: `
          (function(m,e,t,r,i,k,a){
            m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
            m[i].l=1*new Date();
            for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
            k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)
          })(window, document,'script','https://mc.yandex.ru/metrika/tag.js?id=110089691', 'ym');
          ym(110089691, 'init', {ssr:true, webvisor:true, clickmap:true, ecommerce:"dataLayer", referrer: document.referrer, url: location.href, accurateTrackBounce:true, trackLinks:true});
        ` }} />
        <noscript><div><img src="https://mc.yandex.ru/watch/110089691" style={{ position: 'absolute', left: '-9999px' }} alt="" /></div></noscript>
        <script src="https://cdn.callibri.ru/callibri.js" type="text/javascript" charSet="utf-8" defer></script>
      </body>
    </html>
  );
}
