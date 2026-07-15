FROM node:22-alpine AS builder
WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY package.json package-lock.json* ./
COPY tsconfig.json nest-cli.json ./
COPY libs ./libs
COPY services/cash-register ./services/cash-register
RUN npm ci
RUN npx nest build cash-register

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache python3 make g++
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist/services/cash-register ./dist/services/cash-register
EXPOSE 4000
CMD ["node", "dist/services/cash-register/main.js"]
