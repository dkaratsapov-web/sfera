import fs from 'fs';
import path from 'path';
import { Manrope } from 'next/font/google';

const manrope = Manrope({
  subsets: ['latin', 'cyrillic'],
  variable: '--font-manrope',
  display: 'fallback',
  adjustFontFallback: true,
  fallback: ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Arial', 'sans-serif']
});

// Инлайн CSS первого экрана: убираем render-blocking внешнего файла (сборка SSG).
const inlineCss = fs
  .readFileSync(path.join(process.cwd(), 'public/css/styles.css'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ')
  .trim();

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
    <html lang="ru" className={`${manrope.variable}`}>
      <head>
        <meta name="yandex-verification" content="dd25e47bfaa20076" />
        <style dangerouslySetInnerHTML={{ __html: inlineCss }} />
        <link rel="icon" type="image/png" href="/favicon.png?v=3" />
        <link rel="apple-touch-icon" href="/favicon.png?v=3" />
        <link rel="manifest" href="/site.webmanifest" />
        <link rel="dns-prefetch" href="https://api-maps.yandex.ru" />
        <link rel="preconnect" href="https://api-maps.yandex.ru" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://mc.yandex.ru" />
      </head>
      <body>
        {children}
        <div className="float-msgs" aria-label="Связаться в мессенджере">
          <a className="msg-btn msg-btn--tg" href="https://t.me/Sferaproekt" target="_blank" rel="noopener" aria-label="Написать в Telegram">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.94 4.64 18.9 19c-.22 1.01-.83 1.26-1.68.78l-4.64-3.42-2.24 2.16c-.25.25-.46.46-.93.46l.33-4.73 8.6-7.77c.37-.33-.08-.52-.58-.19l-10.63 6.7-4.58-1.43c-1-.31-1.01-1 .21-1.48l17.9-6.9c.83-.31 1.56.19 1.29 1.48z" /></svg>
          </a>
          <a className="msg-btn msg-btn--max" href="https://max.ru/u/f9LHodD0cOJnnRGxFYuB6jjD595V60rUP_dC4slTL9vbu1ZBiY3dTpJfwj0" target="_blank" rel="noopener" aria-label="Написать в MAX">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3C6.5 3 2 6.9 2 11.6c0 2.5 1.3 4.7 3.3 6.2-.12 1.1-.7 2.6-1.6 3.7 1.8-.2 3.6-.9 4.9-1.8 1.1.3 2.2.5 3.4.5 5.5 0 10-3.9 10-8.6S17.5 3 12 3z" /></svg>
          </a>
          <a className="msg-btn msg-btn--wa" href="https://wa.me/79105319508" target="_blank" rel="noopener" aria-label="Написать в WhatsApp">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm0 18.15a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.23 8.24-8.23 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.82c0 4.54-3.69 8.23-8.23 8.23zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.51.11-.11.25-.29.37-.43.13-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.42-.56-.43h-.47c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28z" /></svg>
          </a>
        </div>
        <script src="/js/main.js?v=18" defer></script>
        <script dangerouslySetInnerHTML={{ __html: `
          (function(m,e,t,r,i,k,a){
            m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
            m[i].l=1*new Date();
            for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
            k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)
          })(window, document,'script','https://mc.yandex.ru/metrika/tag.js?id=110089691', 'ym');
          ym(110089691, 'init', {ssr:true, webvisor:true, clickmap:true, ecommerce:"dataLayer", referrer: document.referrer, url: location.href, accurateTrackBounce:true, trackLinks:true});
        ` }} />
        <noscript><div><img src="https://mc.yandex.ru/watch/110089691" style={{ position: 'absolute', left: '-9999px' }} alt="" /></div></noscript>
        <script dangerouslySetInnerHTML={{ __html: `
          addEventListener('load',function(){setTimeout(function(){var s=document.createElement('script');s.src='https://cdn.callibri.ru/callibri.js';s.defer=true;document.body.appendChild(s);},1500);});
        ` }} />
      </body>
    </html>
  );
}
