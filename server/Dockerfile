FROM node:24-alpine
RUN apk add --no-cache openssl
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json prisma.config.ts ./
COPY prisma ./prisma
COPY src ./src
RUN ./node_modules/.bin/prisma generate
RUN npm run build
EXPOSE 3001
# Migraties en seed draaien bij elke start; de seed is idempotent (upsert).
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && ./node_modules/.bin/prisma db seed && ./node_modules/.bin/tsx src/index.ts"]
