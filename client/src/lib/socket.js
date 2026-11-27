import { io } from "socket.io-client";

let socket = null;

/** Connect once per signed-in session. The HttpOnly cookie authenticates the handshake. */
export function connectSocket() {
  if (socket) return socket;
  socket = io("/", { withCredentials: true, transports: ["websocket", "polling"], reconnectionDelayMax: 8000 });
  return socket;
}
export function disconnectSocket() { socket?.disconnect(); socket = null; }
export const getSocket = () => socket;

/** Ask the server for access to a project room (it re-checks permissions). */
export function joinProject(organizationId, projectId) {
  const s = connectSocket();
  const join = () => s.emit("project:join", { organizationId, projectId });
  if (s.connected) join(); else s.once("connect", join);
  s.on("connect", join); // re-join after reconnects
  return () => { s.off("connect", join); s.emit("project:leave", { projectId }); };
}
