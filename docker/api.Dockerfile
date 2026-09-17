FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/api/prisma apps/api/prisma
RUN npm ci --no-audit --no-fund
COPY apps/api apps/api
RUN npm run build -w apps/api && mkdir -p backups apps/api/backups && chown node:node backups apps/api/backups
ENV NODE_ENV=production
USER node
EXPOSE 4000
CMD ["node", "apps/api/dist/src/server.js"]
