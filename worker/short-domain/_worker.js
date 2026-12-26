// Direct Upload Pages facade. One backend and one database serve both public hostnames.
// Service binding keeps the original path, query, method, body and redirect response.
export default {
  async fetch(request, env) {
    if (!env.LINKLITE) return new Response('Short link service unavailable.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
    return env.LINKLITE.fetch(request);
  }
};
