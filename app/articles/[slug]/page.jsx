import { clampTitle, clampDesc } from '../../../lib/seoClamp';
import fs from 'fs';
import path from 'path';
import { marked } from 'marked';
import { getAllArticles, getArticle, articleCover } from '../../../lib/getArticles';
import { renderHeader, renderFooter, orgJsonLd } from '../../../lib/getBlocks';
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
    title: clampTitle((a.metaTitle || a.title) + ' — СФЕРА'),
    description: clampDesc(a.description),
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


// Коммерческий мост для разведения каннибализации: информационная статья
// явно передаёт коммерческий интент и внутренний вес профильной услуге.
const ARTICLE_TO_SERVICE = {
  'gpzu-gradostroitelnyy-plan': { href: '/uslugi/gpzu/', title: 'Получение ГПЗУ под ключ', desc: 'Получим градплан и проверим пятно застройки, отступы и ограничения до старта проекта.' },
  'tehnicheskie-usloviya-na-podklyuchenie': { href: '/uslugi/tehnicheskie-usloviya/', title: 'Технические условия на сети', desc: 'Параллельно запросим и получим ТУ на электричество, воду, канализацию, тепло и газ.' },
  'primykanie-k-avtomobilnoy-doroge': { href: '/uslugi/tu-na-primykanie/', title: 'ТУ и проект примыкания к дороге', desc: 'Получим техусловия владельца дороги, разработаем и согласуем проект съезда.' },
  'inzhenernye-izyskaniya': { href: '/uslugi/izyskaniya-geologiya/', title: 'Инженерные изыскания (СРО)', desc: 'Выполним геодезию, геологию и экологию под проект и прохождение экспертизы.' },
  'obsledovanie-pered-rekonstrukciey': { href: '/uslugi/obsledovanie-zdaniy/', title: 'Обследование и обмеры зданий', desc: 'Оценим фактическое состояние и несущую способность конструкций перед реконструкцией.' },
  'soglasovanie-arhitekturnogo-oblika': { href: '/uslugi/ago/', title: 'Разработка и согласование АГО', desc: 'Подготовим материалы архитектурно-градостроительного облика и получим свидетельство.' },
  'proektnaya-i-rabochaya-dokumentaciya': { href: '/uslugi/rabochaya-dokumentaciya/', title: 'Проектная (П) и рабочая (Р) документация', desc: 'Разработаем комплект разделов для получения РНС и рабочие чертежи для стройки.' },
  'sanitarno-zashchitnaya-zona': { href: '/uslugi/sez/', title: 'Проект СЗЗ и санэпидзаключение', desc: 'Разработаем проект санитарно-защитной зоны и получим заключение Роспотребнадзора.' },
  'priaerodromnaya-territoriya': { href: '/uslugi/soglasovanie-aeroport/', title: 'Согласование с аэродромами', desc: 'Проверим подзоны приаэродромной территории и проведём согласование без отказа.' },
  'ekspertiza-proektnoy-dokumentacii': { href: '/uslugi/ekspertiza/', title: 'Экспертиза проектной документации', desc: 'Проведём аудит комплекта до подачи и сопроводим до положительного заключения.' },
  'razreshenie-na-vvod-v-ekspluataciyu': { href: '/uslugi/vvod-v-ekspluataciyu/', title: 'Ввод объекта в эксплуатацию (РнВ)', desc: 'Подготовим техплан, исполнительную документацию и получим разрешение на ввод.' },
  'legalizaciya-samostroya': { href: '/uslugi/legalizaciya-samostroya/', title: 'Легализация самостроя', desc: 'Честно оценим перспективы и поможем узаконить построенный коммерческий объект.' },
  'kak-izmenit-vri-uchastka': { href: '/uslugi/izmenenie-vri/', title: 'Изменение ВРИ участка', desc: 'Приведём вид разрешённого использования земли в соответствие с вашим проектом.' },
  'rekonstrukciya-ili-kapremont': { href: '/uslugi/rekonstrukciya/', title: 'Проектирование реконструкции зданий', desc: 'Определим статус работ, обследуем конструкции и получим РНС на реконструкцию.' },
  'prodlenie-razresheniya-na-stroitelstvo': { href: '/uslugi/prodlenie-rns/', title: 'Продление и изменение РНС', desc: 'Продлим действующее разрешение или внесём изменения при смене параметров объекта.' },
  'tehnicheskiy-zakazchik': { href: '/uslugi/tehnicheskiy-zakazchik/', title: 'Услуги технического заказчика', desc: 'Возьмём на себя исходные данные, контроль подрядчиков, документы и ввод объекта.' },
  'specialnye-tehnicheskie-usloviya': { href: '/uslugi/stu/', title: 'Разработка и согласование СТУ', desc: 'Подготовим спецтехусловия или найдём более выгодное решение в рамках типовых норм.' },
  'kak-poluchit-razreshenie-na-stroitelstvo': { href: '/razreshenie-na-stroitelstvo/', title: 'Получение РНС под ключ', desc: 'От проверки участка и ГПЗУ до проектной документации, согласований и выданного РНС.' },
  'razreshenie-na-stroitelstvo': { href: '/razreshenie-na-stroitelstvo/', title: 'Получение РНС под ключ', desc: 'Полный цикл получения разрешения на строительство коммерческих объектов.' },
  'proektirovanie-kommercheskoy-nedvizhimosti': { href: '/proektirovanie/', title: 'Проектирование коммерческих объектов', desc: 'Склады, магазины, производства, автосервисы и офисы — с расчётом стоимости онлайн.' },
  'analiz-zemelnogo-uchastka': { href: '/uslugi/gpzu/', title: 'Проверка участка и получение ГПЗУ', desc: 'Проверим ВРИ, ПЗЗ, ЗОУИТ и допустимые параметры застройки до покупки или старта проекта.' },
  'zouit-na-uchastke': { href: '/uslugi/gpzu/', title: 'Аудит ЗОУИТ и ограничений участка', desc: 'Выявим охранные зоны сетей, аэродромов и водоёмов и подскажем, как согласовать стройку.' },
  'soprovozhdenie-stroitelstva': { href: '/uslugi/tehnicheskiy-zakazchik/', title: 'Сопровождение строительства и техзаказчик', desc: 'Контроль подрядчиков, исполнительная документация и доведение объекта до ввода.' },
  'stroitelnyy-kontrol-i-avtorskiy-nadzor': { href: '/uslugi/tehnicheskiy-zakazchik/', title: 'Авторский надзор и технический заказчик', desc: 'Проверим соответствие работ проекту, сметы и готовность к итоговой проверке надзора.' },
  'arhitekturnye-i-konstruktivnye-resheniya': { href: '/uslugi/proekt-stadiya-p/', title: 'Проектирование разделов АР и КР', desc: 'Разработаем архитектурные и конструктивные решения под вашу технологию и нормы.' },
  'spozu-planirovochnaya-organizaciya-uchastka': { href: '/uslugi/proekt-stadiya-p/', title: 'Разработка СПОЗУ и посадка здания', desc: 'Посадим объект в пятно застройки с учётом отступов, парковок и пожарных проездов.' },
  'tehnicheskoe-zadanie-na-proektirovanie': { href: '/uslugi/arhitekturnaya-koncepciya/', title: 'Концепция и задание на проектирование', desc: 'Поможем сформировать ТЗ, посадить объект на участок и оценить бюджет до старта ПД.' },
  'pozharnye-trebovaniya-k-zdaniyu': { href: '/uslugi/stu/', title: 'Пожарные разделы и СТУ', desc: 'Закладываем решения по ПБ в проект, а при нестандартных параметрах согласуем СТУ.' },
  'naruzhnye-inzhenernye-seti': { href: '/uslugi/tehnicheskie-usloviya/', title: 'Наружные сети и получение ТУ', desc: 'Получим техусловия и спроектируем наружные сети без срыва сроков подключения.' },
  'rasshirenie-deystvuyushchego-sklada': { href: '/proektirovanie/sklada/', title: 'Проектирование и расширение складов', desc: 'Спроектируем пристройку или новый корпус с сохранением логистики действующего склада.' },
  'smena-naznacheniya-zdaniya': { href: '/uslugi/rekonstrukciya/', title: 'Смена назначения и реконструкция зданий', desc: 'Оценим, какие нормы и сети нужно менять, и оформим проект и РНС на реконструкцию.' },
  'vynos-setey-iz-pyatna-zastroyki': { href: '/uslugi/tehnicheskie-usloviya/', title: 'Согласование и вынос инженерных сетей', desc: 'Оценим затраты на вынос или обход чужих коммуникаций и согласуем с владельцем сети.' },
  'ekologicheskie-razdely-proekta': { href: '/uslugi/izyskaniya-ekologiya/', title: 'Экологические изыскания и разделы ООС', desc: 'Выполним инженерно-экологические изыскания и разделы проекта под требования экспертизы.' },
  'blagoustroystvo-i-parkovka': { href: '/proektirovanie/magazina/', title: 'Генплан, парковки и посадка объекта', desc: 'Рассчитаем машиноместа, разгрузку фур и схему движения по нормативам.' },
  'betonnyy-pol-sklada': { href: '/proektirovanie/sklada/', title: 'Проектирование складов и нагрузок', desc: 'Рассчитаем полы под стеллажи, шаг колонн, доки и инженерные системы склада.' },
  'doki-sklada': { href: '/proektirovanie/sklada/', title: 'Проектирование складов и доков', desc: 'Спроектируем рампы, ворота и разворотные площадки под ваш грузопоток.' },
  'antiterroristicheskaya-zashchishchennost': { href: '/uslugi/proekt-stadiya-p/', title: 'Проектирование с учётом требований АТЗ', desc: 'Заложим охрану, трассы видеонаблюдения и зонирование ещё на стадии П.' },
  'avtonomnye-inzhenernye-sistemy': { href: '/uslugi/proekt-stadiya-p/', title: 'Проектирование автономных сетей', desc: 'Спроектируем скважину, ЛОС и автономную котельную, если рядом нет центральных сетей.' },
  'dostupnost-dlya-mgn': { href: '/uslugi/proekt-stadiya-p/', title: 'Раздел ОДИ (доступность для МГН)', desc: 'Заложим пандусы, лифты и пути эвакуации по нормам без замечаний экспертизы.' },
  'energoeffektivnost-i-teplotehnika': { href: '/uslugi/proekt-stadiya-p/', title: 'Теплотехника и энергоэффективность', desc: 'Подберём ограждающие конструкции и мощности так, чтобы не переплачивать за сети и отопление.' },
  'etapy-stroitelstva-i-vvod-ocheredyami': { href: '/uslugi/proekt-stadiya-p/', title: 'Поэтапное проектирование и ввод очередями', desc: 'Разделим объект на очереди строительства, чтобы запустить первую часть раньше.' },
  'kategoriya-zemel-i-perevod': { href: '/uslugi/izmenenie-vri/', title: 'Аудит категории земель и смена ВРИ', desc: 'Проверим ограничения участка и подскажем законный путь под коммерческую застройку.' },
  'konservaciya-obekta-stroitelstva': { href: '/uslugi/prodlenie-rns/', title: 'Продление РНС и работа с паузой в стройке', desc: 'Проверим сроки разрешения и ТУ, поможем продлить РНС и обследовать конструкции.' },
  'krasnye-linii-i-zastroyka': { href: '/uslugi/gpzu/', title: 'Проверка красных линий и ГПЗУ', desc: 'Посадим здание в допустимое пятно застройки с учётом красных линий и отступов.' },
  'lifty-i-podemnoe-oborudovanie': { href: '/uslugi/proekt-stadiya-p/', title: 'Проектирование шахт и подъёмников', desc: 'Заложим габариты шахт, нагрузки и электромощность под лифты ещё до экспертизы.' },
  'livnevaya-kanalizaciya-uchastka': { href: '/uslugi/tehnicheskie-usloviya/', title: 'Проектирование ливнёвки и ЛОС', desc: 'Рассчитаем отвод дождевых стоков, очистные и получим согласования без задержек.' },
  'molniezashchita-i-zazemlenie': { href: '/uslugi/rabochaya-dokumentaciya/', title: 'Электроснабжение, молниезащита и заземление', desc: 'Разработаем рабочие чертежи ЭОМ и молниезащиты для беспроблемной приёмки.' },
  'naruzhnoe-protivopozharnoe-vodosnabzhenie': { href: '/uslugi/proekt-stadiya-p/', title: 'Противопожарное водоснабжение в проекте', desc: 'Спроектируем пожарные резервуары, насосную и гидранты по нормам ПБ.' },
  'otklonenie-ot-predelnyh-parametrov': { href: '/uslugi/gpzu/', title: 'Отклонение от предельных параметров и ГПЗУ', desc: 'Оценим шансы согласования отклонений или пересоберём посадку здания в нормах.' },
  'otstupy-ot-granic-uchastka': { href: '/uslugi/gpzu/', title: 'Проверка отступов и пятна застройки', desc: 'Проверим минимальные отступы по ГПЗУ и пожарным нормам до старта проектирования.' },
  'posle-polucheniya-rns': { href: '/uslugi/tehnicheskiy-zakazchik/', title: 'Сопровождение после получения РНС', desc: 'Поможем с извещением в ГСН, авторским надзором, исполнительной документацией и вводом.' },
  'prisvoenie-adresa-obektu': { href: '/uslugi/vvod-v-ekspluataciyu/', title: 'Ввод в эксплуатацию и присвоение адреса', desc: 'Доведём объект от итоговой проверки надзора до адреса в ФИАС и регистрации права.' },
  'proekt-organizacii-stroitelstva': { href: '/uslugi/proekt-stadiya-p/', title: 'Разработка раздела ПОС в стадии П', desc: 'Заложим реалистичные сроки стройки в ПОС — именно от него зависит срок действия РНС.' },
  'proemy-v-krovle-sklada': { href: '/proektirovanie/sklada/', title: 'Проектирование складов и конструктива кровли', desc: 'Увяжем дымоудаление, зенитные фонари и нагрузки на фермы до заказа металла.' },
  'protivopozharnye-rasstoyaniya': { href: '/uslugi/stu/', title: 'Пожарные разрывы и разработка СТУ', desc: 'Посадим корпуса по пожарным нормам или компенсируем дефицит расстояния через СТУ.' },
  'razdel-i-obedinenie-uchastkov': { href: '/uslugi/gpzu/', title: 'Подготовка участка и получение ГПЗУ', desc: 'Проверим, как раздел или объединение участков повлияет на пятно застройки и РНС.' },
  'razdel-zdaniya-na-pomeshcheniya': { href: '/uslugi/rekonstrukciya/', title: 'Раздел здания и перепланировка под аренду', desc: 'Оценим требования к эвакуации, сетям и кадастру, чтобы законно сдавать объект по частям.' },
  'servitut-i-dostup-k-uchastku': { href: '/uslugi/tu-na-primykanie/', title: 'Доступ к участку, съезд и трассы сетей', desc: 'Поможем с примыканием к дороге и прокладкой наружных коммуникаций до старта проекта.' },
  'stroitelstvo-na-arendovannom-uchastke': { href: '/razreshenie-na-stroitelstvo/', title: 'Получение РНС на арендованной земле', desc: 'Проверим договор аренды, ВРИ и сроки до старта проекта, чтобы не получить отказ в РНС.' },
  'tehplan-i-kadastrovyy-uchet': { href: '/uslugi/vvod-v-ekspluataciyu/', title: 'Техплан, ввод в эксплуатацию и кадастр', desc: 'Подготовим технический план, получим РнВ и поставим здание на кадастровый учёт.' },
  'temperaturnye-zony-sklada': { href: '/proektirovanie/sklada/', title: 'Проектирование складов с температурными зонами', desc: 'Разделим тёплое, холодное и морозильное хранение с оптимальной инженерией.' },
  'tipovoy-ili-individualnyy-proekt': { href: '/proektirovanie/', title: 'Индивидуальное проектирование под ваш участок', desc: 'Адаптируем решения под геологию, ГПЗУ и вашу технологию без переплат на стройке.' },
  'tipy-kommercheskih-obektov': { href: '/proektirovanie/', title: 'Проектирование коммерческих зданий', desc: 'Склады, магазины, производства, автосервисы, офисы и медцентры — расчёт стоимости онлайн.' },
  'uchastok-v-dvuh-zonah': { href: '/uslugi/gpzu/', title: 'Аудит участка в двух территориальных зонах', desc: 'Проверим ПЗЗ и ГПЗУ, чтобы понять, что законно можно построить на спорном участке.' },
  'uvedomlenie-o-snose': { href: '/uslugi/obsledovanie-zdaniy/', title: 'Подготовка площадки, обследование и снос', desc: 'Поможем оформить уведомление о сносе старых построек и подготовить участок под новое РНС.' },
  'uvelichenie-moshchnosti-elektrosnabzheniya': { href: '/uslugi/tehnicheskie-usloviya/', title: 'Получение ТУ и увеличение мощности сетей', desc: 'Рассчитаем нагрузки и получим техусловия на электроснабжение и инженерные сети.' },
  'vybor-tipa-fundamenta': { href: '/uslugi/izyskaniya-geologiya/', title: 'Геология участка и расчёт фундамента', desc: 'Выполним бурение и лабораторные испытания грунтов (СРО), чтобы не переплатить за фундамент.' },
  'soglasovanie-s-fso-pri-stroitelstve': { href: '/uslugi/soglasovanie-fso/', title: 'Согласование строительства с ФСО', desc: 'Подготовим графические материалы, СПОЗУ и сопроводим согласование у спецтрасс без возвратов.' },
  'soglasovanie-s-rosrybolovstvom': { href: '/uslugi/soglasovanie-rybolovstvo/', title: 'Согласование с Росрыболовством', desc: 'Разработаем решения по ЛОС, разделу ООС и получим заключение для строительства в водоохранной зоне.' },
  'istoriko-kulturnaya-ekspertiza-i-arheologiya': { href: '/uslugi/soglasovanie-kulturnoe-nasledie/', title: 'Согласование ОКН и сопровождение ГИКЭ', desc: 'Направим запрос в ГУКН/Мосгорнаследие, организуем археологию и подготовим раздел сохранности ОКН.' },
  'arhitekturnaya-koncepciya-i-posadka-obekta': { href: '/uslugi/arhitekturnaya-koncepciya/', title: 'Архитектурная концепция и посадка объекта', desc: 'Сделаем посадку здания по нормам ГПЗУ, ТЭП, планировки и 3D-визуализацию для АГО и инвесторов.' },
  'kran-balka-i-mostovoy-kran-v-proekte': { href: '/proektirovanie/ceha/', title: 'Проектирование цехов и складов с кран-балкой', desc: 'Рассчитаем каркас, подкрановые пути, высоту и фундаменты под подвесной или опорный кран без переплат.' },
  'poluchenie-zos-v-glavgosstroynadzore': { href: '/uslugi/poluchenie-zos/', title: 'Получение ЗОС в Москве и МО', desc: 'Проведём аудит исполнительной документации, сопроводим итоговую проверку ГСН и получим ЗОС.' },
  'raschet-platy-za-izmenenie-vri-mo': { href: '/uslugi/izmenenie-vri/', title: 'Изменение ВРИ и расчёт платы в МО', desc: 'Проверим ПЗЗ по кадастру, заранее рассчитаем плату за смену ВРИ и проведём процедуру под ключ.' },
  'gosudarstvennaya-i-negosudarstvennaya-ekspertiza': { href: '/uslugi/ekspertiza/', title: 'Проведение экспертизы ПСД', desc: 'Проверим обязательность, проведём аудит комплекта и доведём проект до положительного заключения ЕГРЗ.' },
  'proektirovanie-pishchevogo-proizvodstva': { href: '/proektirovanie/proizvodstva/', title: 'Промышленное проектирование предприятий', desc: 'Спроектируем пищевое или промышленное производство с учётом СанПиН, ХАССП, СЗЗ и РНС.' },
  'sklady-kategorii-a-i-b-opasnye-veshchestva': { href: '/proektirovanie/sklada/', title: 'Проектирование складов под ключ', desc: 'Рассчитаем категории А/Б, ЛСК, пожарные отсеки, взрывозащиту и при необходимости согласуем СТУ.' },
  'otkaz-v-razreshenii-na-stroitelstvo-prichiny': { href: '/uslugi/otkaz-v-razreshenii/', title: 'Работа с отказами в РНС и РнВ', desc: 'Разберём текст отказа по пунктам ст. 51 ГрК РФ, исправим замечания и доведём повторную подачу до РНС.' }
};


