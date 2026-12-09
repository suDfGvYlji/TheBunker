FROM node:22-bookworm-slim
WORKDIR /app
RUN npm install --global pnpm@10.11.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig*.json ./
COPY packages/shared ./packages/shared
COPY apps/web ./apps/web
RUN pnpm --filter @bunker/web... install --frozen-lockfile

ARG NEXT_PUBLIC_GAME_SERVER_URL=http://localhost:4000
ENV NEXT_PUBLIC_GAME_SERVER_URL=$NEXT_PUBLIC_GAME_SERVER_URL NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @bunker/web build

ENV NODE_ENV=production PORT=3000
WORKDIR /app/apps/web
RUN chown -R node:node .next
USER node
EXPOSE 3000
CMD ["pnpm", "start", "--hostname", "0.0.0.0"]
