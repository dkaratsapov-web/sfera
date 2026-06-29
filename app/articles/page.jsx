import fs from 'fs';
import path from 'path';
import { getAllArticles, articleCover } from '../../lib/getArticles';
import { renderHeader, renderFooter } from '../../lib/getBlocks';

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const part = (n) => fs.readFileSync(path.join(process.cwd(), 'content', n), 'utf8');
const readJSON = (n) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', n), 'utf8'));

export const metadata = {
  title: 'Статьи о проектировании и получении РНС — СФЕРА',
  description: 'Полезные статьи о проектировании коммерческой недвижимости и получении разрешения на строительство (РНС): инструкции по РНС, состав проектной документации, анализ участка, типы объектов, сопровождение строительства.',
  keywords: 'разрешение на строительство, получение РНС, проектирование коммерческой недвижимости, проектная документация, анализ земельного участка, типы коммерческих объектов, сопровождение строительства',
  alternates: { canonical: '/articles/' },
  openGraph: { type: 'website', locale: 'ru_RU', url: '/articles/', siteName: 'СФЕРА', title: 'Статьи о проектировании и получении РНС — СФЕРА', description: 'Инструкции по РНС, состав документации, анализ участка, типы объектов, сопровождение строительства.', images: ['/og.png?v=2'] },
  twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] }
};

export default function ArticlesPage() {
  const arts = getAllArticles();
  const cards = arts.map((a) => {
    const c = articleCover(a);
    const img = c.cover ? '<img class="article-card__img" src="' + c.cover + '" alt="' + esc(a.title) + '" loading="lazy" decoding="async" />' : '';
    return '<a class="article-card" href="/articles/' + a.slug + '/">' +
      '<div class="article-card__cover" style="--g1:' + c.g1 + ';--g2:' + c.g2 + '">' + img + '<span class="article-card__cat">' + esc(a.category) + '</span></div>' +
      '<div class="article-card__body"><h2>' + esc(a.title) + '</h2><p>' + esc(a.description) + '</p><span class="article-card__more">Читать статью →</span></div>' +
      '</a>';
  }).join('');

  const main =
    '<main>' +
    '<section class="section page-head"><div class="container"><nav class="breadcrumbs"><a href="/">Главная</a> — Статьи</nav><h1 class="h2">Полезные статьи</h1><p class="section__desc">Разбираем, как получить разрешение на строительство, как устроено проектирование коммерческой недвижимости, зачем нужен анализ участка и как сопровождается стройка до ввода в эксплуатацию.</p></div></section>' +
    '<section class="section" style="padding-top:0"><div class="container"><div class="articles-grid">' + cards + '</div></div></section>' +
    '<section class="section seo"><div class="container"><h2 class="seo__title">Проектирование коммерческой недвижимости и получение РНС под ключ</h2><p>«Сфера» — инженерно-проектное бюро полного цикла: проектирование промышленных, складских, торговых и административных объектов, разработка проектной документации, сопровождение получения разрешения на строительство (РНС) и ввода объекта в эксплуатацию. Москва, Московская область и другие регионы. Срок проекта — от 15 дней.</p><ul class="seo__tags"><li>проектирование коммерческой недвижимости под ключ</li><li>получение разрешения на строительство</li><li>как получить РНС</li><li>проектирование склада</li><li>проектирование магазина</li><li>проектирование производства</li><li>проектирование автосервиса</li><li>разработка проектной документации</li><li>анализ земельного участка</li><li>согласование строительства</li><li>авторский надзор</li><li>ввод объекта в эксплуатацию</li></ul></div></section>' +
    '</main>';

  const html = renderHeader(readJSON('header.json')) + main + part('_leadmodal.html') + renderFooter(readJSON('footer.json')) + '<div class="toast" id="toast"></div>';
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
