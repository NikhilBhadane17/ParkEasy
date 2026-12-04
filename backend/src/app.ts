import express, { Express, Request, Response } from 'express';
import { ParkEaseDatabase } from './config/database.ts';
import { config } from './config/env.ts';
import { MongoDatabase } from './config/mongoDatabase.ts';
import { seedDatabaseIfEmpty } from './config/seed.ts';
import { AuthController } from './controllers/authController.ts';
import { CustomerController } from './controllers/customerController.ts';
import {
  AdminController,
  ProviderController,
  SupportController,
} from './controllers/operationsController.ts';
import { WorkerJobs } from './jobs/workerJobs.ts';
import { createAuthenticateMiddleware } from './middlewares/auth.ts';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.ts';
import { requestIdAndLogger } from './middlewares/requestContext.ts';
import { sanitizeInputs, securityHeaders, strictCors } from './middlewares/security.ts';
import { BookingRepository } from './repositories/bookingRepository.ts';
import {
  IBookingRepository,
  IDatabase,
  IProviderListingRepository,
  ISupportAuditRepository,
  IUserRepository,
} from './repositories/interfaces.ts';
import {
  MongoBookingRepository,
  MongoProviderListingRepository,
  MongoSupportAuditRepository,
  MongoUserRepository,
} from './repositories/mongoRepositories.ts';
import { ProviderListingRepository } from './repositories/providerRepository.ts';
import { SupportAuditRepository } from './repositories/supportRepository.ts';
import { UserRepository } from './repositories/userRepository.ts';
import { createApiRouter } from './routes/index.ts';
import { AdminService } from './services/adminService.ts';
import { AuthService } from './services/authService.ts';
import { BookingService } from './services/bookingService.ts';
import { PaymentService } from './services/paymentService.ts';
import { ProviderService } from './services/providerService.ts';
import { SearchService } from './services/searchService.ts';
import { SupportService } from './services/supportService.ts';
import { UserService } from './services/userService.ts';

export interface AppContext {
  app: Express;
  db: IDatabase;
  workerJobs: WorkerJobs;
}

function buildAppFromStore(params: {
  db: IDatabase;
  userRepo: IUserRepository;
  providerRepo: IProviderListingRepository;
  bookingRepo: IBookingRepository;
  supportRepo: ISupportAuditRepository;
  resetDemoFn: () => Promise<void>;
}): AppContext {
  const { db, userRepo, providerRepo, bookingRepo, supportRepo, resetDemoFn } = params;

  const authService = new AuthService(db, userRepo, providerRepo, supportRepo);
  const userService = new UserService(userRepo, providerRepo, bookingRepo);
  const providerService = new ProviderService(db, providerRepo, bookingRepo, supportRepo);
  const searchService = new SearchService(db, providerRepo, bookingRepo, supportRepo);
  const bookingService = new BookingService(db, bookingRepo, providerRepo, supportRepo);
  const paymentService = new PaymentService(db, bookingRepo, providerRepo, supportRepo);
  const supportService = new SupportService(supportRepo);
  const adminService = new AdminService(db, userRepo, providerRepo, bookingRepo, supportRepo);
  const workerJobs = new WorkerJobs(db, bookingRepo, supportRepo);

  const app = express();
  app.disable('x-powered-by');
  app.use(requestIdAndLogger);
  app.use(securityHeaders);
  app.use(strictCors);
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as Request).rawBody = buf.toString('utf8');
      },
    })
  );
  app.use(sanitizeInputs);

  const apiRouter = createApiRouter({
    auth: new AuthController(authService),
    customer: new CustomerController(userService, searchService, bookingService, paymentService),
    provider: new ProviderController(providerService),
    support: new SupportController(supportService),
    admin: new AdminController(adminService),
    authenticate: createAuthenticateMiddleware(userRepo),
    healthCheck: (_req: Request, res: Response) => {
      res.status(200).json({
        success: true,
        data: {
          status: 'ok',
          service: 'parkease-api',
          storageDriver: db.driver,
          timestamp: new Date().toISOString(),
        },
      });
    },
  });

  app.use('/api/v1', apiRouter);

  if (config.nodeEnv !== 'production') {
    app.post('/api/v1/dev/reset', async (_req: Request, res: Response, next) => {
      try {
        await resetDemoFn();
        res.status(200).json({ success: true, data: { message: 'Demo marketplace data reset.' } });
      } catch (err) {
        next(err);
      }
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, db, workerJobs };
}

export function createApp(options?: { sqlitePath?: string; seed?: boolean }): AppContext {
  const db = new ParkEaseDatabase(options?.sqlitePath);
  if (options?.seed !== false) {
    seedDatabaseIfEmpty(db);
  }
  return buildAppFromStore({
    db,
    userRepo: new UserRepository(db),
    providerRepo: new ProviderListingRepository(db),
    bookingRepo: new BookingRepository(db),
    supportRepo: new SupportAuditRepository(db),
    resetDemoFn: async () => seedDatabaseIfEmpty(db, true),
  });
}

export async function createAppAsync(options?: {
  driver?: 'sqlite' | 'mongodb';
  sqlitePath?: string;
  mongodbUri?: string;
  seed?: boolean;
}): Promise<AppContext> {
  const driver = options?.driver ?? config.storageDriver;
  if (driver === 'mongodb') {
    const db = await MongoDatabase.connect(options?.mongodbUri ?? config.mongodbUri);
    return buildAppFromStore({
      db,
      userRepo: new MongoUserRepository(db),
      providerRepo: new MongoProviderListingRepository(db),
      bookingRepo: new MongoBookingRepository(db),
      supportRepo: new MongoSupportAuditRepository(db),
      resetDemoFn: async () => db.seedIfEmpty(true),
    });
  }

  return createApp({ sqlitePath: options?.sqlitePath, seed: options?.seed });
}
