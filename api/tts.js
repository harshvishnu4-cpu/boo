// Vercel runs this file for /api/tts. The work is done in server.js.
module.exports = (req, res) => require('../server.js').api('tts', req, res);
