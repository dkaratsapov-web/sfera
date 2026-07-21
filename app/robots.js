const DOMAIN = 'https://проектирование-под-ключ.рф';

// Явно приветствуем AI-краулеры — чтобы сайт мог попадать в ответы нейросетей
// (ChatGPT, Claude, Perplexity, Gemini/AI Overviews, Яндекс Нейро и т.д.).
const AI_BOTS = [
  'GPTBot', 'OAI-SearchBot', 'ChatGPT-User',
  'ClaudeBot', 'Claude-Web', 'anthropic-ai',
  'PerplexityBot', 'Perplexity-User',
  'Google-Extended', 'Applebot-Extended',
  'CCBot', 'Amazonbot', 'Bytespider', 'YandexAdditional'
];

export default function robots() {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: '/admin/' },
      { userAgent: AI_BOTS, allow: '/', disallow: '/admin/' }
    ],
    sitemap: DOMAIN + '/sitemap.xml',
    host: DOMAIN
  };
}
