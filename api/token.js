// Vercel runs this file for /api/token. The work is done in server.js.
module.exports = (req, res) => require('../server.js').api('token', req, res);
