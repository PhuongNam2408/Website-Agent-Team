# Runs on the Raspberry Pi's ARM64 chip. Build it in GitHub Actions, not on the Pi.
FROM node:22-alpine
WORKDIR /app
COPY --chown=node:node server.mjs ./
COPY --chown=node:node public ./public
RUN mkdir /data && chown node:node /data
USER node
ENV PORT=3000 DATA_DIR=/data
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "server.mjs"]
