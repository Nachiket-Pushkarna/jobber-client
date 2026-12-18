# syntax=docker/dockerfile:1
FROM --platform=$BUILDPLATFORM node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc,required=true \
    npm ci --no-audit --no-fund

COPY . .

ARG VITE_BASE_ENDPOINT
ARG VITE_CLIENT_ENDPOINT
ARG VITE_STRIPE_KEY
RUN : "${VITE_BASE_ENDPOINT:?Set the public API origin}" "${VITE_CLIENT_ENDPOINT:?Set the public frontend origin}" \
    && case "$VITE_STRIPE_KEY" in \
         pk_test_*|pk_live_*) npm run build ;; \
         *) echo "VITE_STRIPE_KEY must be a Stripe publishable key" >&2; exit 1 ;; \
       esac

FROM nginx:stable-alpine@sha256:8eb04fe3b385090e9aa02961f77398ad09b6bf33ab07f6669a5bb7acce22c0d3
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/
