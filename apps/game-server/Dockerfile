FROM node:22-bookworm-slim AS workspace
WORKDIR /app
RUN npm install --global pnpm@10.11.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig*.json ./
COPY packages/shared ./packages/shared
COPY apps/game-server ./apps/game-server

FROM workspace AS build
RUN pnpm --filter @bunker/game-server... install --frozen-lockfile
RUN pnpm --filter @bunker/game-server build

FROM workspace AS dependencies
RUN pnpm --filter @bunker/game-server... install --prod --frozen-lockfile

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production PORT=4000 BUNKER_DATA_DIR=/app/data
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=dependencies /app/packages/shared ./packages/shared
COPY --from=dependencies /app/apps/game-server/package.json ./apps/game-server/package.json
COPY --from=dependencies /app/apps/game-server/node_modules ./apps/game-server/node_modules
COPY --from=build /app/apps/game-server/dist ./apps/game-server/dist
COPY data ./data
USER node
EXPOSE 4000
CMD ["node", "apps/game-server/dist/index.js"]
