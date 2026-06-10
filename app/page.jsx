import fs from 'fs';
import path from 'path';
import { renderBlocks, renderHeader, renderFooter } from '../lib/getBlocks';
import { renderCasesHTML } from '../lib/getCases';
import { renderQuiz } from '../lib/getQuiz';

function readJSON(p) {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8'));
}
function readFile(p) {
  return fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8');
}

export default function Home() {
  const header = renderHeader(readJSON('header.json'));
  const footer = renderFooter(readJSON('footer.json'));
  const system = readFile('system.html');

  let html =
    header + '\n  <main>\n' + renderBlocks() + '\n  </main>\n\n' + footer + '\n\n' + system;

  // Кейсы портфолио берутся из content/cases (редактируются в админке).
  html = html.replace('<!-- CASES:AUTO -->', renderCasesHTML());
  // Квиз берётся из content/quiz.json (редактируется в админке).
  html = html.replace('<!-- QUIZ:AUTO -->', renderQuiz());

  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
