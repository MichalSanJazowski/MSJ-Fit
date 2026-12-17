// Wejście funkcji Vercel: cały backend Express jako jedna funkcja (aplikacja Express jest handlerem (req, res)).
// W trybie serwerowym (Render, lokalnie) używany jest server/index.js; ten plik tylko eksportuje tę samą aplikację.
import { createApp } from '../app.js';

export default createApp();
