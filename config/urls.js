function isHttpUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function getBaseUrl(value) {
  if (!isHttpUrl(value)) return null;
  const parsed = new URL(value);
  if (parsed.search || parsed.hash || (parsed.pathname && parsed.pathname !== '/')) return null;
  return parsed.origin;
}

module.exports = { isHttpUrl, getBaseUrl };
