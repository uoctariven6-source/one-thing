// server.js — ONE THING 엔트리 (Express + pg/Neon · Render Free)
import { createStore } from './lib/db.js';
import { createApp } from './lib/app.js';
import { APP_VERSION } from './lib/state.js';

const PORT = Number(process.env.PORT) || 3000;
const store = await createStore();
let dbReady = false;

async function initDb() {
  try {
    await store.init();
    dbReady = true;
    console.log(`[one-thing] 저장소 준비 완료 (${store.driver})`);
  } catch (e) {
    console.warn('[one-thing] 저장소 초기화 실패, 8초 후 재시도:', e && e.message ? e.message : e);
    setTimeout(initDb, 8000).unref?.();
  }
}
await initDb();

const app = createApp(store);
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`[one-thing] v${APP_VERSION} listening on :${PORT} (store=${store.driver}, dbReady=${dbReady})`);
});

server.on('error', (e) => console.error('[one-thing] server error:', e.message));

const shutdown = () => {
  server.close(() => { store.close().catch(() => {}).finally(() => process.exit(0)); });
  setTimeout(() => process.exit(0), 4000).unref?.();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
