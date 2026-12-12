FROM node:22-alpine AS build
WORKDIR /app
COPY demo-application/package.json demo-application/package-lock.json ./
RUN npm ci
COPY demo-application/ ./
RUN npm run build

FROM nginx:1.27-alpine
COPY edge/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
