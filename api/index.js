const { URL } = require('url');
const { requestListener } = require('../lib/crm-server');

module.exports = async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/api', `http://${req.headers.host || 'localhost'}`);
    const rewrittenPath = urlObj.searchParams.get('__path');
    if (rewrittenPath !== null) {
      urlObj.searchParams.delete('__path');
      const qs = urlObj.searchParams.toString();
      req.url = `/api/${rewrittenPath.replace(/^\/+/, '')}${qs ? `?${qs}` : ''}`;
    }
    await requestListener(req, res);
  } catch (err) {
    console.error('Vercel index API error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: err.message || 'Internal Server Error' }));
  }
};
