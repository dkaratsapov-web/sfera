const DOMAIN = 'https://проектирование-под-ключ.рф';

export default function robots() {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: '/admin/' }],
    sitemap: DOMAIN + '/sitemap.xml',
    host: DOMAIN
  };
}
