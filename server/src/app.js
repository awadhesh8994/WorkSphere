import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import { env } from "./config/env.js";
import { requestId } from "./middleware/requestId.js";
import { csrfGuard, apiLimiter } from "./middleware/security.js";
import { authenticate } from "./middleware/authenticate.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { smtpConfigured } from "./jobs/email.js";
import authRoutes from "./modules/auth/auth.routes.js";
import organizationRoutes, { invitationRouter } from "./modules/organizations/organization.routes.js";
import workspaceRoutes from "./modules/workspaces/workspace.routes.js";
import projectRoutes from "./modules/projects/project.routes.js";
import taskRoutes from "./modules/tasks/task.routes.js";
import commentRoutes from "./modules/comments/comment.routes.js";
import attachmentRoutes, { fileRouter } from "./modules/attachments/attachment.routes.js";
import notificationRoutes from "./modules/notifications/notification.routes.js";
import billingRoutes, { webhookRouter } from "./modules/billing/billing.routes.js";
import analyticsRoutes from "./modules/analytics/analytics.routes.js";
import auditRoutes from "./modules/audit/audit.routes.js";
import searchRoutes from "./modules/search/search.routes.js";
import devRoutes from "./modules/dev/dev.routes.js";

const app = express();
if (env.isProd) app.set("trust proxy", 1);

app.use(requestId);
app.use(helmet({ crossOriginResourcePolicy: { policy: "same-site" } }));
app.use(cors({ origin: env.CLIENT_URL, credentials: true }));
app.use(cookieParser());

const api = express.Router();

// Routes that need the raw request body are mounted BEFORE the JSON parser.
api.use("/billing/webhooks", webhookRouter);
api.use("/files", fileRouter);

api.use(express.json({ limit: "1mb" }));
api.use(apiLimiter);
api.use(csrfGuard);

api.get("/health", (_req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    success: dbReady, message: dbReady ? "WorkSphere API is running" : "Database unavailable",
    data: { database: dbReady ? "up" : "down", devMailbox: !env.isProd && !smtpConfigured, paymentSimulator: !env.isProd },
    timestamp: new Date().toISOString(),
  });
});

api.use("/auth", authRoutes);
api.use("/invitations", invitationRouter);
api.use("/organizations", authenticate, organizationRoutes);
api.use("/notifications", notificationRoutes);
api.use("/dev", devRoutes);
for (const r of [workspaceRoutes, projectRoutes, taskRoutes, commentRoutes, attachmentRoutes, billingRoutes, analyticsRoutes, auditRoutes, searchRoutes]) api.use(r);

app.use("/api/v1", api);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
