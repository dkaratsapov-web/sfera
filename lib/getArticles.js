import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';

const dir = path.join(process.cwd(), 'content', 'articles');

export function getAllArticles() {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.md') && f !== '123.md')
    .map((f) => {
      const slug = f.replace(/\.md$/, '');
      const { data, content } = matter(fs.readFileSync(path.join(dir, f), 'utf8'));
      return { slug, body: content, ...data };
    })
    .sort((a, b) => (a.order || 99) - (b.order || 99));
}

export function getArticle(slug) {
  const { data, content } = matter(fs.readFileSync(path.join(dir, slug + '.md'), 'utf8'));
  return { slug, body: content, ...data };
}

// Фирменные обложки: если у статьи задан cover (картинка) — используем её,
// иначе подставляем градиент из палитры по порядковому номеру статьи.
const COVERS = [
  { g1: '#ff7a18', g2: '#ff5a1f' },
  { g1: '#3a47ff', g2: '#7c4dff' },
  { g1: '#11c2a7', g2: '#2b36ff' },
  { g1: '#e8480f', g2: '#7c4dff' },
  { g1: '#2b36ff', g2: '#11163a' }
];
export function articleCover(a) {
  const idx = ((((a && a.order) || 1) - 1) % COVERS.length + COVERS.length) % COVERS.length;
  const g = (a && a.g1 && a.g2) ? { g1: a.g1, g2: a.g2 } : COVERS[idx];
  return { g1: g.g1, g2: g.g2, cover: (a && a.cover) || '' };
}
