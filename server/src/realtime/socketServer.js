import { Server } from "socket.io";
import cookie from "cookie";
import { env } from "../config/env.js";
import { verifyAccessToken, ACCESS_COOKIE } from "../middleware/authenticate.js";
import { Membership, User } from "../models/index.js";
import { canReadProject } from "../modules/projects/project.access.js";
import { logger } from "../utils/logger.js";

let io = null;
export const rooms = {
  user: (id) => `user:${id}`,
  org: (id) => `org:${id}`,
  project: (id) => `project:${id}`,
};

export function initSocketServer(httpServer) {
  io = new Server(httpServer, { cors: { origin: env.CLIENT_URL, credentials: true } });

  // Same trusted session mechanism as HTTP: the HttpOnly access cookie.
  io.use(async (socket, next) => {
    try {
      const token = cookie.parse(socket.handshake.headers.cookie || "")[ACCESS_COOKIE];
      const payload = token && verifyAccessToken(token);
      if (!payload) return next(new Error("unauthorized"));
      const user = await User.findById(payload.sub).select("_id name");
      if (!user) return next(new Error("unauthorized"));
      socket.data.userId = String(user._id);
      next();
    } catch (err) { next(err); }
  });

  io.on("connection", async (socket) => {
    const userId = socket.data.userId;
    socket.join(rooms.user(userId));
    // Join only organization rooms where the user holds an ACTIVE membership.
    const memberships = await Membership.find({ userId, status: "ACTIVE" }).select("organizationId");
    for (const m of memberships) socket.join(rooms.org(m.organizationId));

    // Project rooms are joined on demand, after the server re-checks access.
    socket.on("project:join", async ({ organizationId, projectId } = {}, ack) => {
      try {
        const allowed = await canReadProject({ userId, organizationId, projectId });
        if (!allowed) return ack?.({ ok: false });
        socket.join(rooms.project(projectId));
        ack?.({ ok: true });
      } catch { ack?.({ ok: false }); }
    });
    socket.on("project:leave", ({ projectId } = {}) => projectId && socket.leave(rooms.project(projectId)));
  });
  logger.info("Socket.IO ready");
  return io;
}

const safeEmit = (room, event, payload) => io?.to(room).emit(event, payload);
export const emitToUser = (userId, event, payload) => safeEmit(rooms.user(userId), event, payload);
export const emitToOrg = (orgId, event, payload) => safeEmit(rooms.org(orgId), event, payload);
export const emitToProject = (projectId, event, payload) => safeEmit(rooms.project(projectId), event, payload);
export const closeSocketServer = () => io?.close();
