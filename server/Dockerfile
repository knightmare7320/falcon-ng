FROM node:23-bookworm
RUN apt-get update && apt-get upgrade -y

# ENV NODE_ENV production
RUN mkdir /app && chown node:node /app
WORKDIR /app
USER node
# Install exactly what package-lock.json says (fails if it disagrees with package.json)
COPY --chown=node:node src/package.json src/package-lock.json ./
RUN npm ci
COPY --chown=node:node src .
EXPOSE 8000
CMD npm start
