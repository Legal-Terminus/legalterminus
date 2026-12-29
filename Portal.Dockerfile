# syntax=docker/dockerfile:1
# Build stage
# Node 26 (26.13.0 — the node:26-alpine digest on 2026-10-30), pinned by
# digest so a re-tagged upstream image cannot change what ships. Keep in step
# with `node-version` in .github/workflows and the repo-root .nvmrc — CI and
# local development must build and test on the version the containers run.
FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS builder

# Build under /app/Portal (NOT /app) and place the repo-root `shared/` dir as a
# sibling at /app/shared. The Portal imports the framework-agnostic workflow
# modules via the `@shared/*` alias, which resolves to `../shared` in both
# tsconfig.app.json and vite.config.ts. Flattening Portal/src to /app would shift
# that `../shared` by one level and `shared/` wouldn't be in the image at all →
# "Cannot find module '@shared/workflows/*'" during the in-container build.
WORKDIR /app/Portal

# Copy Portal dependencies
COPY Portal/package*.json ./

# Install dependencies
RUN npm ci

# Copy the shared workflow modules (resolved as ../shared from Portal/).
COPY shared /app/shared

# Copy Portal source and config files
COPY Portal/src ./src
COPY Portal/public ./public
COPY Portal/index.html ./
COPY Portal/vite.config.ts ./
COPY Portal/tsconfig.json ./
COPY Portal/tsconfig.app.json ./
COPY Portal/tsconfig.node.json ./
COPY Portal/postcss.config.js ./

# Build Portal with build args
ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_PROJECT_ID
ARG VITE_FIREBASE_STORAGE_BUCKET
ARG VITE_FIREBASE_MESSAGING_SENDER_ID
ARG VITE_FIREBASE_APP_ID
ARG VITE_API_BASE_URL
ARG VITE_PORTAL_STANDALONE
ARG VITE_FIRESTORE_DATABASE_ID

ENV VITE_FIREBASE_API_KEY=$VITE_FIREBASE_API_KEY
ENV VITE_FIREBASE_AUTH_DOMAIN=$VITE_FIREBASE_AUTH_DOMAIN
ENV VITE_FIREBASE_PROJECT_ID=$VITE_FIREBASE_PROJECT_ID
ENV VITE_FIREBASE_STORAGE_BUCKET=$VITE_FIREBASE_STORAGE_BUCKET
ENV VITE_FIREBASE_MESSAGING_SENDER_ID=$VITE_FIREBASE_MESSAGING_SENDER_ID
ENV VITE_FIREBASE_APP_ID=$VITE_FIREBASE_APP_ID
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_PORTAL_STANDALONE=$VITE_PORTAL_STANDALONE
ENV VITE_FIRESTORE_DATABASE_ID=$VITE_FIRESTORE_DATABASE_ID
ENV NODE_ENV=production

RUN echo "Building Portal with Vite..." && echo "VITE_PORTAL_STANDALONE=$VITE_PORTAL_STANDALONE" && npm run build && echo "✅ Build completed" && ls -la dist/

# Runtime stage
FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33

WORKDIR /app

# Runtime dependencies of server.js (express, compression) come from the committed
# manifest and lockfile in Portal/server/, so every build installs exactly the
# reviewed versions with integrity checks. npm ci fails if the two disagree;
# --ignore-scripts because none of these packages needs an install script (#470).
COPY Portal/server/package.json Portal/server/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

# Copy built Portal from builder (build now runs in /app/Portal)
COPY --from=builder /app/Portal/dist ./dist
COPY Portal/server.js ./server.js

EXPOSE 8080

CMD ["node", "server.js"]
