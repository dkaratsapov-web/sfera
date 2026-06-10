import fs from 'fs';
import path from 'path';
import { articles } from '../../lib/articles';

export function generateStaticParams() {
  return articles.map((a) => ({ slug: a.slug }));
}

export function generateMetadata({ params }) {
  const a = articles.find((x) => x.slug === params.slug);
  if (!a) return {};
  return {
    title: a.title + ' — СФЕРА',
    description: a.description,
    keywords: a.keywords,
    alternates: { canonical: '/' + a.slug + '/' },
    openGraph: { type: 'article', locale: 'ru_RU', url: '/' + a.slug + '/', title: a.title, description: a.description }
  };
}

export default function ArticlePage({ params }) {
  const html = fs.readFileSync(path.join(process.cwd(), 'content', params.slug + '.html'), 'utf8');
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
