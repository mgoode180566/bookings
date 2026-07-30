import 'dotenv/config';
import app from './app';
import { getHost, getPort } from './config';

const host = getHost();
const port = getPort();

const startServer = (currentPort: number, attemptsLeft = 5) => {
  const server = app.listen(currentPort, host, () => {
    console.log(`Bookings backend running on http://${host}:${currentPort}`);
  });

  server.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE' && attemptsLeft > 0) {
      console.warn(`Port ${currentPort} is busy, trying ${currentPort + 1}`);
      server.close();
      startServer(currentPort + 1, attemptsLeft - 1);
      return;
    }

    console.error(error);
    process.exit(1);
  });
};

startServer(port);