# syntax=docker/dockerfile:1.7
# Imagen local de DoctorIA (servidor + cliente). Contexto de build: raíz del repo.
# Vive fuera de app/ porque Wasp anexa app/Dockerfile al Dockerfile que genera.

FROM node:24-bookworm-slim AS builder
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV WASP_TELEMETRY_DISABLE=1
RUN npm install -g @wasp.sh/wasp-cli@0.25
WORKDIR /app
COPY app/ ./
RUN wasp install && wasp build
WORKDIR /app/.wasp/out/server
RUN npm install \
  && npx prisma generate --schema=../db/schema.prisma \
  && npm run bundle


FROM builder AS client-build
ARG REACT_APP_API_URL=http://localhost:3001
WORKDIR /app
RUN REACT_APP_API_URL="$REACT_APP_API_URL" npx vite build


FROM builder AS server
ENV NODE_ENV=production
WORKDIR /app/.wasp/out/server
EXPOSE 3001
CMD ["sh", "-c", "npm run db-migrate-prod && if [ \"$RUN_SYNTHETIC_SEED\" = \"true\" ]; then WASP_DB_SEED_NAME=seedSyntheticClinicalData node --enable-source-maps -r dotenv/config bundle/dbSeed.js || echo '[docker] seed sintético falló; se continúa'; fi && exec node --enable-source-maps -r dotenv/config bundle/server.js"]


FROM nginx:1.27-alpine AS client
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=client-build /app/.wasp/out/web-app/build /usr/share/nginx/html
EXPOSE 80
