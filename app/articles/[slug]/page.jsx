import fs from 'fs';
import path from 'path';
import { marked } from 'marked';
import { getAllArticles, getArticle, articleCover } from '../../../lib/getArticles';
import { renderHeader, renderFooter } from '../../../lib/getBlocks';
import { renderQuiz, stripSharedJsonLd } from '../../../lib/getQuiz';

const DOMAIN = 'https://проектирование-под-ключ.рф/';
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const part = (n) => fs.readFileSync(path.join(process.cwd(), 'content', n), 'utf8');
const readJSON = (n) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', n), 'utf8'));

export function generateStaticParams() {
  return getAllArticles().map((a) => ({ slug: a.slug }));
}

export function generateMetadata({ params }) {
  const a = getArticle(params.slug);
  // Для соцсетей и поиска отдаём обложку самой статьи, а не общий баннер сайта
  const img = a.cover || '/og.png?v=2';
  return {
    title: (a.metaTitle || a.title) + ' — СФЕРА',
    description: a.description,
    keywords: a.keywords,
    alternates: { canonical: '/articles/' + a.slug + '/' },
    openGraph: {
      type: 'article', locale: 'ru_RU', url: '/articles/' + a.slug + '/', siteName: 'СФЕРА',
      title: a.title, description: a.description, images: [img],
      publishedTime: a.date, modifiedTime: a.date, section: a.category
    },
    twitter: { card: 'summary_large_image', title: a.title, description: a.description, images: [img] }
  };
}

// «Читайте также»: сначала статьи той же категории, затем остальные по порядку.
function relatedArticles(a, all, limit = 6) {
  const rest = all.filter((x) => x.slug !== a.slug);
  const same = rest.filter((x) => x.category === a.category);
  const other = rest.filter((x) => x.category !== a.category);
  return same.concat(other).slice(0, limit);
}

export default function ArticlePage({ params }) {
  const a = getArticle(params.slug);
  const cov = articleCover(a);
  const bodyHtml = marked.parse(a.body || '');
  const faq = Array.isArray(a.faq) ? a.faq : [];
  const faqHtml = faq.length
    ? '<h2>Часто задаваемые вопросы</h2><div class="faq">' +
      faq.map((q) => '<details class="faq__item"><summary>' + esc(q.question) + '<i></i></summary><div class="faq__a">' + esc(q.answer) + '</div></details>').join('') +
      '</div>'
    : '';
  const related = relatedArticles(a, getAllArticles()).map((o) => {
    const oc = articleCover(o);
    return '<a class="related-card" href="/articles/' + o.slug + '/">' +
      '<span class="related-card__cover" style="--g1:' + oc.g1 + ';--g2:' + oc.g2 + '">' +
      (oc.cover ? '<img src="' + oc.cover + '" alt="' + esc(o.title) + '" loading="lazy" decoding="async" width="160" height="90" />' : '') + '</span>' +
      '<span class="related-card__text"><b>' + esc(o.title) + '</b><i>' + esc(o.category) + '</i></span>' +
      '</a>';
  }).join('');

  const imgAbs = DOMAIN.replace(/\/$/, '') + (a.cover || '/og.png?v=2');
  const jsonld =
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'Article', headline: a.metaTitle || a.title, name: a.title, description: a.description, image: imgAbs, keywords: a.keywords, articleSection: a.category, author: { '@type': 'Organization', name: 'СФЕРА', url: DOMAIN }, publisher: { '@type': 'Organization', name: 'СФЕРА', logo: { '@type': 'ImageObject', url: DOMAIN + 'favicon.png' } }, datePublished: a.date || '2026-02-01', dateModified: a.date || '2026-02-01', inLanguage: 'ru-RU', isPartOf: { '@type': 'Blog', name: 'Статьи о проектировании и получении РНС', url: DOMAIN + 'articles/' }, mainEntityOfPage: { '@type': 'WebPage', '@id': DOMAIN + 'articles/' + a.slug + '/' } }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Главная', item: DOMAIN }, { '@type': 'ListItem', position: 2, name: 'Статьи', item: DOMAIN + 'articles/' }, { '@type': 'ListItem', position: 3, name: a.metaTitle || a.title, item: DOMAIN + 'articles/' + a.slug + '/' }] }) + '</script>' +
    (faq.length ? '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer } })) }) + '</script>' : '');

  const main =
    '<main>' +
    '<section class="section page-head"><div class="container"><nav class="breadcrumbs"><a href="/">Главная</a> — <a href="/articles/">Статьи</a> — ' + esc(a.category) + '</nav></div></section>' +
    '<section class="section" style="padding-top:0"><div class="container">' +
    '<div class="article-hero" style="--g1:' + cov.g1 + ';--g2:' + cov.g2 + '">' +
    (cov.cover ? '<img class="article-hero__img" src="' + cov.cover + '" alt="' + esc(a.title) + '" decoding="async" />' : '') +
    '<div class="article-hero__overlay"><span class="article-hero__cat">' + esc(a.category) + '</span><h1 class="article-hero__title">' + esc(a.title) + '</h1></div></div>' +
    '<article class="article article--single">' +
    bodyHtml + faqHtml +
    '<div class="article-cta"><div><b>Нужна консультация по вашему объекту?</b><span>Бесплатно проверим участок и подскажем по <a href="/razreshenie-na-stroitelstvo/">получению разрешения на строительство</a> под ключ.</span></div><button type="button" class="btn btn--orange" data-lead-open>Получить консультацию</button></div>' +
    '</article></div></section>' +
    '<section class="section article-related"><div class="container"><h2>Читайте также</h2><div class="article-related__list">' + related + '</div>' +
    '<div class="article-related__more"><a class="btn btn--ghost" href="/articles/">Все статьи о проектировании и РНС</a><a class="btn btn--orange" href="/razreshenie-na-stroitelstvo/">Получение разрешения на строительство под ключ →</a></div></div></section>' +
    '</main>';

  const html = renderHeader(readJSON('header.json')) + main + stripSharedJsonLd(part('parts/system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz())) + renderFooter(readJSON('footer.json')) + '<div class="toast" id="toast"></div>' + jsonld;
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
