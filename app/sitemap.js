import { getAllArticles } from '../lib/getArticles';

const DOMAIN = 'https://проектирование-под-ключ.рф';

export default function sitemap() {
  const arts = getAllArticles().filter((a) => a.slug !== '123');
  return [
    { url: DOMAIN + '/', changeFrequency: 'monthly', priority: 1 },
    { url: DOMAIN + '/articles/', changeFrequency: 'weekly', priority: 0.8 },
    ...arts.map((a) => ({
      url: DOMAIN + '/articles/' + a.slug + '/',
      changeFrequency: 'monthly',
      priority: 0.7
    }))
  ];
}
