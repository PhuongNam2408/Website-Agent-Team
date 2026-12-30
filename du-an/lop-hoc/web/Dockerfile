# Chạy được trên chip ARM64 của Raspberry Pi. Build bằng GitHub Actions, không build trên Pi.
FROM node:22-alpine
WORKDIR /app
COPY --chown=node:node may-chu.mjs ./
COPY --chown=node:node public ./public
RUN mkdir /du-lieu && chown node:node /du-lieu
USER node
ENV PORT=3000 THU_MUC_DU_LIEU=/du-lieu
VOLUME /du-lieu
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/suc-khoe || exit 1
CMD ["node", "may-chu.mjs"]
