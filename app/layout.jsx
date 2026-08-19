import { Manrope } from 'next/font/google';

const manrope = Manrope({
  subsets: ['latin', 'cyrillic'],
  variable: '--font-manrope',
  display: 'optional',
  adjustFontFallback: true,
  fallback: ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Arial', 'sans-serif']
});

export const metadata = {
  metadataBase: new URL('https://проектирование-под-ключ.рф'),
  title: 'Проектирование коммерческой недвижимости и РНС под ключ — СФЕРА',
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
        <link rel="stylesheet" href="/css/styles.css?v=82" />
        <link rel="icon" type="image/png" href="/favicon.png?v=3" />
        <link rel="apple-touch-icon" href="/favicon.png?v=3" />
        <link rel="manifest" href="/site.webmanifest" />
        <link rel="dns-prefetch" href="https://api-maps.yandex.ru" />
        <link rel="preconnect" href="https://api-maps.yandex.ru" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://mc.yandex.ru" />
        <link rel="dns-prefetch" href="https://api.tgtrack.ru" />
        <link rel="dns-prefetch" href="https://max.tgtrack.ru" />
      </head>
      <body>
        {children}
        <div className="float-msgs" role="group" aria-label="Связаться в мессенджере">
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
        <div className="mfab" id="mfab">
          <div className="mfab__menu" role="menu">
            <a className="mfab__item mfab__item--wa" href="https://wa.me/79105319508" target="_blank" rel="noopener" role="menuitem"><span className="mfab__ic"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm4.52 14.19c-.25.12-1.47.6-1.69.66-.43.06-.97.09-1.56-.1-.36-.11-.82-.26-1.41-.52-2.48-1.07-4.11-3.57-4.23-3.74-.12-.16-1.01-1.34-1.01-2.56 0-1.22.64-1.82.86-2.07.23-.25.49-.31.66-.31h.47c.16.01.36-.05.56.43.2.5.7 1.72.76 1.84.06.12.1.26.02.43-.08.16-.12.27-.25.41-.12.14-.26.32-.37.43-.12.13-.25.26-.11.51.15.25.64 1.06 1.38 1.72.94.84 1.74 1.11 1.99 1.23.25.13.4.11.54-.06.15-.16.63-.72.79-.97.16-.25.32-.21.56-.13.23.09 1.44.68 1.69.81.25.12.42.18.47.28.06.11.06.6-.14 1.18z"/></svg></span><span className="mfab__lbl">WhatsApp</span></a>
            <a className="mfab__item mfab__item--tg" href="https://t.me/Sferaproekt" target="_blank" rel="noopener" role="menuitem"><span className="mfab__ic"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.94 4.64 18.9 19c-.22 1.01-.83 1.26-1.68.78l-4.64-3.42-2.24 2.16c-.25.25-.46.46-.93.46l.33-4.73 8.6-7.77c.37-.33-.08-.52-.58-.19l-10.63 6.7-4.58-1.43c-1-.31-1.01-1 .21-1.48l17.9-6.9c.83-.31 1.56.19 1.29 1.48z"/></svg></span><span className="mfab__lbl">Telegram</span></a>
            <a className="mfab__item mfab__item--max" href="https://max.ru/u/f9LHodD0cOJnnRGxFYuB6jjD595V60rUP_dC4slTL9vbu1ZBiY3dTpJfwj0" target="_blank" rel="noopener" role="menuitem"><span className="mfab__ic"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3C6.5 3 2 6.9 2 11.6c0 2.5 1.3 4.7 3.3 6.2-.12 1.1-.7 2.6-1.6 3.7 1.8-.2 3.6-.9 4.9-1.8 1.1.3 2.2.5 3.4.5 5.5 0 10-3.9 10-8.6S17.5 3 12 3z"/></svg></span><span className="mfab__lbl">MAX</span></a>
            <a className="mfab__item mfab__item--phone" href="tel:+79105319508" role="menuitem"><span className="mfab__ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg></span><span className="mfab__lbl">Позвонить</span></a>
          </div>
          <button type="button" className="mfab__toggle" aria-label="Связаться" aria-expanded="false" aria-controls="mfab">
            <svg className="mfab__i-open" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.5 2 2 5.8 2 10.5c0 2.6 1.4 4.9 3.6 6.5-.1 1.2-.7 2.8-1.7 3.9 1.9-.2 3.9-1 5.3-2 .9.2 1.8.3 2.8.3 5.5 0 10-3.8 10-8.5S17.5 2 12 2zM8 12a1.4 1.4 0 1 1 0-2.8 1.4 1.4 0 0 1 0 2.8zm4 0a1.4 1.4 0 1 1 0-2.8 1.4 1.4 0 0 1 0 2.8zm4 0a1.4 1.4 0 1 1 0-2.8 1.4 1.4 0 0 1 0 2.8z"/></svg>
            <svg className="mfab__i-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <script src="/js/main.js?v=25" defer></script>
        <script dangerouslySetInnerHTML={{ __html: `
          (function(m,e,t,r,i,k,a){
            m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
            m[i].l=1*new Date();
            for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
            k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)
          })(window, document,'script','https://mc.yandex.ru/metrika/tag.js?id=110089691', 'ym');
          ym(110089691, 'init', {webvisor:true, clickmap:true, ecommerce:"dataLayer", accurateTrackBounce:true, trackLinks:true});
        ` }} />
        {/* Пиксель для посетителей без JS. Разметка вставляется строкой намеренно:
            для <img> в JSX React добавляет в <head> <link rel="preload" as="image">,
            браузер дёргает /watch/ ещё до загрузки счётчика — без referrer и меток,
            и Метрика записывает такие визиты в источник «Не определено». */}
        <noscript dangerouslySetInnerHTML={{ __html: '<div><img src="https://mc.yandex.ru/watch/110089691" style="position:absolute; left:-9999px;" alt="" /></div>' }} />
        {/* Трекинг подписок (tgtrack), привязан к счётчику Яндекс.Метрики 110089691 */}
        <script src="https://api.tgtrack.ru/API/landing_script/v1/?linkID=91cff79432f29c&type=ya&counterID=110089691" type="text/javascript" defer></script>
        <script src="https://max.tgtrack.ru/API/landing_script/v1/?linkID=6f86e856a9bfd&type=ya&counterID=110089691" type="text/javascript" defer></script>
        <script dangerouslySetInnerHTML={{ __html: `
          addEventListener('load',function(){setTimeout(function(){var s=document.createElement('script');s.src='https://cdn.callibri.ru/callibri.js';s.defer=true;document.body.appendChild(s);},1500);});
        ` }} />
        {/* Чат-ассистент временно снят с сайта: без ключа YandexGPT он отвечал
            по базе знаний и промахивался. Код на месте — public/js/chat.js,
            public/chat.php, стили .chat* в styles.css. Чтобы вернуть, снять
            комментарий ниже (порядок подключения ИИ — docs/ai-assistant.md).
        <script dangerouslySetInnerHTML={{ __html: `
          addEventListener('load',function(){setTimeout(function(){var s=document.createElement('script');s.src='/js/chat.js?v=1';s.defer=true;document.body.appendChild(s);},900);});
        ` }} /> */}
      </body>
    </html>
  );
}
