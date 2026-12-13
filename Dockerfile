FROM node:22-bookworm-slim AS web
WORKDIR /build
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
ENV NEXT_TELEMETRY_DISABLED=1 INTERNAL_API_ORIGIN=http://127.0.0.1:8000 NEXT_PUBLIC_API_URL=""
RUN npm run build

FROM python:3.12-slim-bookworm
COPY --from=web /usr/local/bin/node /usr/local/bin/node
WORKDIR /app/backend
COPY backend/requirements.lock.txt ./
RUN pip install --no-cache-dir -r requirements.lock.txt && useradd --system --uid 10001 --create-home growthpilot
COPY backend/ ./
COPY --from=web --chown=growthpilot /build/.next/standalone /app/web
COPY --from=web --chown=growthpilot /build/.next/static /app/web/.next/static
COPY --from=web --chown=growthpilot /build/public /app/web/public
COPY deploy/start.sh /app/start.sh
RUN chmod +x /app/start.sh && mkdir -p /app/data && chown growthpilot /app/data
ENV PYTHONUNBUFFERED=1 DATABASE_URL=sqlite:////app/data/growthpilot.db LLM_PROVIDER=template NEXT_TELEMETRY_DISABLED=1
USER growthpilot
EXPOSE 10000
CMD ["bash", "/app/start.sh"]
