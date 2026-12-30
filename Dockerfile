FROM node:22-alpine
WORKDIR /app
COPY service.js rooms-template.json ./
ENV PORT=8080 DATA_DIR=/data
EXPOSE 8080
CMD ["node","service.js"]
