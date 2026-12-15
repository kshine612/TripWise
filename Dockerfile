FROM node:22-slim AS web
WORKDIR /app
COPY backend/src backend/src
COPY frontend/package*.json frontend/
RUN cd frontend && npm ci
COPY frontend frontend
RUN cd frontend && npm run build

FROM node:22-slim
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci
COPY backend ./
COPY --from=web /app/frontend/dist ../frontend/dist
EXPOSE 4000
CMD ["sh", "-c", "npm run db:setup && npm start"]
