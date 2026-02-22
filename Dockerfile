# Build stage: install dependencies
FROM node:18-alpine AS deps
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev

# Production stage
FROM node:18-alpine AS production
WORKDIR /app

# Copy installed node_modules from build stage
COPY --from=deps /app/node_modules ./node_modules

# Copy application source
COPY index.js webhook.js squareHelper.js driveHelper.js ./

ENV NODE_ENV=production

EXPOSE 3000

CMD ["node", "index.js"]
