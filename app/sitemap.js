import { execSync } from 'child_process';
import { existsSync, readdirSync } from 'fs';
import { getAllArticles } from '../lib/getArticles';
import { getCasePages, caseSlug } from '../lib/casePage';

// Домен в punycode: именно так Next.js записывает canonical на страницах,
// и в sitemap адрес должен совпадать с ним символ в символ. Кириллица в <loc>
// вдобавок нарушает спецификацию sitemaps.org, где адреса должны быть ASCII.
const DOMAIN = 'https://xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai';

// Дата последнего изменения страницы берётся из истории git, а не из даты
// сборки: иначе при каждом деплое «обновляется» весь сайт, поисковик
// перестаёт доверять lastmod и обходит новые страницы в общей очереди.
function gitDate(file) {
  try {
    const out = execSync('git log -1 --format=%cs -- ' + JSON.stringify(file),
                         { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(out) ? out : null;
  } catch (e) { return null; }
}

// Для страницы вида /uslugi/gpzu/ ищем её исходник в app/.
function pageDate(url, fallback) {
  const path = url.replace(DOMAIN, '').replace(/^\/|\/$/g, '');
  const file = path ? 'app/' + path + '/page.jsx' : 'app/page.jsx';
  return (existsSync(file) && gitDate(file)) || fallback;
}

/* Гео-страницы проектирования собираются по папкам, а не списком: их
   будет несколько десятков, и забытая строка здесь означает страницу,
   которую поисковик не увидит. */
function geoProjectPages() {
  try {
    return readdirSync('app/proektirovanie', { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name.startsWith('v-'))
      .map((d) => '/proektirovanie/' + d.name + '/')
      .sort();
  } catch (e) { return []; }
}

export default function sitemap() {
  const arts = getAllArticles();
  const cases = getCasePages();
  const today = new Date().toISOString().slice(0, 10);
  return [
    { url: DOMAIN + '/', lastModified: pageDate(DOMAIN + '/', today), changeFrequency: 'monthly', priority: 1 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/', today), changeFrequency: 'monthly', priority: 0.9 },
    { url: DOMAIN + '/proektirovanie/', lastModified: pageDate(DOMAIN + '/proektirovanie/', today), changeFrequency: 'monthly', priority: 0.9 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-klinu/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/v-klinu/', today), changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-istre/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/v-istre/', today), changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-egorievske/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/v-egorievske/', today), changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-kolyubakino/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/v-kolyubakino/', today), changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-lyubertsah/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/v-lyubertsah/', today), changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-kashine/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/v-kashine/', today), changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-solnechnogorske/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/v-solnechnogorske/', today), changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-chehove/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/v-chehove/', today), changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-dmitrove/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/v-dmitrove/', today), changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-himkah/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/v-himkah/', today), changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-podolske/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/v-podolske/', today), changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-domodedovo/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/v-domodedovo/', today), changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-balashihe/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/v-balashihe/', today), changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-mytishchah/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/v-mytishchah/', today), changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-noginske/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/v-noginske/', today), changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/v-stupino/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/v-stupino/', today), changeFrequency: 'monthly', priority: 0.7 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/sklada/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/sklada/', today), changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/magazina/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/magazina/', today), changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/proizvodstva/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/proizvodstva/', today), changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/avtoservisa/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/avtoservisa/', today), changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/administrativnogo-zdaniya/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/administrativnogo-zdaniya/', today), changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/otelya/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/otelya/', today), changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/ceha/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/ceha/', today), changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/zavoda/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/zavoda/', today), changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/angara/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/angara/', today), changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/sto/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/sto/', today), changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/medcentra/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/medcentra/', today), changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/razreshenie-na-stroitelstvo/sportkompleksa/', lastModified: pageDate(DOMAIN + '/razreshenie-na-stroitelstvo/sportkompleksa/', today), changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/articles/', lastModified: pageDate(DOMAIN + '/articles/', today), changeFrequency: 'weekly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/', lastModified: pageDate(DOMAIN + '/uslugi/', today), changeFrequency: 'monthly', priority: 0.85 },
    { url: DOMAIN + '/uslugi/ago/', lastModified: pageDate(DOMAIN + '/uslugi/ago/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/arhitekturnaya-koncepciya/', lastModified: pageDate(DOMAIN + '/uslugi/arhitekturnaya-koncepciya/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/ekspertiza/', lastModified: pageDate(DOMAIN + '/uslugi/ekspertiza/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/gpzu/', lastModified: pageDate(DOMAIN + '/uslugi/gpzu/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/izmenenie-vri/', lastModified: pageDate(DOMAIN + '/uslugi/izmenenie-vri/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/izyskaniya-ekologiya/', lastModified: pageDate(DOMAIN + '/uslugi/izyskaniya-ekologiya/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/izyskaniya-geodeziya/', lastModified: pageDate(DOMAIN + '/uslugi/izyskaniya-geodeziya/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/izyskaniya-geologiya/', lastModified: pageDate(DOMAIN + '/uslugi/izyskaniya-geologiya/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/legalizaciya-samostroya/', lastModified: pageDate(DOMAIN + '/uslugi/legalizaciya-samostroya/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/obsledovanie-zdaniy/', lastModified: pageDate(DOMAIN + '/uslugi/obsledovanie-zdaniy/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/otkaz-v-razreshenii/', lastModified: pageDate(DOMAIN + '/uslugi/otkaz-v-razreshenii/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/prodlenie-rns/', lastModified: pageDate(DOMAIN + '/uslugi/prodlenie-rns/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/proekt-stadiya-p/', lastModified: pageDate(DOMAIN + '/uslugi/proekt-stadiya-p/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/rabochaya-dokumentaciya/', lastModified: pageDate(DOMAIN + '/uslugi/rabochaya-dokumentaciya/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/rekonstrukciya/', lastModified: pageDate(DOMAIN + '/uslugi/rekonstrukciya/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/sez/', lastModified: pageDate(DOMAIN + '/uslugi/sez/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/soglasovanie-aeroport/', lastModified: pageDate(DOMAIN + '/uslugi/soglasovanie-aeroport/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/soglasovanie-fso/', lastModified: pageDate(DOMAIN + '/uslugi/soglasovanie-fso/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/soglasovanie-kulturnoe-nasledie/', lastModified: pageDate(DOMAIN + '/uslugi/soglasovanie-kulturnoe-nasledie/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/soglasovanie-rybolovstvo/', lastModified: pageDate(DOMAIN + '/uslugi/soglasovanie-rybolovstvo/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/stu/', lastModified: pageDate(DOMAIN + '/uslugi/stu/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/tehnicheskie-usloviya/', lastModified: pageDate(DOMAIN + '/uslugi/tehnicheskie-usloviya/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/tehnicheskiy-zakazchik/', lastModified: pageDate(DOMAIN + '/uslugi/tehnicheskiy-zakazchik/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/tu-na-primykanie/', lastModified: pageDate(DOMAIN + '/uslugi/tu-na-primykanie/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/poluchenie-zos/', lastModified: pageDate(DOMAIN + '/uslugi/poluchenie-zos/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/uslugi/vvod-v-ekspluataciyu/', lastModified: pageDate(DOMAIN + '/uslugi/vvod-v-ekspluataciyu/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proekty/', lastModified: pageDate(DOMAIN + '/proekty/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/voprosy/', lastModified: pageDate(DOMAIN + '/voprosy/', today), changeFrequency: 'monthly', priority: 0.75 },
    { url: DOMAIN + '/kalkulyator-byudzheta/', lastModified: pageDate(DOMAIN + '/kalkulyator-byudzheta/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/kalkulyator-proektirovaniya/', lastModified: pageDate(DOMAIN + '/kalkulyator-proektirovaniya/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/kontakty/', lastModified: pageDate(DOMAIN + '/kontakty/', today), changeFrequency: 'monthly', priority: 0.6 },
    { url: DOMAIN + '/proektirovanie/magazina/', lastModified: pageDate(DOMAIN + '/proektirovanie/magazina/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/sklada/', lastModified: pageDate(DOMAIN + '/proektirovanie/sklada/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/proizvodstva/', lastModified: pageDate(DOMAIN + '/proektirovanie/proizvodstva/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/avtoservisa/', lastModified: pageDate(DOMAIN + '/proektirovanie/avtoservisa/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/administrativnogo-zdaniya/', lastModified: pageDate(DOMAIN + '/proektirovanie/administrativnogo-zdaniya/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/otelya/', lastModified: pageDate(DOMAIN + '/proektirovanie/otelya/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/ceha/', lastModified: pageDate(DOMAIN + '/proektirovanie/ceha/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/zavoda/', lastModified: pageDate(DOMAIN + '/proektirovanie/zavoda/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/angara/', lastModified: pageDate(DOMAIN + '/proektirovanie/angara/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/sto/', lastModified: pageDate(DOMAIN + '/proektirovanie/sto/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/medcentra/', lastModified: pageDate(DOMAIN + '/proektirovanie/medcentra/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/sportkompleksa/', lastModified: pageDate(DOMAIN + '/proektirovanie/sportkompleksa/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/avtomoyki/', lastModified: pageDate(DOMAIN + '/proektirovanie/avtomoyki/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/proektirovanie/bystrovozvodimyh-zdaniy/', lastModified: pageDate(DOMAIN + '/proektirovanie/bystrovozvodimyh-zdaniy/', today), changeFrequency: 'monthly', priority: 0.8 },
    { url: DOMAIN + '/karta-sayta/', lastModified: pageDate(DOMAIN + '/karta-sayta/', today), changeFrequency: 'weekly', priority: 0.3 },
    { url: DOMAIN + '/politika-konfidencialnosti/', lastModified: pageDate(DOMAIN + '/politika-konfidencialnosti/', today), changeFrequency: 'yearly', priority: 0.2 },
    { url: DOMAIN + '/soglasie-na-obrabotku-personalnyh-dannyh/', lastModified: pageDate(DOMAIN + '/soglasie-na-obrabotku-personalnyh-dannyh/', today), changeFrequency: 'yearly', priority: 0.2 },
    // Страницы реализованных кейсов: каждый объект — отдельный адрес
    ...cases.map((c) => ({
      url: DOMAIN + '/proekty/' + caseSlug(c) + '/',
      lastModified: c.date || today,
      changeFrequency: 'yearly',
      priority: 0.6
    })),
    ...geoProjectPages().map((u) => ({
      url: DOMAIN + u,
      lastModified: pageDate(DOMAIN + u, today),
      changeFrequency: 'monthly',
      priority: 0.7
    })),
    // Опорные статьи (первые по порядку) получают больший приоритет
    ...arts.map((a) => ({
      url: DOMAIN + '/articles/' + a.slug + '/',
      lastModified: a.date || today,
      changeFrequency: 'monthly',
      priority: (a.order || 99) <= 6 ? 0.7 : 0.6
    }))
  ];
}
