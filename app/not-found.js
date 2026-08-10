import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter } from '../lib/getBlocks';

const part = (p) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8'));

export const metadata = {
  title: 'Страница не найдена — СФЕРА',
  description: 'Такой страницы на сайте нет. Вернитесь на главную или посмотрите статьи о проектировании и получении разрешения на строительство.',
  robots: { index: false, follow: true }
};

export default function NotFound() {
  const header = renderHeader(part('header.json'));
  const footer = renderFooter(part('footer.json'));
  const main =
    '<main>' +
    '<section class="section" style="text-align:center;padding:clamp(80px,12vw,150px) 0">' +
    '<div class="container">' +
    '<p class="eyebrow" style="justify-content:center"><i></i> Ошибка 404</p>' +
    '<h1 class="h2">Страница не найдена</h1>' +
    '<p class="section__desc" style="margin:16px auto 30px;max-width:540px">Возможно, страница была перемещена или удалена. Вернитесь на главную или загляните в полезные статьи.</p>' +
    '<a href="/" class="btn btn--orange">На главную</a> ' +
    '<a href="/articles/" class="btn btn--ghost" style="margin-left:8px">Полезные статьи</a>' +
    '</div></section></main>';
  const html = header + main + footer + '<div class="toast" id="toast"></div>';
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
