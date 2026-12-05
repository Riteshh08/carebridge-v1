import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma } from './config/prisma.js';

const app = createApp({ prisma });

const server = app.listen(env.PORT, () => {
  logger.info(
    { port: env.PORT, apiPrefix: env.API_PREFIX, docs: `http://localhost:${env.PORT}/api/docs` },
    'CareBridge backend server started'
  );
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Shutting down CareBridge backend...');
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
