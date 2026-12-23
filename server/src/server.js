import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase, sanitizeDatabaseError } from './config/database.js';
import { env } from './config/env.js';
import { createMongoSessionStore } from './config/session.js';
import { StudentEnrollment } from './modules/students/studentEnrollment.model.js';
import { Attendance } from './modules/attendance/attendance.model.js';
import { FeeRecord } from './modules/fees/feeRecord.model.js';
import { FeePayment } from './modules/fees/feePayment.model.js';
import { FeeReceiptCounter } from './modules/fees/feeReceiptCounter.model.js';

let server;
let isShuttingDown = false;

async function startServer() {
  if (!env.MONGODB_URI) {
    console.error('Startup failed: MONGODB_URI is required to start the server.');
    process.exit(1);
  }

  try {
    await connectDatabase(env.MONGODB_URI);
    await StudentEnrollment.createIndexes();
    await Attendance.createIndexes();
    await FeeRecord.createIndexes();
    await FeePayment.createIndexes();
    await FeeReceiptCounter.createIndexes();
    console.log('MongoDB connection established.');
    const sessionStore = createMongoSessionStore();
    const app = createApp({ sessionStore });
    server = app.listen(env.PORT, '0.0.0.0', () => {
      console.log(`Server listening on 0.0.0.0:${env.PORT} (${env.NODE_ENV})`);
    });
  } catch (error) {
    console.error(sanitizeDatabaseError(error));
    process.exit(1);
  }
}

async function shutdown(signal) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  console.log(`Received ${signal}. Shutting down gracefully...`);

  try {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((err) => {
          if (err) {
            reject(err);
            return;
          }
          resolve();
        });
      });
    }
    await disconnectDatabase();
    process.exit(0);
  } catch (error) {
    console.error('Error during server shutdown:', sanitizeDatabaseError(error));
    process.exit(1);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();
