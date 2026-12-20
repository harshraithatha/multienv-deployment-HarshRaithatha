# MultiEnv Ticket Management - Docker Deployment

In this assignment I deployed a multi-environment ticket app on my local computer using Docker and Docker Compose.

The app has:

- **Backend Dev** - Flask app for the development environment (port 3001)
- **Backend Prod** - Flask app for the production environment (port 3002)
- **Frontend** - React app that shows the tickets from both environments (port 3000)
- **MongoDB** - database used by both backends (I added this, see Assumptions)

## Quick start

```
git clone https://github.com/harshraithatha/multienv-deployment-HarshRaithatha.git
cd multienv-deployment-HarshRaithatha
docker compose up --build -d
docker compose ps
```

Then open http://localhost:3000 in the browser.

## Access URLs and ports

| What | URL | Port |
|---|---|---|
| Frontend dashboard | http://localhost:3000 | 3000 |
| Development environment (frontend) | http://localhost:3000/dev | 3000 |
| Production environment (frontend) | http://localhost:3000/prod | 3000 |
| Backend dev - add/manage tickets | http://localhost:3001 | 3001 |
| Backend dev - API | http://localhost:3001/api/tickets | 3001 |
| Backend dev - health | http://localhost:3001/health | 3001 |
| Backend prod - add/manage tickets | http://localhost:3002 | 3002 |
| Backend prod - API | http://localhost:3002/api/tickets | 3002 |
| Backend prod - health | http://localhost:3002/health | 3002 |
| MongoDB | not exposed to my machine, only inside docker | 27017 |

I deployed locally so the IP is `localhost`. On another machine (for example EC2) it would be `http://<server-ip>:3000/dev` etc.

## 1. Infrastructure / environment setup

I used my local computer instead of EC2.

My environment:

- MacBook Pro, Apple M1 Pro chip, 16 GB RAM
- macOS 27.2
- Docker Desktop with Docker version 29.10.2 and Docker Compose v5.8.1
- Docker Desktop resources: 8 CPUs, about 8 GB memory

Since I did not use EC2 there are no security groups. Instead I set up the networking inside Docker (see below), and only the ports 3000, 3001 and 3002 are published on my machine.

### Network setup

I created 2 docker networks in docker-compose.yml:

- `frontend-net` - frontend, backend-dev, backend-prod
- `backend-net` - backend-dev, backend-prod, mongo

```mermaid
flowchart LR
    B[Browser]

    B -->|localhost:3000| F[Frontend<br/>Nginx]
    B -->|localhost:3001| D[Backend Dev<br/>Flask]
    B -->|localhost:3002| P[Backend Prod<br/>Gunicorn]

    subgraph FN["frontend-net"]
        F
    end

    F -->|/api/dev -> backend-dev:3001| D
    F -->|/api/prod -> backend-prod:3002| P

    subgraph BN["backend-net"]
        M[(MongoDB<br/>multienv_dev<br/>multienv_prod)]
    end

    D --> M
    P --> M
```

The backends are on both networks. The frontend is only on frontend-net, so it can talk to the backends but it cannot reach the database directly. I tested this in screenshot 8.

How the frontend gets the tickets: the React page calls `/api/dev/api/tickets` or `/api/prod/api/tickets` on the frontend itself (port 3000). Nginx in the frontend container forwards these to `backend-dev:3001` and `backend-prod:3002` using the container names. This way the frontend does not need to know the server IP, and the containers talk to each other over the docker network.

## 2. Docker configuration

### Project structure

```
MultienvApp/
├── docker-compose.yml
├── backend/
│   ├── dev/
│   │   ├── app.py
│   │   ├── requirements.txt
│   │   ├── Dockerfile
│   │   └── .env
│   └── prod/
│       ├── app.py
│       ├── requirements.txt
│       ├── Dockerfile
│       └── .env
├── frontend/
│   ├── src/
│   ├── public/
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
└── submission/
    ├── submission-info.txt
    └── screenshots/
```

### Backend dev Dockerfile

- `FROM python:3.12-slim` - small python image
- installs the packages from requirements.txt (I copy requirements.txt first so docker can cache this step)
- copies the code
- `EXPOSE 3001`
- `CMD ["python", "app.py"]` - runs Flask's own server with debug mode on, which is ok for development

### Backend prod Dockerfile

Same as dev but with some changes for production:

- runs with **gunicorn** (production server) with 2 workers instead of the Flask debug server. I added gunicorn to prod/requirements.txt
- debug mode is off
- runs as a normal user `appuser` instead of root
- `EXPOSE 3002`

