FROM node:26-slim
WORKDIR /app
COPY . .
ENV PORT=3000
EXPOSE 3000
# La base de datos vive en /app/data: montá un volumen persistente ahí.
VOLUME ["/app/data"]
CMD ["node", "server.mjs"]
