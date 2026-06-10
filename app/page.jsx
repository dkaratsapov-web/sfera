import fs from 'fs';
import path from 'path';
import { renderCasesHTML } from '../lib/getCases';

export default function Home() {
  let html = fs.readFileSync(path.join(process.cwd(), 'content', 'home.html'), 'utf8');
  // Кейсы портфолио берутся из content/cases (редактируются в админке).
  // Заменяем статичный блок .projects сгенерированными карточками на этапе сборки.
  html = html.replace(
    /<div class="projects">[\s\S]*?<\/article>\s*<\/div>/,
    `<div class="projects">\n${renderCasesHTML()}\n        </div>`
  );
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
