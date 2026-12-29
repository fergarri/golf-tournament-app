# Golf Tournament Management System

A comprehensive web application for creating, managing, and organizing golf tournaments.

## Tech Stack

### Backend
- Java 21
- Spring Boot 3.x
- PostgreSQL
- Flyway (database migrations)
- Spring Security + JWT
- Apache POI (Excel) y PDFBox (tarjetas imprimibles)

### Frontend
- React 18
- TypeScript
- Vite
- React Router
- Axios
- Tailwind CSS 4 + Radix UI

### Infrastructure
- Docker & Docker Compose
- Nginx (frontend production)

## Features

- Multi-club con roles: superadmin (`ADMIN`), admin de club (`ADMIN_CLUB`) y usuario (`USER`)
- Canchas, tees, hoyos y tablas de hándicap (importación desde Excel)
- Jugadores, con actualización de hándicaps desde archivo o Google Sheets (automática los jueves)
- Torneos con categorías, premios, inscripción pública e inicio y cierre automáticos
- Grillas de salidas
- Tarjetas digitales con control cruzado entre jugador y marcador, e impresión en PDF
- Leaderboards de torneos Clásicos y Frutales
- Torneos administrativos (temporadas) con etapas, playoff, llaves y Match Play
- Cuentas de cuotas sociales, con consulta pública del estado de cuenta
- Exportación a Excel
- Diseño adaptable a celulares

## Getting Started

### Prerequisites

- Docker and Docker Compose
- Java 21 (for local development)
- Node.js 20+ (for local development)

### Running with Docker (Development)

1. Clone the repository
2. Run the entire stack:

```bash
docker-compose up -d
```

This will start:
- PostgreSQL database on port 5432
- Backend API on port 8080
- Frontend on port 3000

### Production Deployment

Para deployar en producción (AWS), consulta:

📖 **[DEPLOYMENT.md](DEPLOYMENT.md)** - Guía completa paso a paso para AWS

Archivos de deployment incluidos:
- `docker-compose.production.yml` - Docker Compose para producción
- `.env.production.example` - Template de variables de entorno
- `deploy.sh` - Script de deployment
- `nginx-reverse-proxy.conf` - Configuración de Nginx

Ver [DEPLOYMENT_README.md](DEPLOYMENT_README.md) para resumen rápido.

### Local Development

#### Backend

```bash
cd backend
export JWT_SECRET="$(openssl rand -base64 64 | tr -d '\n')"
mvn clean install
mvn spring-boot:run
```

El backend no arranca sin `JWT_SECRET` (mínimo 32 bytes). En una base nueva, definí también `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD` para crear el primer superadmin.

#### Frontend

```bash
cd frontend
npm install
npm run dev
```

### Database Migrations

Flyway migrations are automatically applied on application startup. Migration scripts are located in `backend/src/main/resources/db/migration/`.

## API Documentation

The API is available at `http://localhost:8080/api`. Resumen por área; el detalle está en los controllers (`backend/src/main/java/com/golf/tournament/controller/`).

| Ruta base | Contenido |
|---|---|
| `/auth` | Login (`POST /auth/login`), perfil y cambio de contraseña |
| `/users` | Usuarios |
| `/courses`, `/locations` | Canchas, tees, hoyos, países y provincias |
| `/players` | Jugadores y actualización de hándicaps |
| `/tournaments` | Torneos, premios (`/{id}/prizes`) y grilla de salidas (`/{id}/tee-sheet`) |
| `/inscriptions` | Inscripción pública (`POST /inscriptions/tournaments/{codigo}`) y manual |
| `/scorecards` | Tarjetas: crear u obtener (`POST /scorecards/tournaments/{tournamentId}/players/{playerId}`), cargar golpes, entregar, imprimir |
| `/leaderboard` | Resultados de torneos, incluidos los públicos por código |
| `/tournament-admin` | Torneos administrativos, etapas, playoff, llaves y rondas |
| `/accounts` | Cuotas sociales |
| `/exports/excel` | Exportaciones |
| `/public/**` | Consultas públicas y tarjetas de Match Play |

## Environment Variables

### Backend (application.yml)
- `DB_HOST` - Database host
- `DB_PORT` - Database port
- `DB_NAME` - Database name
- `DB_USER` - Database user
- `DB_PASSWORD` - Database password
- `JWT_SECRET` - JWT secret key (obligatorio, mínimo 32 bytes)
- `JWT_EXPIRATION` - JWT expiration time in milliseconds
- `INITIAL_ADMIN_EMAIL` / `INITIAL_ADMIN_PASSWORD` - Superadmin inicial (opcional; solo si no existe ningún ADMIN)
- `ALLOWED_ORIGINS` - Orígenes permitidos por CORS, separados por coma (por defecto, localhost)

### Frontend (.env)
- `VITE_API_URL` - Backend API URL

## Project Structure

```
golf-tournament-app/
├── backend/
│   ├── src/
│   │   └── main/
│   │       ├── java/com/golf/tournament/
│   │       │   ├── controller/
│   │       │   ├── service/
│   │       │   ├── repository/
│   │       │   ├── model/
│   │       │   ├── dto/
│   │       │   ├── config/
│   │       │   └── exception/
│   │       └── resources/
│   │           ├── db/migration/
│   │           └── application.yml
│   ├── Dockerfile
│   └── pom.xml
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── hooks/
│   │   └── types/
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── docker-compose.yml
└── README.md
```

## Contributing

1. Follow the existing code structure
2. Código y nombres en inglés; los comentarios y la documentación pueden ser en español; los textos de la interfaz van en español
3. Test your changes before submitting
4. Keep components decoupled and reusable

## License

Private project - All rights reserved