function articleCtaPreset(slug) {
  if (/betonnyy-pol|doki-sklada|proemy-v-krovle|temperaturnye-zony|kran-balka/.test(slug)) {
    return {
      title: 'Проверим планировку и нагрузки склада до заказа конструкций',
      desc: 'Сверим схему стеллажей, число доков и конструктив, чтобы избежать переделок на площадке.',
      btn: 'Разобрать ТЗ на склад с ГИПом'
    };
  }
  if (/rekonstrukciya|rasshirenie|smena-naznacheniya|razdel-zdaniya|uvelichenie-moshchnosti|legalizaciya|obsledovanie/.test(slug)) {
    return {
      title: 'Оценим сценарий по объекту: реконструкция, смена назначения или легализация',
      desc: 'Разберём, нужно ли обследование и новое РНС, и сколько времени займёт оформление.',
      btn: 'Оценить сценарий по объекту'
    };
  }
  if (/stroitelnyy-kontrol|tehnicheskiy-zakazchik|soprovozhdenie|posle-polucheniya|konservaciya|etapy-stroitelstva/.test(slug)) {
    return {
      title: 'Подключим стройконтроль и техзаказчика до выхода подрядчика',
      desc: 'Проверим сметы, исполнительную документацию и графики, чтобы объект прошёл проверки ГСН и ввёлся в срок.',
      btn: 'Обсудить сопровождение стройки'
    };
  }
  if (/razreshenie|ekspertiza|ago|oblika|stu|tehnicheskie-usloviya|vvod|tehplan|prisvoenie|antiterror|prodlenie|primykanie/.test(slug)) {
    return {
      title: 'Аудит комплекта документов перед подачей на РНС, экспертизу или ввод',
      desc: 'Проверим пакет по требованиям ГПЗУ и назовём реальный срок прохождения инстанций без возвратов.',
      btn: 'Проверить комплект документов'
    };
  }
  if (/analiz|gpzu|vri|zouit|krasnye-linii|otstupy|otklonenie|servitut|kategoriya|uchastok|razdel-i-obedinenie|arendovannom|snose|vynos-setey|priaerodromnaya/.test(slug)) {
    return {
      title: 'Проверим участок по кадастровому номеру до сделки или старта проекта',
      desc: 'Покажем ЗОУИТ, красные линии, реальное пятно застройки и риски отказа в РНС.',
      btn: 'Проверить участок по кадастру'
    };
  }
  return {
    title: 'Рассчитаем состав разделов, сроки и бюджет проекта под ваш объект',
    desc: 'Пришлите площадь и назначение — ГИП подскажет, какие разделы обязательны и на чём можно сэкономить.',
    btn: 'Получить расчёт проекта'
  };
}

