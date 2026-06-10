import fs from 'fs';
import path from 'path';
import { marked } from 'marked';

const file = path.join(process.cwd(), 'content', 'home.blocks.json');

export function getBlocks() {
  if (!fs.existsSync(file)) return [];
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  return Array.isArray(data) ? data : (data.blocks || []);
}

const esc = (s) => (s == null ? '' : String(s));

function md(s) {
  return s ? marked.parse(String(s)) : '';
}

function themeClass(t) {
  if (t === 'dark') return ' section--dark';
  if (t === 'mist') return ' section--mist';
  return '';
}
function headClass(t) {
  return t === 'dark' ? ' section__head--light' : '';
}

function renderBlock(b) {
  if (!b) return '';
  switch (b.type) {
    case 'html':
      return esc(b.html);

    case 'text': {
      const head =
        (b.heading || b.sub)
          ? `<div class="section__head${headClass(b.theme)}">` +
            (b.heading ? `<h2 class="h2">${esc(b.heading)}</h2>` : '') +
            (b.sub ? `<p class="section__desc">${esc(b.sub)}</p>` : '') +
            `</div>`
          : '';
      return `<section class="section${themeClass(b.theme)}"${b.anchor ? ` id="${esc(b.anchor)}"` : ''}>
      <div class="container">
        ${head}
        <div class="block-prose">${md(b.body)}</div>
      </div>
    </section>`;
    }

    case 'text_image': {
      const imgSide = b.image_side === 'left' ? ' about--rev' : '';
      const img = b.image
        ? `<div class="about__visual"><img decoding="async" src="${esc(b.image)}" alt="${esc(b.alt) || esc(b.heading)}" loading="lazy" /></div>`
        : '';
      return `<section class="section${themeClass(b.theme)}"${b.anchor ? ` id="${esc(b.anchor)}"` : ''}>
      <div class="container about${imgSide}">
        <div class="about__text">
          ${b.heading ? `<h2 class="h2">${esc(b.heading)}</h2>` : ''}
          ${md(b.body)}
        </div>
        ${img}
      </div>
    </section>`;
    }

    case 'features': {
      const items = (b.items || [])
        .map(
          (it, i) =>
            `<div class="stage"><span class="stage__num">${i + 1}</span><h3>${esc(it.title)}</h3><p>${esc(it.text)}</p></div>`
        )
        .join('');
      const head =
        (b.heading || b.sub)
          ? `<div class="section__head${headClass(b.theme)}">` +
            (b.heading ? `<h2 class="h2">${esc(b.heading)}</h2>` : '') +
            (b.sub ? `<p class="section__desc">${esc(b.sub)}</p>` : '') +
            `</div>`
          : '';
      return `<section class="section${themeClass(b.theme)}"${b.anchor ? ` id="${esc(b.anchor)}"` : ''}>
      <div class="container">
        ${head}
        <div class="stages">${items}</div>
      </div>
    </section>`;
    }

    case 'stats': {
      const items = (b.items || [])
        .map((it) => {
          const num = esc(it.value);
          const digits = num.replace(/[^\d]/g, '');
          const dc = digits ? ` data-count="${digits}" data-suffix="${esc(it.suffix)}"` : '';
          return `<div class="stat"><b${dc}>${num}${esc(it.suffix)}</b><span>${esc(it.label)}</span></div>`;
        })
        .join('');
      const head =
        b.heading
          ? `<div class="section__head${headClass(b.theme)}"><h2 class="h2">${esc(b.heading)}</h2>${b.sub ? `<p class="section__desc">${esc(b.sub)}</p>` : ''}</div>`
          : '';
      return `<section class="section section--stats${themeClass(b.theme)}"${b.anchor ? ` id="${esc(b.anchor)}"` : ''}>
      <div class="container">
        ${head}
        <div class="stats stats--row">${items}</div>
      </div>
    </section>`;
    }

    case 'cta': {
      const btn = b.button_label
        ? `<button type="button" class="btn btn--orange btn--block" data-lead-open>${esc(b.button_label)}</button>`
        : '';
      return `<section class="section section--final"${b.anchor ? ` id="${esc(b.anchor)}"` : ''}>
      <div class="hero__grid-bg" aria-hidden="true"></div>
      <div class="container final">
        <div class="final__text">
          ${b.heading ? `<h2 class="h2">${esc(b.heading)}</h2>` : ''}
          ${b.text ? `<p>${esc(b.text)}</p>` : ''}
        </div>
        ${btn}
      </div>
    </section>`;
    }

    default:
      return esc(b.html || '');
  }
}

export function renderBlocks() {
  return getBlocks().map(renderBlock).join('\n\n');
}
