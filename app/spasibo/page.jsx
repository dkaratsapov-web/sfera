import fs from 'fs';
import path from 'path';
import { renderHeader, renderFooter } from '../../lib/getBlocks';

const part = (n) => fs.readFileSync(path.join(process.cwd(), 'content', n), 'utf8');
const readJSON = (n) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'parts', n), 'utf8'));

export const metadata = {
  title: 'Спасибо за заявку — СФЕРА',
  description: 'Заявка отправлена.',
  robots: { index: false, follow: false }
};

export default function ThanksPage() {
  const header = renderHeader(readJSON('header.json'));
  const footer = renderFooter(readJSON('footer.json'));

  const main = `<main>
    <section class="section" style="min-height:62vh;display:grid;place-items:center;text-align:center">
      <div class="container" style="max-width:640px">
        <div class="quiz__success-ico" style="margin:0 auto 22px">✓</div>
        <h1 class="h2">Спасибо! Заявка отправлена</h1>
        <p style="color:var(--muted);font-size:17px;margin:14px 0 26px">Мы свяжемся с вами в ближайшее время.<br/>Возвращаем вас на сайт через <b id="spasibo-count" style="color:var(--orange)">7</b> сек…</p>
        <a class="btn btn--orange" id="spasibo-back" href="/">Вернуться на сайт →</a>
      </div>
    </section>
  </main>
  <script>
  (function(){
    // Защита от повторных срабатываний URL-цели при F5 или прямом заходе
    try {
      var fresh = sessionStorage.getItem('sfera_lead_just_sent') === '1';
      if (fresh) sessionStorage.removeItem('sfera_lead_just_sent');
      else if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', '/spasibo/?visited=1');
      }
    } catch (e) {}
    var p = new URLSearchParams(location.search);
    var back = p.get('back') || '/';
    // только относительный путь своего сайта (защита от открытого редиректа)
    if (back.charAt(0) !== '/' || back.charAt(1) === '/') back = '/';
    var link = document.getElementById('spasibo-back');
    if (link) link.setAttribute('href', back);
    var sec = 7, el = document.getElementById('spasibo-count');
    var t = setInterval(function(){
      sec--; if (el) el.textContent = sec < 0 ? 0 : sec;
      if (sec <= 0) { clearInterval(t); location.replace(back); }
    }, 1000);
  })();
  </script>`;

  const html = header + main + part('_leadmodal.html') + footer + '<div class="toast" id="toast"></div>';
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
