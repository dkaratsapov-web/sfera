const DOMAIN = 'https://проектирование-под-ключ.рф';

// Явно приветствуем AI-краулеры — чтобы сайт мог попадать в ответы нейросетей
// (ChatGPT, Claude, Perplexity, Gemini/AI Overviews, Яндекс Нейро и т.д.).
const AI_BOTS = [
  // Западные
  'GPTBot', 'OAI-SearchBot', 'ChatGPT-User',
  'ClaudeBot', 'Claude-Web', 'anthropic-ai',
  'PerplexityBot', 'Perplexity-User',
  'Google-Extended', 'Applebot-Extended',
  'CCBot', 'Amazonbot', 'Bytespider',
  // Русские (Яндекс Нейро/Алиса, GigaChat/Сбер, Mail.ru/VK)
  'YandexBot', 'YandexAdditional', 'Mail.RU_Bot', 'GigaChat', 'SberBot'
];

export default function robots() {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: ['/admin/', '/chat.php', '/chat-kb.json', '/analytics.php'] },
      { userAgent: AI_BOTS, allow: '/', disallow: ['/admin/', '/chat.php', '/chat-kb.json', '/analytics.php'] }
    ],
    sitemap: DOMAIN + '/sitemap.xml',
    host: DOMAIN
  };
}
