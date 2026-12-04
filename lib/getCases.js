import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';

const dir = path.join(process.cwd(), 'content', 'cases');

export function getAllCases() {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      const { data } = matter(fs.readFileSync(path.join(dir, f), 'utf8'));
      // slug нужен кейсам без отдельной страницы: по нему ставится якорь карточки,
      // чтобы в разметке ItemList у каждого кейса был свой адрес.
      return { slug: f.replace(/\.md$/, ''), ...data };
    })
    .sort((a, b) => (a.order || 99) - (b.order || 99));
}

function renderCardItem(it) {
  if (it && it.value) return `<li>${it.label}: <b>${it.value}</b></li>`;
  return `<li>${(it && it.label) || ''}</li>`;
}

function renderBlock(b) {
  if (!b) return '';
  let out = `<h4>${b.heading || ''}</h4>`;
  if (Array.isArray(b.items) && b.items.length) {
    out += `<ul class="case-check">${b.items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
  }
  if (b.text) {
    out += `<p>${b.text}</p>`;
  }
  return out;
}

function renderCase(c) {
  const card = (c.card || []).map(renderCardItem).join('');
  const specs = (c.specs || [])
    .map((s) => `<li><span>${s.label}</span><b>${s.value}</b></li>`)
    .join('');
  const blocks = (c.blocks || []).map(renderBlock).join('');
  const gallery = (c.gallery || [])
    .map((src) => `<img decoding="async" src="${src}" alt="${c.alt || c.title}" width="800" height="450" loading="lazy" />`)
    .join('');
  const galleryWrap = gallery ? `<div class="case-gallery">${gallery}</div>` : '';

  // Фотосъёмка объекта может ещё готовиться — тогда вместо пустой заливки
  // показываем подпись, чтобы карточка не выглядела сломанной.
  const media = c.preview
    ? `<div class="project__img" style="--g1:${c.g1};--g2:${c.g2}"><img decoding="async" src="${c.preview}" alt="${c.alt || c.title}" width="800" height="450" loading="lazy" onerror="this.style.display='none'" /></div>`
    : `<div class="project__img project__img--soon" style="--g1:${c.g1};--g2:${c.g2}"><span>Фотосъёмка объекта готовится</span></div>`;
  const body = `<div class="project__body">
              <span class="project__tag">${c.tag}</span>
              <h3>${c.title}</h3>
              <ul>${card}</ul>
              <span class="project__more">Смотреть кейс →</span>
            </div>`;

  // Если у кейса есть отдельная страница — карточка ведёт на неё ссылкой.
  if (c.page) {
    return `
          <a class="project" href="${c.page}" aria-label="${c.title} — смотреть кейс">
            ${media}
            ${body}
          </a>`;
  }

  // Иначе — старое поведение с раскрытием кейса в модальном окне.
  return `
          <article class="project" id="case-${c.slug}" data-case-open role="button" tabindex="0"
            data-g1="${c.g1}" data-g2="${c.g2}" data-img="${c.preview}">
            ${media}
            ${body}
            <div class="project__full" hidden>
              <p class="case-lead">${c.lead}</p>
              <ul class="case-specs">${specs}</ul>
              ${blocks}
              ${galleryWrap}
            </div>
          </article>`;
}

export function renderCasesHTML() {
  return getAllCases().map(renderCase).join('\n');
}
