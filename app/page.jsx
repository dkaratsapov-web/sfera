import fs from 'fs';
import path from 'path';
import { renderBlocks } from '../lib/getBlocks';
import { renderCasesHTML } from '../lib/getCases';

function readJSON(p) {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8'));
}
function readFile(p) {
  return fs.readFileSync(path.join(process.cwd(), 'content', 'parts', p), 'utf8');
}

export default function Home() {
  const header = readJSON('header.json').html;
  const footer = readJSON('footer.json').html;
  const system = readFile('system.html');

  let html =
    header +
    '\n  <main>\n' +
    renderBlocks() +
    '\n  </main>\n\n' +
    footer +
    '\n\n' +
    system;

  // Кейсы портфолио берутся из content/cases (редактируются в админке).
  html = html.replace('<!-- CASES:AUTO -->', renderCasesHTML());

  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
