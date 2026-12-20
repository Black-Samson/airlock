# The watcher (see watcher/README in the main README). Railway and most hosts build this file by themselves.
FROM node:22-slim
WORKDIR /app/watcher
COPY watcher/package.json watcher/package-lock.json ./
RUN npm ci --omit=dev
# The watcher shares two small files with the web app.
COPY web/package.json /app/web/package.json
COPY web/src/format.ts web/src/path.ts /app/web/src/
COPY watcher/tsconfig.json ./
COPY watcher/src ./src
# Its memory: mount a volume here, or the keeper account and alert sign-ups are lost on every deploy.
ENV STATE_DIR=/data
RUN mkdir -p /data
CMD ["node", "--import", "tsx", "src/index.ts"]
