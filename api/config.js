// Vercel runs this file for /api/config. The work is done in server.js.
module.exports = (req, res) => require('../server.js').api('config', req, res);
