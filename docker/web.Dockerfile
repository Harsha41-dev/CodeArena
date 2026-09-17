FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/api/prisma apps/api/prisma
RUN npm ci --no-audit --no-fund
COPY apps/web apps/web
ARG VITE_API_URL=http://localhost:4000/api/v1
RUN npm run build -w apps/web

FROM nginx:alpine
COPY docker/web.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 5173
