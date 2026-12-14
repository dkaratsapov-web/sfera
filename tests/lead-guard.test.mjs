import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = '/home/agywork/projects/sfera';
const mainJs = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
const chatJs = fs.readFileSync(path.join(ROOT, 'public/js/chat.js'), 'utf8');
const leadPhp = fs.readFileSync(path.join(ROOT, 'public/lead.php'), 'utf8');
const guardPhp = fs.readFileSync(path.join(ROOT, 'public/lead-guard.php'), 'utf8');

// Extract validateRuPhone directly from public/js/main.js to test real production code
const fnMatch = mainJs.match(/function validateRuPhone\(raw\)\s*\{[\s\S]*?\n  \}/);
assert.ok(fnMatch, 'validateRuPhone must exist in public/js/main.js');
const validateRuPhone = new Function('raw', fnMatch[0].replace(/^function validateRuPhone\(raw\)\s*\{/, '').replace(/\}$/, ''));

// Mirror of sfera_score_lead logic to verify rule matrix in Node CI
function normalizeRuPhone(raw) {
  let d = String(raw || '').replace(/\D+/g, '');
  if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  return d;
}
function ipToSubnet24(ip) {
  const m = String(ip || '').match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  return m ? `${m[1]}.${m[2]}.${m[3]}.0/24` : '';
}
function scoreLead(data, ctx = {}) {
  let score = 0;
  const reasons = [];
  const ip = ctx.ip || '1.2.3.4';
  const ua = ctx.ua || '';
  const now = ctx.now || Math.floor(Date.now() / 1000);
  const blocked = ctx.blocked || { ips: [], subnets: [] };
  const history = ctx.history || [];
  const sig = data.signals || {};
  const phoneNorm = normalizeRuPhone(data.phone || '');
  const screen = data.screen || sig.screen || '';
  const ymCid = data.ym_client_id || '';
  const hasAdTags = Boolean(data.yclid || data.gclid || data.utm_source);
  const isDirect = !hasAdTags && !data.referrer;

  if (data.website) { score += 100; reasons.push('honeypot'); }
  if (blocked.ips.includes(ip) || blocked.subnets.includes(ipToSubnet24(ip))) {
    score += 100; reasons.push('blocked');
  }
  if (sig.webdriver || /HeadlessChrome|Puppeteer|Playwright/i.test(ua)) {
    score += 85; reasons.push('webdriver_or_headless');
  }
  const cutoff = now - 30 * 86400;
  const sameIp = history.filter(r => r.ip === ip && (!r.ts || r.ts >= cutoff));
  if (sameIp.some(r => r.status === 'spam')) { score += 80; reasons.push('ip_prev_spam'); }
  const prevPhones = new Set(sameIp.map(r => r.phone_norm).filter(Boolean));
  const allPhones = new Set(prevPhones);
  const isNewPhone = Boolean(phoneNorm && !prevPhones.has(phoneNorm));
  if (phoneNorm) allPhones.add(phoneNorm);
  if (allPhones.size >= 3) {
    score += 85; reasons.push('ip_3plus_phones_30d');
  } else if (allPhones.size === 2 && isNewPhone) {
    if (hasAdTags) {
      score += 25; reasons.push('ip_2nd_phone_with_ads');
    } else {
      const prevScreens = new Set(sameIp.map(r => r.screen).filter(Boolean));
      const prevYms = new Set(sameIp.map(r => r.ym_client_id).filter(Boolean));
      const fpShift = (screen && prevScreens.size > 0 && !prevScreens.has(screen))
                   || (ymCid && prevYms.size > 0 && !prevYms.has(ymCid));
      score += fpShift ? 85 : 75;
      reasons.push(fpShift ? 'ip_2nd_phone_fp_shift' : 'ip_2nd_phone_no_ads');
    }
  }
  if (Object.keys(sig).length > 0) {
    if ((sig.dwellMs || 0) < 2800) { score += 75; reasons.push('fast_dwell'); }
    if (!sig.pointer && !sig.keys && !sig.pastes) { score += 75; reasons.push('no_pointer_keys_pastes'); }
    if (!sig.inputs && !sig.keys && !sig.pastes) { score += 65; reasons.push('no_inputs_keys_pastes'); }
    if (sig.belowFold && !sig.hasHash && (sig.maxScrollY || 0) < 300 && !sig.trustedScroll) {
      score += 75; reasons.push('below_fold_no_scroll');
    }
  }
  const ymDigits = String(ymCid).replace(/\D+/g, '');
  if (ymDigits.length >= 10 && isDirect) {
    const ymTs = Number(ymDigits.slice(0, 10));
    const ymAge = now - ymTs;
    if (ymTs > 1577836800 && ymAge >= -60 && ymAge <= 25) {
      score += 35; reasons.push('fresh_ym_uid_direct');
      if (sig.belowFold && ((sig.dwellMs || 0) < 12000 || !sig.trustedScroll)) {
        score += 40; reasons.push('fresh_ym_uid_below_fold_fast');
      }
    }
  }
  return { score, isSpam: score >= 70, reasons };
}

