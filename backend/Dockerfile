FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci --no-fund --no-audit
COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN ./node_modules/.bin/prisma generate && npm run build && npm prune --omit=dev --no-audit --no-fund \
    && test -f dist/main.js && test -f node_modules/.prisma/client/index.js

FROM base
COPY --from=build /app/package*.json ./
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/prisma.config.ts ./
USER node
EXPOSE 3011
CMD ["sh","-c","./node_modules/.bin/prisma migrate deploy && exec node dist/main.js"]
