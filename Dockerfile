# Stage 1: Build React Merchant Dashboard
FROM node:22-alpine AS dashboard-builder
WORKDIR /app/dashboard
COPY dashboard/package*.json ./
RUN npm ci
COPY dashboard/ ./
RUN npm run build

# Stage 2: Production Server (Express + Widget + Built Dashboard)
FROM node:22-alpine AS runner
WORKDIR /app/server
ENV NODE_ENV=production

COPY server/package*.json ./
RUN npm ci --omit=dev

COPY server/ ./
COPY --from=dashboard-builder /app/dashboard/dist /app/dashboard/dist

USER node
EXPOSE 4000
CMD ["node", "index.js"]
