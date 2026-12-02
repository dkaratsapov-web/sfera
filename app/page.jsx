import fs from 'fs';
import path from 'path';
import { renderBlocks, renderHeader, renderFooter, getBlocks } from '../lib/getBlocks';
import { renderCasesHTML } from '../lib/getCases';
import { renderQuiz } from '../lib/getQuiz';
import { renderProjectCalculator } from '../lib/projectCalculator';

const DOMAIN = 'https://проектирование-под-ключ.рф/';

function extraJsonLd() {
  let out = '';
  const faq = getBlocks().find((b) => b.type === 'faq');
  if (faq && Array.isArray(faq.items) && faq.items.length) {
    out += '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faq.items.map((q) => ({
        '@type': 'Question',
        name: q.q,
        acceptedAnswer: { '@type': 'Answer', text: q.a }
      }))
    }) + '</script>';
  }
  const services = getBlocks().find((b) => b.type === 'services');
  const ps = {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    name: 'Проектная компания «Сфера»',
    alternateName: 'СФЕРА',
    url: DOMAIN,
    image: DOMAIN + 'og.png?v=2',
    description: 'Проектирование объектов коммерческой недвижимости под ключ, получение разрешения на строительство (РНС), рабочая документация и сопровождение.',
    areaServed: ['Москва', 'Московская область', 'Россия'],
    sameAs: ['https://t.me/ProektSfera', 'https://dzen.ru/sfera_eng', 'https://max.ru/join/uBIqNc0W-kG2yKg1faKONsBhA2PuzlB5Xw7ONdVRdkM'],
    telephone: '+7 (910) 531-95-08',
    priceRange: '$$',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'ул. Лидии Базановой, д. 20, оф. 4',
      addressLocality: 'Тверь',
      addressRegion: 'Тверская область',
      postalCode: '170100',
      addressCountry: 'RU'
    },
    parentOrganization: { '@id': DOMAIN + '#organization' },
    knowsAbout: ['проектирование коммерческой недвижимости', 'разрешение на строительство', 'проектная документация', 'ГПЗУ', 'согласование строительства'],
    openingHoursSpecification: {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      opens: '09:00',
      closes: '19:00'
    }
  };
  if (services && Array.isArray(services.items) && services.items.length) {
    ps.hasOfferCatalog = {
      '@type': 'OfferCatalog',
      name: 'Услуги проектирования',
      itemListElement: services.items.map((s) => ({
        '@type': 'Offer',
        itemOffered: { '@type': 'Service', name: s.title, description: s.text }
      }))
    };
  }
  out += '<script type="application/ld+json">' + JSON.stringify(ps) + '</script>';
  return out;
}

function readJSON(p) {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8'));
}
function readFile(p) {
  return fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8');
}

export default function Home() {
  const contacts = readJSON('header.json');
  const header = renderHeader(contacts);
  const footer = renderFooter(readJSON('footer.json'));
  const system = readFile('system.html');

  let html =
    header + '\n  <main>\n' + renderBlocks() + '\n  </main>\n\n' + footer + '\n\n' + system;

  // Кейсы портфолио берутся из content/cases (редактируются в админке).
  html = html.replace('<!-- CASES:AUTO -->', renderCasesHTML());
  // Квиз берётся из content/quiz.json (редактируется в админке).
  html = html.replace('<!-- QUIZ:AUTO -->', renderQuiz());

  // Единый «чертёжный лист»: оборачиваем смежные блоки «О компании» и «Этапы работы»,
  // чтобы фиксированный фон-чертёж был общим и бесшовным (один элемент).
  html = html.replace(
    /(<section class="section" id="about">[\s\S]*?<\/section>)\s*(<section class="section section--dark" id="stages">[\s\S]*?<\/section>)/,
    '<div class="drawing-sheet">\n$1\n\n$2\n</div>'
  );

  html = html.replace(
    /(<section class="section section--mist" id="projects">[\s\S]*?<\/section>)\s*(<section class="section" id="telegram">[\s\S]*?<\/section>)/,
    (_, projects, channels) => '<div class="home-project-sheet">' + projects +
      renderProjectCalculator(contacts, { embedded: true }) + channels + '</div>'
  );

  html += extraJsonLd();

  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
