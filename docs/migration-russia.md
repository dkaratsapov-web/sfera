# Перенос всей цепочки на российские сервисы (с сохранением автодеплоя и CMS)

Цель: код, CI/CD, авторизация CMS, шрифты, хостинг, домен, аналитика, карты — всё
на 🇷🇺, при этом **автодеплой и админка Decap продолжают работать**.

## Целевая схема (рекомендуется)

```
Правка в /admin/ (Decap) или git push
      → Gitea (российский VPS): хранение кода + OAuth для CMS + CI (Gitea Actions)
      → сборка npm run build → out/
      → заливка по FTPS на хостинг Reg.ru
      → сайт на проектирование-под-ключ.рф (домен + SSL у Reg.ru)
Аналитика — Яндекс.Метрика · Карта — Яндекс.Карты · Шрифты — локальные
```

Иностранных сервисов в этой схеме нет. Cloudflare и GitHub не используются.

| Звено | Решение |
|---|---|
| Домен + DNS + SSL | Reg.ru |
| Хостинг сайта (статика) | Reg.ru (Apache, FTPS, бесплатный Let's Encrypt) |
| Git + CI/CD | Gitea на российском VPS (Timeweb Cloud / Selectel) |
| Авторизация CMS | OAuth-приложение внутри Gitea (без Cloudflare) |
| Шрифты | локальные (`next/font/local`) |
| Аналитика / карта | Яндекс.Метрика / Яндекс.Карты |

## Шаги переезда

### 1. VPS + Gitea
1. Берём VPS (Ubuntu 22.04, 1–2 ГБ ОЗУ хватит) у **Timeweb Cloud** или **Selectel**.
2. Ставим **Gitea** (через Docker compose) и **Gitea Actions runner** (`act_runner`).
   Поддомен для git, например `git.проектирование-под-ключ.рф` (A-запись в Reg.ru на IP VPS), SSL через certbot.
3. В настройках runner укажите источник actions (`actions/checkout`) — github.com
   или российское зеркало Gitea; либо замените checkout на `git clone` в workflow.

### 2. Перенос репозитория
```bash
git remote add gitea https://git.проектирование-под-ключ.рф/<owner>/sfera.git
git push gitea --all
```
Прод-ветку назвать `main` (под неё настроен `.gitea/workflows/deploy.yml`).

### 3. Секреты автодеплоя
В репозитории Gitea → Settings → Actions → Secrets добавить:
`REGRU_FTP_HOST`, `REGRU_FTP_USER`, `REGRU_FTP_PASSWORD`,
`REGRU_FTP_DIR` (путь к корню сайта со слешем в конце).
Дальше каждый push в `main` сам собирает и заливает сайт — автодеплой сохранён.

### 4. Decap CMS на Gitea (без Cloudflare)
В Gitea создать OAuth2-приложение (Settings → Applications), callback:
`https://<сайт>/admin/`. Затем `public/admin/config.yml`:
```yaml
backend:
  name: gitea
  repo: <owner>/sfera
  base_url: https://git.проектирование-под-ключ.рф
  branch: main
```
Cloudflare-воркер больше не нужен — авторизацию берёт Gitea. Админка `/admin/`
продолжает работать, сохранение публикует через CI.

### 5. Локальные шрифты (убрать Google)
1. Скачать `Manrope` и `Space Grotesk` (woff2) — Google Fonts / Fontsource.
2. Положить в `app/fonts/`.
3. В `app/layout.jsx` заменить `next/font/google` на `next/font/local`:
```js
import localFont from 'next/font/local';
const manrope = localFont({
  src: [{ path: './fonts/Manrope-Variable.woff2' }],
  variable: '--font-manrope', display: 'swap'
});
const grotesk = localFont({
  src: [{ path: './fonts/SpaceGrotesk-Variable.woff2' }],
  variable: '--font-grotesk', display: 'swap'
});
```
После этого сборка не обращается к Google ни при билде, ни у посетителя.

### 6. Домен и хостинг Reg.ru
Привязать `проектирование-под-ключ.рф` к хостингу Reg.ru, выпустить бесплатный SSL.
`.htaccess` (уже в репо) даёт 404, HTTPS-редирект, сжатие и кэш.

### 7. Отключение иностранного
После проверки: удалить workflow GitHub Pages (`.github/workflows/`), убрать
Cloudflare-воркер, перевести DNS/всё на российские узлы.

## Альтернативы

- **GitLab CE** (self-hosted): если привычнее GitLab. CI — простой shell, Decap
  `backend: gitlab`. Минус — VPS потяжелее (от 4 ГБ ОЗУ). Пример `.gitlab-ci.yml`:
  ```yaml
  deploy:
    image: node:20
    script:
      - npm install && npm run build
      - apt-get update && apt-get install -y lftp
      - lftp -c "set ftp:ssl-force true; open -u $REGRU_USER,$REGRU_PASS $REGRU_HOST; mirror -R --delete ./out/ $REGRU_DIR; bye"
    only: [main]
  ```
- **GitFlic / GitVerse** (managed, без своего VPS): код + CI/CD на российской
  платформе, автодеплой по FTPS сохраняется. Минус — Decap напрямую не дружит с
  их API: контент придётся править через веб-редактор платформы (CMS-админка не
  переносится). Подходит, если удобная админка не критична.
