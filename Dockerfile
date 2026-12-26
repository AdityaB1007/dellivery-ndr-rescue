FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi
COPY lib ./lib
COPY scripts/worker.mjs ./scripts/worker.mjs
USER node
CMD ["node", "scripts/worker.mjs"]
