import { createHash, timingSafeEqual } from 'node:crypto';

export function getPanelToken() {
  const token = process.env.PANEL_ACCESS_TOKEN;
  if (!token || !/^[A-Za-z0-9._~-]{1,256}$/.test(token)) {
    throw new Error('PANEL_ACCESS_TOKEN must be set to a URL-safe value (1–256 characters)');
  }
  return token;
}

export function matchesPanelToken(value, expected) {
  if (typeof value !== 'string' || value.length > 256) return false;
  const hash = text => createHash('sha256').update(text).digest();
  return timingSafeEqual(hash(value), hash(expected));
}