### Frontend Dockerfile

I used a multi-stage build:

1. **Stage 1** (`node:20-alpine`) - runs `npm install` and `npm run build` to create the static files
2. **Stage 2** (`nginx:1.27-alpine`) - only copies the build folder and my nginx.conf

Because of this the final frontend image is only about 79 MB, as it does not have node or node_modules inside. Nginx listens on port 3000 and has `try_files ... /index.html` so that refreshing `/dev` or `/prod` does not give a 404.

### docker-compose.yml

- 4 services: mongo, backend-dev, backend-prod, frontend
- ports 3000, 3001, 3002 are mapped to my machine
- `env_file` loads the .env file for each backend
- a named volume `mongo-data` so the tickets are not lost when the containers are recreated
- healthchecks for all services: mongo uses `mongosh ping`, the backends call their `/health` endpoint, the frontend checks Nginx
- `depends_on` with `condition: service_healthy` so the start order is mongo -> backends -> frontend
- `restart: unless-stopped`
- log rotation for all containers (max 3 files of 10 MB)

### Environment variables

backend/dev/.env

```
APP_ENV=development
PORT=3001
FLASK_DEBUG=1
MONGO_URI=mongodb://mongo:27017/multienv_dev?serverSelectionTimeoutMS=5000
```

backend/prod/.env

```
APP_ENV=production
PORT=3002
FLASK_DEBUG=0
MONGO_URI=mongodb://mongo:27017/multienv_prod?serverSelectionTimeoutMS=5000
```

Dev and prod use the same MongoDB container but **different databases** (`multienv_dev` and `multienv_prod`), so the tickets are kept separate. `mongo` in the URI is the name of the database container.

### Code changes I made

- Added a `/health` endpoint to both backends. It pings MongoDB and returns `"database": "connected"`, or returns error 503 and writes an error in the log if the database cannot be reached. Docker uses it for the healthcheck.
- In `frontend/src/pages/Tickets.js` I changed the API URL from `http://localhost:3001` / `http://localhost:3002` to `/api/dev` and `/api/prod` (forwarded by Nginx). The old URLs only work when the browser is on the same machine. I also added a red error message on the page if a backend cannot be reached.

## 3. Deployment steps

**Step 1 - Install Docker**

I installed Docker Desktop for Mac from https://www.docker.com/products/docker-desktop/ and started it. Docker Compose comes with Docker Desktop. Check:

```
docker --version
docker compose version
```

**Step 2 - Get the code**

```
git clone https://github.com/harshraithatha/multienv-deployment-HarshRaithatha.git
cd multienv-deployment-HarshRaithatha
```

**Step 3 - Build and start**

```
docker compose up --build -d
```

The first time took a few minutes because it has to download the images and build the React app.

**Step 4 - Check all containers are healthy**

```
docker compose ps
```

All 4 containers should show `Up` and `(healthy)`.

**Step 5 - Add some tickets**

Open http://localhost:3001 and add a few tickets for dev, then open http://localhost:3002 and add tickets for prod. The "Complete" button marks a ticket as completed.

**Step 6 - Open the frontend**

Open http://localhost:3000, then click "Development Environment" and "Production Environment".

To stop everything:

```
docker compose down
```

(`docker compose down -v` also deletes the database volume, so all tickets are removed.)

## 4. Testing and verification

| Test | Command / URL | Expected result |
|---|---|---|
| Containers running | `docker compose ps` | 4 containers, all `(healthy)` |
| Backend dev health | `curl http://localhost:3001/health` | `"status": "ok", "database": "connected"` |
| Backend prod health | `curl http://localhost:3002/health` | same, with `"environment": "Production"` |
| Dev API | `curl http://localhost:3001/api/tickets` | dev tickets only |
| Prod API | `curl http://localhost:3002/api/tickets` | prod tickets only |
| Frontend | http://localhost:3000 | dashboard with 2 links |
| Frontend dev | http://localhost:3000/dev | dev tickets in Completed / Pending columns |
| Frontend prod | http://localhost:3000/prod | prod tickets in Completed / Pending columns |
| Frontend -> backend | `docker exec multienv-frontend wget -qO- http://backend-dev:3001/health` | ok (containers can reach each other by name) |
| Frontend -> mongo | `docker exec multienv-frontend wget -qO- -T 3 http://mongo:27017` | `bad address` - this is expected, the frontend is not on backend-net |
| Logs | `docker compose logs backend-dev backend-prod \| grep -E "POST\|tickets"` | requests for adding tickets and loading tickets |

