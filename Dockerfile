FROM node:26-slim
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
ENV PORT=3000
EXPOSE 3000
# La base de datos vive en /app/data: montá un volumen persistente ahí.
VOLUME ["/app/data"]
CMD ["node", "server.mjs"]
