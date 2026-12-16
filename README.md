# Robo Rally Web

A real-time, web-based multiplayer clone of the board game **Robo Rally**.
Built with a React (Vite) frontend, a Java (Spring Boot) backend, and a dual PostgreSQL database architecture (Neon for Auth, local/DTU for Game Data).

## 🛠 Prerequisites

This project uses **Nix** to guarantee reproducible development environments. You do not need to manually install Java, Node.js, or Maven on your system.

### 1. Install Nix

If you do not have it already, run the following command:

```bash
sudo sh <(curl -L https://nixos.org/nix/install) --daemon
```

### 2. Install Direnv (Highly Recommended)

Direnv automatically loads the Nix environment and local secrets when you enter the project directory.

- **Arch Linux:** `sudo pacman -S direnv`
- **macOS:** `brew install direnv`

> **Note:** Be sure to hook direnv into your shell. For example, add `eval "$(direnv hook bash)"` to your `~/.bashrc` and restart your terminal.

### 3. Install Docker

Docker is required to spin up the local PostgreSQL game database during development. Ensure the Docker daemon is running and your user is added to the `docker` group.

---

## 🚀 Getting Started

### 1. Enter the Environment

Clone the repository and enter the directory. If you are using `direnv`, allow the environment to load:

```bash
git clone <repository-url>
cd RoboRally
```

### 2. Configure the Secrets

The application uses a dual-database setup. Secrets are kept out of version control.

1. Create a new environment file named `.env` in the root of the project directory.
2. Ask the project lead for the credentials and paste them into the file. Pay special attention to the `SPRING_DATASOURCE_GAME_URL` variable to ensure it is set for local development.

```env
# /.env
# --- Auth Database (Neon) ---
AUTH_DB_USER=neondb_owner
AUTH_DB_PASSWORD=your_neon_password
SPRING_DATASOURCE_AUTH_URL="jdbc:postgresql://your-neon-endpoint/neondb?sslmode=require&channel_binding=require"

# --- Game Database (Local Docker) ---
GAME_DB_NAME=roborally_game
GAME_DB_USER=robo_admin
GAME_DB_PASSWORD=your_local_password

# IMPORTANT: Keep this set to localhost for local development so Spring Boot can reach Docker
SPRING_DATASOURCE_GAME_URL=jdbc:postgresql://localhost:5432/roborally_game
# DO NOT USE the production Docker network string (game-db:5432) locally!

# --- Security / JWT ---
SPRING_JWT_ISSUER=https://your-neon-auth-endpoint
SPRING_JWK_SET_URI=${SPRING_JWT_ISSUER}/.well-known/jwks.json
VITE_NEON_AUTH_URL=${SPRING_JWT_ISSUER}/neondb/auth

# --- Network / CORS ---
APP_CORS_ALLOWED_ORIGINS=http://localhost:5173
VITE_API_BASE_URL=http://localhost:8080/api
```

3. Allow `direnv` to read the new secrets:

```bash
direnv allow
```

### 3. Start the Local Game Database

Before launching the backend, you must spin up the local PostgreSQL game data container. From the project root, run:

```bash
docker-compose up -d game-db
```

_This reads your `.env` file and creates a fresh database on `localhost:5432` matching your configured credentials._

### 4. Initialize the Game Database Schema (Required)

> **Important:** The backend does **not** run Hibernate DDL or execute SQL scripts automatically at startup. You **must** apply all database schema scripts in `backend/src/main/resources/db/` to your local game database (`GAME_DB_NAME`) before using the project locally; otherwise features such as player profiles, custom maps, public rooms, match history, and game snapshots will fail.

Scripts to apply (all are idempotent and safe to re-run):

- `backend/src/main/resources/db/schema-custom-maps.sql`
- `backend/src/main/resources/db/schema-finished-public-rooms.sql`
- `backend/src/main/resources/db/schema-game-snapshot.sql`
- `backend/src/main/resources/db/schema-history.sql`
- `backend/src/main/resources/db/schema-profile.sql`

From the project root (with `game-db` running):

- **Linux / macOS (Bash):**

```bash
for script in backend/src/main/resources/db/schema-*.sql; do
  docker-compose exec -T game-db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$script"
done
```

- **Windows (PowerShell):**

```powershell
Get-ChildItem backend/src/main/resources/db/schema-*.sql | ForEach-Object {
  Get-Content $_.FullName -Raw | docker-compose exec -T game-db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
}
```

You can verify that all 6 tables (`custom_maps`, `finished_public_rooms`, `game_snapshots`, `match_players`, `matches`, `player_profiles`) were created with:

```bash
docker-compose exec game-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\dt"'
```

_(See [`backend/README.md`](backend/README.md) if you are running against an external PostgreSQL database with a separate runtime role.)_

### 5. Run the Backend (Spring Boot)

Open a terminal, ensure you are in the `backend` directory, and start the server:

- **Linux / macOS:**

```bash
./mvnw spring-boot:run
```

- **Windows (Command Prompt / PowerShell):**

```cmd
mvnw.cmd spring-boot:run
```

> **Troubleshooting: Permission Denied**
> If you receive a "Permission denied" error when trying to run the wrapper on Linux or macOS, the script is missing execution rights. Run this command to fix it:
> `chmod +x mvnw`

_The backend will run on `http://localhost:8080`._

### 6. Run the Frontend (React / Vite)

Open a second terminal, navigate to the `frontend` directory, and start the development server:

```bash
cd frontend
npm install
npm run dev
```

_The frontend will run on `http://localhost:5173`._

## 🧪 Running Tests

To run the tests for the backend, navigate to the `backend` directory and execute:

```bash
./mvnw clean test
```

To run the tests for the frontend, navigate to the `frontend` directory and execute:

```bash
npm run check
```

## Accessing the DTU Server 🖥️

To access the DTU server, you will need to use SSH. The server details are as follows:

1. Connect to the DTU VPN

2. Use the following command to SSH into the server:

```bash
ssh your_username@dtu_server_address
```

## Accessing the website on the DTU Server 🌐

To access the website on the DTU Server, navigate to the following URL in your browser (DTU VPN on):

```
https://se2-d.compute.dtu.dk
```

## Running the `backend` through terminal with the .env file

```bash
cd ./backend
set -a; source ../.env; set +a
./mvnw spring-boot:run
```

If Maven reports multiple main classes and one name ends in ` 2`, run `./mvnw clean` from `backend` to clear the generated files, then repeat the startup command.
