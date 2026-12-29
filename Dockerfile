# Node 26 (26.13.0 — the node:26-alpine digest on 2026-10-30), pinned by
# digest so a re-tagged upstream image cannot change what ships. Keep in step
# with `node-version` in .github/workflows and the repo-root .nvmrc — CI and
# local development must build and test on the version the containers run.
FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33

WORKDIR /app

# Mirror the repo layout (backend/ next to shared/) so the backend's relative
# imports into the framework-agnostic workflow modules — e.g.
# `../../../shared/workflows/compileDefinition.js` from backend/src/controllers —
# resolve identically in the container as they do locally. Flattening backend/src
# to /app/src would shift those paths by one level → ERR_MODULE_NOT_FOUND on
# startup, and the container would never bind PORT (Cloud Run health check fails).

# Install backend deps at /app (not /app/backend) so node_modules sits at
# /app/node_modules — reachable by Node's upward resolution from BOTH
# /app/backend/src/* and /app/shared/* (the shared modules import `xstate`).
# npm ci installs exactly backend/package-lock.json and fails if it disagrees with
# package.json. --ignore-scripts: the only install scripts in the tree are
# @firebase/util (postinstall config file), protobufjs (version check) and
# fsevents (macOS only); none is needed at runtime. sharp ships prebuilt
# @img/sharp-linuxmusl-* binaries as optional dependencies and has no install
# script (#470).
COPY backend/package*.json ./
RUN npm ci --omit=dev --ignore-scripts

COPY backend/src ./backend/src
COPY backend/uploads ./backend/uploads
COPY shared ./shared

EXPOSE 8080

CMD ["node", "backend/src/server.js"]
