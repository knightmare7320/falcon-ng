FROM node:bookworm AS build
RUN mkdir /app && chown node:node /app
USER node
WORKDIR /app
# Install exactly what package-lock.json says (fails if it disagrees with package.json)
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci
COPY --chown=node:node . .
EXPOSE 5173
CMD npm run dev
