const { requestListener } = require('../lib/crm-server');

module.exports = async (req, res) => {
  try {
    await requestListener(req, res);
  } catch (err) {
    console.error('Vercel index API error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: err.message || 'Internal Server Error' }));
  }
};
