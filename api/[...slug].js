const { URL } = require('url');
const { requestListener } = require('../lib/crm-server');

module.exports = async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/api', `http://${req.headers.host || 'localhost'}`);
    if (!urlObj.pathname.startsWith('/api/')) {
      const slug = req.query && req.query.slug;
      const joined = Array.isArray(slug) ? slug.join('/') : String(slug || '').replace(/^\/+/, '');
      const qs = urlObj.searchParams.toString();
      req.url = `/api/${joined}${qs ? `?${qs}` : ''}`;
    }
    await requestListener(req, res);
  } catch (err) {
    console.error('Vercel API handler error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: err.message || 'Internal Server Error' }));
  }
};
