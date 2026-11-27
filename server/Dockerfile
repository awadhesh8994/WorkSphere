FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --omit=dev --workspace server --include-workspace-root=false

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY server ./server
WORKDIR /app/server
RUN mkdir -p /data/uploads && chown -R node:node /data /app
USER node
EXPOSE 10000
CMD ["node", "src/server.js"]
