# Frontend - multi-stage build

# ---- Stage 1: build the React app ----
FROM node:20-alpine AS build
WORKDIR /app

# Install packages first so this layer is cached
COPY package*.json ./
RUN npm install --no-audit --no-fund

# Copy the source code and create the production build (static files in /app/build)
COPY public ./public
COPY src ./src
# Skip the ESLint check during the build: the newer eslint-plugin-jest breaks react-scripts 5
# ("Environment key jest/globals is unknown"). Linting is not needed to build the site.
ENV DISABLE_ESLINT_PLUGIN=true
RUN npm run build

# ---- Stage 2: serve the build with Nginx ----
# Final image only has Nginx + the built files (no Node.js, no node_modules) so it is much smaller
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/build /usr/share/nginx/html

EXPOSE 3000
CMD ["nginx", "-g", "daemon off;"]
