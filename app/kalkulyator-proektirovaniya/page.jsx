import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter, breadcrumbJsonLd, orgJsonLd } from '../../lib/getBlocks';
import { renderProjectCalculator } from '../../lib/projectCalculator';

const slug = '/kalkulyator-proektirovaniya/';
const title = 'Калькулятор стоимости проектирования и РНС';
const description = 'Рассчитайте бюджет проектирования коммерческого объекта, инженерных изысканий и получения разрешения на строительство. Ввод в эксплуатацию показан отдельно.';
const read = (name) => fs.readFileSync(path.join(process.cwd(), 'content', name), 'utf8');

export const metadata = {
  title, description, alternates: { canonical: slug },
  openGraph: { type: 'website', locale: 'ru_RU', title, description, url: slug, images: ['/og.png?v=2'] }
};

export default function ProjectCalculatorPage() {
  const contacts = JSON.parse(read('parts/header.json'));
  const header = renderHeader(contacts);
  const footer = renderFooter(JSON.parse(read('parts/footer.json')));
  const system = read('parts/system.html').replace('<!-- QUIZ:AUTO -->', '');
  const main = renderProjectCalculator(contacts);
  const crumbs = breadcrumbJsonLd([{ name: 'Главная', path: '/' }, { name: 'Калькулятор проектирования', path: slug }]);
  const appLd = '<script type="application/ld+json">' + JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: title,
    description,
    url: 'https://проектирование-под-ключ.рф' + slug,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    inLanguage: 'ru-RU',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'RUB' },
    provider: { '@type': 'Organization', '@id': 'https://проектирование-под-ключ.рф/#organization', name: 'Проектная компания «Сфера»' }
  }) + '</script>';
  return <div className="project-calc-screen" dangerouslySetInnerHTML={{ __html: header + main + footer + system + orgJsonLd() + appLd + crumbs }} />;
}
