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
