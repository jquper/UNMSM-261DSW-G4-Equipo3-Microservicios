FROM node:22-alpine AS builder
WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY package.json package-lock.json* ./
COPY tsconfig.json nest-cli.json ./
COPY libs ./libs
COPY services/medical-records ./services/medical-records
RUN npm ci
RUN npx nest build medical-records

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache python3 make g++
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist/services/medical-records ./dist/services/medical-records
EXPOSE 4000
CMD ["node", "dist/services/medical-records/main.js"]
