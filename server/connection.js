// The TikTok reader runs in one place: a Google Chrome on this machine, started
// and supervised by the app itself. This file used to pick between that and a
// Railway worker; the worker is gone, so it is now just the stable name the
// rest of the server imports.
module.exports = require("./browser-connection");