export default function ArticlePage({ params }) {
  const a = getArticle(params.slug);
  const cov = articleCover(a);
  const rawBodyHtml = marked.parse(a.body || '');
  const tocItems = [];
  let secIdx = 0;
  const bodyHtml = rawBodyHtml.replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/gi, (_, attrs, inner) => {
    secIdx += 1;
    const id = 'sec-' + secIdx;
    const label = inner.replace(/<[^>]+>/g, '').trim();
    if (label) tocItems.push({ id, label });
    return '<h2' + attrs + ' id="' + id + '">' + inner + '</h2>';
  });
  const wordCount = (a.body || '').replace(/[#*_`\[\]()]/g, ' ').split(/\s+/).filter(Boolean).length;
  const readMin = Math.max(3, Math.round(wordCount / 180));
  const pubDate = (a.date || '2026-04-01').split('-').reverse().join('.');
  const faq = Array.isArray(a.faq) ? a.faq : [];
  const faqHtml = faq.length
    ? '<h2 id="faq">Часто задаваемые вопросы</h2><div class="faq">' +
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
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'Article', headline: a.metaTitle || a.title, name: a.title, description: a.description, image: imgAbs, keywords: a.keywords, articleSection: a.category, author: { '@type': 'Organization', '@id': DOMAIN + '#organization', name: 'Проектная компания «Сфера»', url: DOMAIN }, publisher: { '@type': 'Organization', '@id': DOMAIN + '#organization', name: 'Проектная компания «Сфера»', logo: { '@type': 'ImageObject', url: DOMAIN + 'favicon.png' } }, datePublished: a.date || '2026-02-01', dateModified: a.date || '2026-02-01', inLanguage: 'ru-RU', isPartOf: { '@type': 'Blog', name: 'Статьи о проектировании и получении РНС', url: DOMAIN + 'articles/' }, mainEntityOfPage: { '@type': 'WebPage', '@id': DOMAIN + 'articles/' + a.slug + '/' } }) + '</script>' +
    '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Главная', item: DOMAIN }, { '@type': 'ListItem', position: 2, name: 'Статьи', item: DOMAIN + 'articles/' }, { '@type': 'ListItem', position: 3, name: a.metaTitle || a.title, item: DOMAIN + 'articles/' + a.slug + '/' }] }) + '</script>' +
    (faq.length ? '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer } })) }) + '</script>' : '');

  const main =
    '<main>' +
    '<section class="section page-head"><div class="container"><nav class="breadcrumbs"><a href="/">Главная</a> — <a href="/articles/">Статьи</a> — ' + esc(a.category) + '</nav></div></section>' +
    '<section class="section" style="padding-top:0"><div class="container">' +
    '<div class="article-hero" style="--g1:' + cov.g1 + ';--g2:' + cov.g2 + '">' +
    (cov.cover ? '<img class="article-hero__img" src="' + cov.cover + '" alt="' + esc(a.title) + '" width="1280" height="720" fetchpriority="high" decoding="async" />' : '') +
    '<div class="article-hero__overlay"><span class="article-hero__cat">' + esc(a.category) + '</span><h1 class="article-hero__title">' + esc(a.title) + '</h1></div></div>' +
    (() => {
      const svc = ARTICLE_TO_SERVICE[a.slug];
      const bridgeHtml = svc
        ? '<aside class="article-service-bridge"><div><span class="article-service-bridge__tag">Услуга «Сферы»</span><b>' + esc(svc.title) + '</b><p>' + esc(svc.desc) + '</p></div><div class="article-service-bridge__actions"><a class="btn btn--orange" href="' + svc.href + '">Перейти к услуге →</a><a class="btn btn--ghost" href="/kalkulyator-proektirovaniya/">Рассчитать стоимость</a></div></aside>'
        : '';
      const metaBar = '<div class="article-meta">' +
        '<span><b>Автор:</b> Проектное бюро «СФЕРА» (СРО-И-036-18122012)</span>' +
        '<span><b>Проверено:</b> ГИП, опыт 10+ лет</span>' +
        '<span><b>Актуализировано:</b> ' + esc(pubDate) + '</span>' +
        '<span><b>Время чтения:</b> ~' + readMin + ' мин</span>' +
      '</div>';
      const tocList = tocItems.concat(faq.length ? [{ id: 'faq', label: 'Часто задаваемые вопросы' }] : []);
      const tocHtml = tocList.length >= 3
        ? '<nav class="article-toc" aria-label="Содержание статьи"><b>Содержание статьи</b><ol>' +
          tocList.map((t) => '<li><a href="#' + t.id + '">' + esc(t.label) + '</a></li>').join('') +
          '</ol></nav>'
        : '';
      return '<article class="article article--single">' + metaBar + tocHtml + bridgeHtml + bodyHtml + faqHtml;
    })() +
    (() => {
      const p = articleCtaPreset(a.slug);
      const svc = ARTICLE_TO_SERVICE[a.slug];
      const extraLink = svc ? ' · <a href="' + svc.href + '">Подробнее об услуге →</a>' : '';
      return '<div class="article-cta"><div><b>' + esc(p.title) + '</b><span>' + esc(p.desc) + '</span><small style="display:block;margin-top:8px;opacity:.75;font-size:12.5px;">ООО «СФЕРА» · Допуски СРО (СРО-И-036-18122012) · Отвечает инженер, не колл-центр' + extraLink + '</small></div><button type="button" class="btn btn--orange" data-lead-open data-lead-title="' + esc(p.btn) + '" data-lead-sub="' + esc(p.desc) + '">' + esc(p.btn) + '</button></div>';
    })() +
    '</article></div></section>' +
    '<section class="section article-related"><div class="container"><h2>Читайте также</h2><div class="article-related__list">' + related + '</div>' +
    '<div class="article-related__more"><a class="btn btn--ghost" href="/articles/">Все статьи о проектировании и РНС</a><a class="btn btn--orange" href="/razreshenie-na-stroitelstvo/">Получение разрешения на строительство под ключ →</a></div></div></section>' +
    '</main>';

  const html = renderHeader(readJSON('header.json')) + main + stripSharedJsonLd(part('parts/system.html').replace('<!-- QUIZ:AUTO -->', renderQuiz())) + renderFooter(readJSON('footer.json')) + '<div class="toast" id="toast"></div>' + orgJsonLd() + jsonld;
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
