FROM node:22-alpine AS builder
WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY package.json package-lock.json* ./
COPY tsconfig.json nest-cli.json ./
COPY libs ./libs
COPY services/tickets ./services/tickets
RUN npm ci
RUN npx nest build tickets

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache python3 make g++
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist/services/tickets ./dist/services/tickets
EXPOSE 4000
CMD ["node", "dist/services/tickets/main.js"]