const humanSig = {
  dwellMs: 14500, fillMs: 4200, keys: 12, pastes: 0, inputs: 12,
  pointer: true, trustedScroll: true, maxScrollY: 900, webdriver: false,
  belowFold: true, hasHash: false, screen: '1920x1080'
};

test('Отсев мусорных номеров РФ (+7 (999) 999-99-99 и неверные коды)', () => {
  assert.equal(validateRuPhone('+7 (999) 999-99-99'), false);
  assert.equal(validateRuPhone('+7 (910) 777-77-77'), false);
  assert.equal(validateRuPhone('+7 (123) 456-78-90'), false);
  assert.equal(validateRuPhone('+7 (200) 123-45-67'), false);
  assert.equal(validateRuPhone('+7 (500) 123-45-67'), false);
  assert.equal(validateRuPhone('+7 (910) 531-95-0'), false);
  assert.equal(validateRuPhone('+7 (910) 531-95-08'), true);
  assert.equal(validateRuPhone('8 (495) 123-45-67'), true);
  assert.equal(validateRuPhone('+7 (812) 600-12-34'), true);
});

test('Блок-лист IP и подсети /24 -> score >= 100 (карантин)', () => {
  const blocked = { ips: ['185.10.20.30'], subnets: ['91.200.12.0/24'] };
  const r1 = scoreLead({ phone: '+7 (910) 111-22-33', signals: humanSig }, { ip: '185.10.20.30', blocked });
  const r2 = scoreLead({ phone: '+7 (910) 111-22-33', signals: humanSig }, { ip: '91.200.12.99', blocked });
  assert.equal(r1.isSpam, true);
  assert.ok(r1.score >= 100);
  assert.equal(r2.isSpam, true);
  assert.ok(r2.score >= 100);
});

test('Первый заход BAS-бота со свежим _ym_uid без скролла на нижней форме -> карантин', () => {
  const now = 1797250000;
  const r = scoreLead({
    form: 'final',
    phone: '+7 (926) 451-22-19',
    ym_client_id: `${now - 8}123456789`,
    signals: { ...humanSig, dwellMs: 6500, trustedScroll: false, maxScrollY: 0, belowFold: true }
  }, { ip: '45.88.11.22', now });
  assert.equal(r.isSpam, true);
  assert.ok(r.score >= 70);
});

test('Ротация телефонов и экранов с одного прокси без меток -> +85 (карантин)', () => {
  const now = 1797250000;
  const ip = '77.88.55.44';
  const history = [{
    ip, ts: now - 600, status: 'ok',
    phone_norm: '79162001122', screen: '1920x1080', ym_client_id: `${now - 3600}111111111`
  }];
  const r = scoreLead({
    form: 'hero',
    phone: '+7 (916) 200-33-44',
    screen: '1440x900',
    ym_client_id: `${now - 300}222222222`,
    signals: { ...humanSig, belowFold: false }
  }, { ip, now, history });
  assert.equal(r.isSpam, true);
  assert.equal(r.score, 85);
});

test('Два реальных лида из одного офиса с yclid -> оба проходят (score 0 и +25)', () => {
  const now = 1797250000;
  const ip = '195.208.131.10';
  const r1 = scoreLead({
    form: 'final', phone: '+7 (903) 555-12-34', yclid: '12739210261925199871',
    utm_source: 'yandex', screen: '1920x1080', ym_client_id: `${now - 120}333333333`,
    signals: humanSig
  }, { ip, now: now - 300, history: [] });
  assert.equal(r1.isSpam, false);
  assert.equal(r1.score, 0);

  const history = [{
    ip, ts: now - 300, status: 'ok',
    phone_norm: '79035551234', screen: '1920x1080', ym_client_id: `${now - 120}333333333`
  }];
  const r2 = scoreLead({
    form: 'final', phone: '+7 (903) 555-56-78', yclid: '12739210261925199999',
    utm_source: 'yandex', screen: '2560x1440', ym_client_id: `${now - 90}444444444`,
    signals: humanSig
  }, { ip, now, history });
  assert.equal(r2.isSpam, false);
  assert.equal(r2.score, 25);
});

test('Контракт фронтенда и бэкенда: passive capture, honeypot, tracked:false без reachGoal и /spasibo/', () => {
  assert.match(mainJs, /passive:\s*true,\s*capture:\s*true/);
  assert.match(mainJs, /res\s*&&\s*res\.tracked\s*===\s*false/);
  assert.match(mainJs, /showInlineSent\(form\)/);
  assert.match(chatJs, /d\.tracked\s*!==\s*false/);
  assert.match(leadPhp, /'tracked'\s*=>\s*false/);
  assert.match(guardPhp, /sfera_score_lead/);
  assert.match(guardPhp, /HeadlessChrome\|Puppeteer\|Playwright/);
});
