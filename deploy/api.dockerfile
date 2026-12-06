FROM node:24-slim
ENV CI=true
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter @feedback-board/api...
COPY apps/api apps/api
RUN pnpm --filter @feedback-board/api build
ENV NODE_ENV=production
WORKDIR /app/apps/api
CMD ["node", "dist/scripts/serve.js"]
