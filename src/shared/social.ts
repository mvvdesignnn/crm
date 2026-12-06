export const socialPlatforms = ['telegram', 'max', 'whatsapp', 'vk'] as const;
export type SocialPlatform = (typeof socialPlatforms)[number];
export type SocialLink = { platform: SocialPlatform; value: string };

export const socialOptions = {
  telegram: { label: 'Telegram', placeholder: '@username или ссылка', hosts: ['t.me', 'telegram.me'] },
  max: { label: 'MAX', placeholder: 'Ссылка из MAX', hosts: ['max.ru', 'web.max.ru'] },
  whatsapp: { label: 'WhatsApp', placeholder: '+7 900 000-00-00 или ссылка', hosts: ['wa.me', 'api.whatsapp.com', 'chat.whatsapp.com', 'web.whatsapp.com'] },
  vk: { label: 'ВКонтакте', placeholder: 'Короткое имя или ссылка', hosts: ['vk.com', 'vk.ru', 'm.vk.com', 'm.vk.ru', 'vk.me'] },
} satisfies Record<SocialPlatform, { label: string; placeholder: string; hosts: string[] }>;

export function socialUrl(platform: SocialPlatform, raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (platform === 'telegram' && /^@?[a-zA-Z0-9_]{3,32}$/.test(value))
    return `https://t.me/${value.replace(/^@/, '')}`;
  if (platform === 'vk' && /^@?[a-zA-Z0-9_][a-zA-Z0-9_.-]{1,63}$/.test(value) && !socialOptions.vk.hosts.includes(value))
    return `https://vk.com/${value.replace(/^@/, '')}`;
  if (platform === 'whatsapp' && /^\+?[\d ().-]+$/.test(value)) {
    const digits = value.replace(/\D/g, '');
    if (/^[1-9]\d{9,14}$/.test(digits)) return `https://wa.me/${digits}`;
  }
  try {
    const url = new URL(value.includes('://') ? value : `https://${value}`);
    const shortTelegram = platform === 'telegram' && /^[a-z\d_]+\.t\.me$/i.test(url.hostname);
    if (url.protocol === 'https:' && !url.port && !url.username && !url.password &&
        (socialOptions[platform].hosts.includes(url.hostname) || shortTelegram) &&
        (url.pathname !== '/' || !!url.search || shortTelegram)) return url.href;
  } catch { /* Invalid addresses are reported in the form. */ }
  return null;
}

export function isSocialUrl(url: string) {
  return url.startsWith('https://') && socialPlatforms.some((platform) => socialUrl(platform, url) === url);
}
