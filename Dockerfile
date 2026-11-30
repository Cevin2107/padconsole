FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY . .
RUN npm ci --include=dev && npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080 PARTY_ARENA_BEHIND_WORKER=1
COPY --from=build /app /app
USER node
EXPOSE 8080
CMD ["npm", "start"]
