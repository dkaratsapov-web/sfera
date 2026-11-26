import { USLUGI_GROUPS } from './uslugiGroups';
import { getAllArticles } from './getArticles';
import { getCasePages, caseSlug } from './casePage';
import { getGeoPages } from './geoProjectPage';

/**
 * Разделы карты сайта — человеческой, а не XML.
 *
 * Собирается из тех же источников, что и сами страницы: статьи и кейсы
 * читаются из content/, гео-страницы из content/geo, услуги из общего
 * модуля. Списки, которые нигде больше не лежат (типы объектов и города
 * РНС), заданы здесь — и сверяются с sitemap.xml при сборке, чтобы карта
 * не начала отставать от сайта.
 */

const RNS_TYPES = [
  ['Склад', 'sklada'], ['Магазин', 'magazina'], ['Производство', 'proizvodstva'],
  ['Цех', 'ceha'], ['Завод', 'zavoda'], ['Ангар', 'angara'],
  ['Автосервис', 'avtoservisa'], ['СТО', 'sto'],
  ['Административное здание', 'administrativnogo-zdaniya'], ['Отель', 'otelya'],
  ['Медцентр', 'medcentra'], ['Спорткомплекс', 'sportkompleksa']
];

const RNS_CITIES = [
  ['Истра', 'v-istre'], ['Клин', 'v-klinu'], ['Чехов', 'v-chehove'],
  ['Дмитров', 'v-dmitrove'], ['Егорьевск', 'v-egorievske'], ['Люберцы', 'v-lyubertsah'],
  ['Солнечногорск', 'v-solnechnogorske'], ['Колюбакино', 'v-kolyubakino'], ['Кашин', 'v-kashine']
];

const PROJ_TYPES = [
  ['Склад', 'sklada'], ['Магазин', 'magazina'], ['Производство', 'proizvodstva'],
  ['Цех', 'ceha'], ['Завод', 'zavoda'], ['Ангар', 'angara'],
  ['Автосервис', 'avtoservisa'], ['СТО', 'sto'],
  ['Административное здание', 'administrativnogo-zdaniya'], ['Отель', 'otelya'],
  ['Медцентр', 'medcentra'], ['Спорткомплекс', 'sportkompleksa']
];

export function getSiteSections() {
  const arts = getAllArticles();
  const cases = getCasePages();
  const geo = getGeoPages();

  // В услугах один и тот же адрес встречается в двух группах — в карте
  // он должен быть один раз, иначе список выглядит как ошибка.
  const seen = {};
  const uslugi = [];
  USLUGI_GROUPS.forEach((g) => g.items.forEach((i) => {
    if (i.href.indexOf('/uslugi/') !== 0 || seen[i.href]) return;
    seen[i.href] = true;
    uslugi.push({ t: i.t, href: i.href });
  }));

  return [
    {
      title: 'Основные разделы',
      links: [
        { t: 'Главная', href: '/' },
        { t: 'Получение разрешения на строительство', href: '/razreshenie-na-stroitelstvo/' },
        { t: 'Услуги и процедуры', href: '/uslugi/' },
        { t: 'Реализованные проекты', href: '/proekty/' },
        { t: 'Полезные статьи', href: '/articles/' },
        { t: 'Вопросы и ответы', href: '/voprosy/' },
        { t: 'Калькулятор бюджета', href: '/kalkulyator-byudzheta/' },
        { t: 'Калькулятор проектирования и РНС', href: '/kalkulyator-proektirovaniya/' },
        { t: 'Контакты', href: '/kontakty/' }
      ]
    },
    {
      title: 'Разрешение на строительство по типам объектов',
      note: 'Комплект документов, что проверяет орган, причины отказа и сроки — по каждому типу.',
      links: RNS_TYPES.map(([t, s]) => ({ t, href: '/razreshenie-na-stroitelstvo/' + s + '/' }))
    },
    {
      title: 'Разрешение на строительство по городам',
      note: 'Страницы с реализованными объектами в этих округах.',
      links: RNS_CITIES.map(([t, s]) => ({ t, href: '/razreshenie-na-stroitelstvo/' + s + '/' }))
    },
    {
      title: 'Проектирование по типам объектов',
      note: 'Состав документации, особенности типа, этапы и цены.',
      links: PROJ_TYPES.map(([t, s]) => ({ t, href: '/proektirovanie/' + s + '/' }))
    },
    {
      title: 'Проектирование по округам Московской области',
      note: 'На каждой странице — что проверить на участке именно в этом округе.',
      links: geo.map((g) => ({ t: g.city, href: '/proektirovanie/' + g.slug + '/' }))
    },
    {
      title: 'Услуги и процедуры',
      note: 'Отдельные процедуры: от исходных данных до ввода объекта в эксплуатацию.',
      links: uslugi
    },
    {
      title: 'Реализованные проекты',
      links: cases.map((c) => ({ t: c.title, href: '/proekty/' + caseSlug(c) + '/' }))
    },
    {
      title: 'Статьи',
      links: arts.map((a) => ({ t: a.title, href: '/articles/' + a.slug + '/' }))
    },
    {
      title: 'Документы',
      links: [
        { t: 'Политика конфиденциальности', href: '/politika-konfidencialnosti/' },
        { t: 'Согласие на обработку персональных данных', href: '/soglasie-na-obrabotku-personalnyh-dannyh/' }
      ]
    }
  ];
}
