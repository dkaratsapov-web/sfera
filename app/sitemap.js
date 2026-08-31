import { getAllArticles } from '../lib/getArticles';

const DOMAIN = 'https://проектирование-под-ключ.рф';

export default function sitemap() {
  const arts = getAllArticles();
  const today = new Date().toISOString().slice(0, 10);
  return [
    { url: DOMAIN + '/', lastModified: today, changeFrequency: 'monthly', priority: 1 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/', lastModified: today, changeFrequency: 'monthly', priority: 0.9 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-klinu/', lastModified: today, changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-istre/', lastModified: today, changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-egorievske/', lastModified: today, changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-kolyubakino/', lastModified: today, changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-lyubertsah/', lastModified: today, changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-kashine/', lastModified: today, changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-solnechnogorske/', lastModified: today, changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-chehove/', lastModified: today, changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-dmitrove/', lastModified: today, changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/sklada/', lastModified: today, changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/magazina/', lastModified: today, changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/proizvodstva/', lastModified: today, changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/avtoservisa/', lastModified: today, changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/administrativnogo-zdaniya/', lastModified: today, changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/otelya/', lastModified: today, changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/ceha/', lastModified: today, changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/zavoda/', lastModified: today, changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/angara/', lastModified: today, changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/sto/', lastModified: today, changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/medcentra/', lastModified: today, changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/sportkompleksa/', lastModified: today, changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/articles/', lastModified: today, changeFrequency: 'weekly', priority: 0.8 },
    { url: DOMAIN + '/proekty/', lastModified: today, changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/voprosy/', lastModified: today, changeFrequency: 'monthly', priority: 0.75 },
    { url: DOMAIN + '/kontakty/', lastModified: today, changeFrequency: 'monthly', priority: 0.6 },
    { url: DOMAIN + '/proektirovanie/magazina/', lastModified: today, changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/sklada/', lastModified: today, changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/proizvodstva/', lastModified: today, changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/avtoservisa/', lastModified: today, changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/administrativnogo-zdaniya/', lastModified: today, changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/otelya/', lastModified: today, changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/ceha/', lastModified: today, changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/zavoda/', lastModified: today, changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/angara/', lastModified: today, changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/sto/', lastModified: today, changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/medcentra/', lastModified: today, changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/sportkompleksa/', lastModified: today, changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/politika-konfidencialnosti/', lastModified: today, changeFrequency: 'yearly', priority: 0.2 },
    { url: DOMAIN + '/soglasie-na-obrabotku-personalnyh-dannyh/', lastModified: today, changeFrequency: 'yearly', priority: 0.2 },
    // Опорные статьи (первые по порядку) получают больший приоритет
    ...arts.map((a) => ({
      url: DOMAIN + '/articles/' + a.slug + '/',
      lastModified: a.date || today,
      changeFrequency: 'monthly',
      priority: (a.order || 99) <= 6 ? 0.7 : 0.6
    }))
  ];
}
