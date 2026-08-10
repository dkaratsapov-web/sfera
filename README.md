# СФЕРА — сайт

Сайт инженерно-проектного бюро **«Сфера»** (проектирование коммерческой
недвижимости под ключ, получение РНС).

Стек: **Next.js 14 (App Router)** в режиме статической генерации
(`output: 'export'`), деплой на **GitHub Pages** через GitHub Actions.
Домен: `проектирование-под-ключ.рф`.

## Запуск и сборка

```bash
npm install
npm run dev      # локальная разработка
npm run build    # статическая сборка в out/
```

## Структура

```
app/                       — маршруты (App Router)
  layout.jsx               — каркас: <head>, стили, шрифты, метрика, мета-теги
  page.jsx                 — главная
  razreshenie-na-stroitelstvo/  — лендинг «Получение РНС»
  articles/                — список статей и страницы статей
  sitemap.js / robots.js / not-found.js
lib/                       — рендеринг и чтение контента
  getBlocks.js             — renderHeader/renderFooter и блоки главной
  getCases.js / getArticles.js / getQuiz.js
  fragments.js             — крупные статичные куски разметки
content/                   — редактируемый контент (без кода)
  parts/header.json, footer.json, system.html
  home.blocks.json         — список блоков главной
  cases/*.md, articles/*.md, quiz.json
public/                    — статика: css/styles.css, js/main.js, assets/, admin/ (Decap CMS)
```

## Контент-редактирование

Контент правится через Decap CMS по адресу `/admin/` (вход через GitHub),
либо напрямую в файлах `content/`. Изображения — в `public/assets/`.

## Индексация и SEO

- `sitemap.xml` и `robots.txt` генерируются автоматически (`app/sitemap.js`,
  `app/robots.js`), статьи попадают в карту сразу после добавления `.md`.
- Разметка Schema.org: `Organization`/`ProfessionalService` и `FAQPage` на
  главной, `Article` + `BreadcrumbList` на статьях, `Blog` + `ItemList` на
  списке статей, хлебные крошки — на всех индексируемых страницах.
- Обложки статей: `python3 scripts/gen-article-covers.py` (нужны
  `pip install pillow cairosvg`). Файл обложки прописывается в `cover:`
  во фронтматтере статьи и используется же как `og:image`.
- **Ускорить переобход** после публикации — IndexNow (поддерживают Яндекс и
  Bing). Ключ лежит в `public/41050cd4cfa2f470580c71150623813b.txt`:

  ```bash
  npm run build                 # обновит out/sitemap.xml
  npm run indexnow -- --dry     # показать, что будет отправлено
  npm run indexnow              # отправить все URL из sitemap
  npm run indexnow -- /articles/inzhenernye-izyskaniya/   # только выбранные
  ```

  Запускать **после деплоя**: файл-ключ должен быть доступен по адресу
  `https://проектирование-под-ключ.рф/<ключ>.txt`, иначе придёт 403.

## Производительность

- WebP-изображения, `loading="lazy"` + `decoding="async"`, зарезервированные
  размеры (без CLS). Карта Яндекса и аналитика грузятся отложенно.
- Анимации на `transform/opacity`; hero-анимации ставятся на паузу вне экрана.
- Шрифты само-хостятся через `next/font`. Учитывается `prefers-reduced-motion`.

## Безопасность — регламент работы

> Соблюдение этих правил защищает доступ к репозиторию и инфраструктуре.

- **Никогда не коммитить секреты** (токены, пароли, ключи, `.env`). Они
  закрыты в `.gitignore`; перед коммитом проверяйте `git status`.
- **Токены доступа (PAT)** — выпускать только fine-grained, с доступом к одному
  репозиторию и минимальными правами (`Contents: Read and write`), с ограниченным
  сроком жизни. При любом подозрении на утечку — немедленно отозвать и перевыпустить.
- **2FA** обязателен на аккаунте GitHub. Регулярно проверять список Collaborators.
- Включить **Secret scanning + Push protection** (Settings → Code security) —
  GitHub будет блокировать коммит секрета автоматически.
- **OAuth-секрет** Decap CMS хранится на стороне auth-воркера (в Secrets),
  не в репозитории.
- Публичный ключ Яндекс.Карт в `public/js/main.js` — клиентский; ограничьте его
  по домену в кабинете Яндекса.

## Заметки по эксплуатации

- Сайт статический: собранный фронтенд публичен на домене независимо от
  видимости репозитория.
- GitHub Pages публикует из **приватного** репозитория только на платном тарифе
  (GitHub Pro). На бесплатном тарифе репозиторий должен оставаться публичным,
  либо хостинг переносится (например, Cloudflare Pages).
- Ветка деплоя и ветка Decap CMS (`public/admin/config.yml`) должны совпадать;
  перед передачей в эксплуатацию их переводят на постоянную ветку.
