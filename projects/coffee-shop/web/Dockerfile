# Runs on the Raspberry Pi's ARM64 chip. Build it in GitHub Actions, not on the Pi.
FROM node:22-alpine
WORKDIR /app
COPY server.mjs ./
COPY public ./public
# A new named volume copies this directory's owner, so the non-root user can write bookings.
RUN mkdir /data && chown node:node /data && chmod 700 /data
USER node
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "server.mjs"]
