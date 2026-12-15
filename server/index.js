import { createApp, startDbSizeWatch } from './app.js';
import { config } from './config.js';
import { pool } from './db/pool.js';

const app = createApp();
startDbSizeWatch();

const server = app.listen(config.port, () => {
  console.log(`MSJ Fit API nasłuchuje na :${config.port} (${config.isProd ? 'produkcja' : 'dev'})`);
});

const shutdown = () => {
  server.close(() => pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 8000).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
