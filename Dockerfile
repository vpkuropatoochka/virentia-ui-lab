FROM node:24.21.0-bookworm-slim@sha256:d6aa754f16b3197301076f047b5def2f02ea1dbbc2ca920407d46d7ec7f87b20 AS app
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
CMD ["./node_modules/.bin/vite","preview","--host","0.0.0.0","--port","4173","--strictPort"]

FROM app AS runner
RUN apt-get update && apt-get install -y --no-install-recommends python3-matplotlib && rm -rf /var/lib/apt/lists/*
RUN npx playwright install --with-deps chromium --only-shell
CMD ["sh","-ec","node experiment/run.mjs && python3 experiment/figures.py \"$OUT\""]
