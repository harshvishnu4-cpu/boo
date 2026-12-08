// Vercel runs this file for /api/check. The work is done in server.js.
module.exports = (req, res) => require('../server.js').api('check', req, res);