## Troubleshooting

These are the problems I got during the deployment and how I fixed them.

**1. Frontend build failed: `Environment key "jest/globals" is unknown`**

The first `docker compose up --build` failed at the `npm run build` step:

```
[eslint] package.json » eslint-config-react-app/jest#overrides[0]:
    Environment key "jest/globals" is unknown
```

The reason is that npm installs a newer version of eslint-plugin-jest which does not work with react-scripts 5.0.1. ESLint is only a code checker and is not needed to build the app, so I added `ENV DISABLE_ESLINT_PLUGIN=true` before `npm run build` in the frontend Dockerfile. After that the build worked.

**2. backend-dev not starting: `mkdir /host_mnt/Users/.../Desktop: operation not permitted`**

At first I had a bind mount `./backend/dev:/app` for the dev backend, so code changes would reload without a rebuild. But my project is in the Desktop folder, and macOS does not allow Docker Desktop to access Desktop without extra permission, so the container failed to start and the other containers were skipped because they depend on it. I removed the bind mount, the code is already copied into the image anyway. (Another fix would be to give Docker Desktop access in System Settings > Privacy & Security > Files and Folders, or to move the project out of Desktop.)

**3. IMAGE column showing `sha256:...` instead of the image name**

After the failed attempts, `docker compose ps` showed some containers with a sha256 id instead of `multienv/backend-prod:1.0`, because they were created from an older build. I ran `docker compose up -d --force-recreate` to recreate the containers from the latest images.

**Other common problems**

- **Cannot connect to the Docker daemon** - Docker Desktop is not running, start it and try again.
- **Port is already allocated** - another app uses port 3000/3001/3002. Find it with `lsof -i :3000` and stop it, or change the left side of the port in docker-compose.yml (for example `"8080:3000"`).
- **Frontend page shows "Could not load dev tickets"** - the backend is not running or not healthy. Check `docker compose ps` and `docker compose logs backend-dev`.
- **Backend is unhealthy** - usually it cannot reach MongoDB. Check `docker compose logs mongo` and that the MONGO_URI in .env uses `mongo` as the host.
- **Code changes not showing** - rebuild with `docker compose up --build -d`.

Useful commands:

```
docker compose ps
docker compose logs -f
docker compose logs backend-prod
docker compose restart backend-dev
docker network ls
docker network inspect multienv_backend-net
docker exec -it multienv-backend-dev sh
```

## Assumptions and limitations

- I deployed on my local machine (the problem statement says local), so I did not use EC2 or security groups. The URLs use `localhost`.
- The original code needs MongoDB but no database was given, so I added a MongoDB container (`mongo:7`) in docker-compose.yml. Dev and prod use separate databases in the same MongoDB container. In a real setup prod would have its own database server.
- MongoDB has no username/password because it is only reachable inside the docker network and not published to my machine. Because of this the .env files have no secrets and I committed them, as the assignment asks for the environment configuration files. For a real production setup the passwords should not be committed.
- The frontend only shows tickets. Tickets are added, completed and deleted on the backend pages (port 3001 and 3002), this is how the given app works.
- The backends are still reachable directly on 3001 and 3002 because the assignment asks for these ports.
- Python packages in requirements.txt don't have fixed versions (I kept them as given), so a future build could get newer versions.
- No HTTPS, it is plain HTTP for local testing.

## Screenshots

**1. All containers running and healthy (`docker compose ps`)**

![docker compose ps](submission/screenshots/01-docker-compose-ps.png)

**2. Backend dev - adding tickets (http://localhost:3001)**

![Backend dev](submission/screenshots/02-backend-dev.png)

**3. Backend prod - separate tickets (http://localhost:3002)**

![Backend prod](submission/screenshots/03-backend-prod.png)

**4. Frontend dashboard (http://localhost:3000)**

![Frontend dashboard](submission/screenshots/04-frontend-dashboard.png)

**5. Frontend - Development environment (http://localhost:3000/dev)**

![Frontend dev](submission/screenshots/05-frontend-dev.png)

**6. Frontend - Production environment (http://localhost:3000/prod)**

![Frontend prod](submission/screenshots/06-frontend-prod.png)

**7. Service logs**

![Service logs](submission/screenshots/07-service-logs.png)

**8. Network connectivity test**

![Network test](submission/screenshots/08-network-test.png)

**9. Health checks and APIs**

![Health and API](submission/screenshots/09-health-and-api.png)
