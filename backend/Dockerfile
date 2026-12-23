FROM node:24-alpine

WORKDIR /app

COPY shared ./shared
COPY backend/package*.json ./backend/
RUN cd backend && npm ci --omit=dev

COPY backend ./backend
COPY docs ./docs

ENV PORT=4000
ENV HOST=0.0.0.0
ENV HP_DB_PATH=/data/heritagepulse.sqlite

VOLUME ["/data"]
EXPOSE 4000

WORKDIR /app/backend
CMD ["node", "src/server.js"]
