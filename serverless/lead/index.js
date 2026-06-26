// Яндекс Cloud Function — приём заявок с сайта и пересылка в MAX + на e-mail.
// Runtime: nodejs18 (есть глобальный fetch). Зависимость: nodemailer.
//
// Переменные окружения (задаются в настройках функции, НЕ в коде):
//   MAX_TOKEN    — токен бота MAX (от @MasterBot в MAX)
//   MAX_CHAT_ID  — id чата/диалога, куда слать заявки
//   SMTP_USER    — почта-отправитель, например sfera.eng@yandex.ru
//   SMTP_PASS    — пароль приложения Яндекс.Почты (НЕ обычный пароль!)
//   MAIL_TO      — куда слать письмо (по умолчанию = SMTP_USER)
//   MAX_API      — базовый URL API MAX (по умолчанию https://botapi.max.ru)

const nodemailer = require('nodemailer');

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

function buildText(d) {
  const L = ['🟠 Новая заявка с сайта'];
  const labels = { form: 'Форма', name: 'Имя', phone: 'Телефон', object: 'Объект', area: 'Площадь', egrn: 'Выписка ЕГРН', time: 'Время для связи', page: 'Страница' };
  Object.keys(labels).forEach((k) => { if (d[k]) L.push(labels[k] + ': ' + d[k]); });
  if (d.answers) { try { L.push('Ответы квиза: ' + JSON.stringify(d.answers)); } catch (e) {} }
  Object.keys(d).forEach((k) => { if (!labels[k] && k !== 'answers' && d[k]) L.push(k + ': ' + d[k]); });
  return L.join('\n');
}

module.exports.handler = async (event) => {
  if (event && event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };

  let data = {};
  try { data = JSON.parse((event && event.body) || '{}'); } catch (e) {}
  if (!data.phone && !data.name) {
    return { statusCode: 400, headers: CORS, body: JSON.stringify({ ok: false, error: 'empty' }) };
  }
  const text = buildText(data);
  const tasks = [];

  // 1) MAX
  if (process.env.MAX_TOKEN && process.env.MAX_CHAT_ID) {
    const base = process.env.MAX_API || 'https://botapi.max.ru';
    const url = base + '/messages?access_token=' + encodeURIComponent(process.env.MAX_TOKEN) +
                '&chat_id=' + encodeURIComponent(process.env.MAX_CHAT_ID);
    tasks.push(fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) }));
  }

  // 2) E-mail (SMTP Яндекс)
  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    const transport = nodemailer.createTransport({
      host: 'smtp.yandex.ru', port: 465, secure: true,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    });
    tasks.push(transport.sendMail({
      from: 'Сайт Сфера <' + process.env.SMTP_USER + '>',
      to: process.env.MAIL_TO || process.env.SMTP_USER,
      replyTo: data.phone ? undefined : undefined,
      subject: 'Новая заявка с сайта' + (data.form ? ' (' + data.form + ')' : ''),
      text
    }));
  }

  try { await Promise.all(tasks); }
  catch (e) { return { statusCode: 502, headers: CORS, body: JSON.stringify({ ok: false, error: String(e && e.message || e) }) }; }
  return { statusCode: 200, headers: CORS, body: JSON.stringify({ ok: true }) };
};
