FROM node:22-alpine AS builder
WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY package.json package-lock.json* ./
COPY tsconfig.json nest-cli.json ./
COPY libs ./libs
COPY services/prescriptions ./services/prescriptions
RUN npm ci
RUN npx nest build prescriptions

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache python3 make g++
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist/services/prescriptions ./dist/services/prescriptions
EXPOSE 4000
CMD ["node", "dist/services/prescriptions/main.js"]
