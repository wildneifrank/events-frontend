# ---- build: compiles the SPA with Vite ----
FROM node:22-alpine AS build
WORKDIR /app
ENV NPM_CONFIG_FETCH_RETRIES=5 NPM_CONFIG_FETCH_TIMEOUT=120000
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json ./
COPY public ./public
COPY src ./src
# Relative URL: the API is reached through this same nginx, whatever host/port serves the page.
ARG VITE_API_URL=/api
ARG VITE_USE_MOCKS=false
ENV VITE_API_URL=$VITE_API_URL \
    VITE_USE_MOCKS=$VITE_USE_MOCKS
RUN npm run build

# ---- runtime: nginx serves the build and proxies /api and /storage ----
FROM nginx:1.29-alpine
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    AUTH_SERVICE_URL=http://auth-service:3001 \
    CATALOG_SERVICE_URL=http://catalog-service:3002 \
    SALES_SERVICE_URL=http://sales-service:3003 \
    STORAGE_URL=http://minio:9000 \
    STORAGE_HOST=minio:9000
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1/healthz || exit 1
