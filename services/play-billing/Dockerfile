FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app/services/play-billing
COPY services/play-billing/package*.json ./
RUN npm ci --omit=dev
COPY services/play-billing/ledger.cjs services/play-billing/server.cjs ./
COPY assets/_script/ShopCatalog.js /app/assets/_script/ShopCatalog.js
USER node
CMD ["node", "server.cjs"]
