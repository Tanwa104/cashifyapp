import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { initSocketServer } from './realtime/socket';
import { reassignExpiredConsultOffers } from './services/consultQueue';

const app = createApp();
const server = http.createServer(app);

initSocketServer(server);

// Reassign unaccepted round-robin consult offers every 15s
if (env.NODE_ENV !== 'test') {
  setInterval(() => {
    reassignExpiredConsultOffers().catch((err) => {
      console.error('Consult reassignment sweeper error:', err);
    });
  }, 15_000);
}

server.listen(env.PORT, () => {
  console.log(`Vadodara Buyback API listening on http://localhost:${env.PORT}${env.API_PREFIX}`);
});
