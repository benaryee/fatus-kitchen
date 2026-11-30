FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
COPY apps/storefront/package.json apps/storefront/package.json
COPY packages/domain/package.json packages/domain/package.json
RUN npm install
FROM deps AS build
COPY . .
ARG NEXT_PUBLIC_API_BASE_URL
ARG NEXT_PUBLIC_POTATO_GREENS_AVAILABLE=false
ARG NEXT_PUBLIC_APP_ENVIRONMENT=production
ARG NEXT_PUBLIC_CANONICAL_URL=https://fatukitchens.com
ARG NEXT_PUBLIC_CARD_GATEWAYS_ENABLED=false
ARG NEXT_PUBLIC_PREVIEW_DEMO_PAYMENT_ENABLED=false
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL NEXT_PUBLIC_POTATO_GREENS_AVAILABLE=$NEXT_PUBLIC_POTATO_GREENS_AVAILABLE NEXT_PUBLIC_APP_ENVIRONMENT=$NEXT_PUBLIC_APP_ENVIRONMENT NEXT_PUBLIC_CANONICAL_URL=$NEXT_PUBLIC_CANONICAL_URL NEXT_PUBLIC_CARD_GATEWAYS_ENABLED=$NEXT_PUBLIC_CARD_GATEWAYS_ENABLED NEXT_PUBLIC_PREVIEW_DEMO_PAYMENT_ENABLED=$NEXT_PUBLIC_PREVIEW_DEMO_PAYMENT_ENABLED
RUN npm run catalog:sync && npm run build -w @fatu/domain && npm run build -w @fatu/storefront
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build /app/apps/storefront/.next/standalone ./
COPY --from=build /app/apps/storefront/.next/static ./apps/storefront/.next/static
COPY --from=build /app/apps/storefront/public ./apps/storefront/public
EXPOSE 3000
CMD ["node","apps/storefront/server.js"]
