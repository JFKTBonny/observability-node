FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src

ENV NODE_ENV=production
EXPOSE 8000
USER node

CMD ["node", "--require", "./src/tracing.js", "src/app.js"]
