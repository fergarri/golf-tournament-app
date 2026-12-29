# CLAUDE.md

Guía para Claude Code al trabajar en este repositorio.

## Qué es

"Golfero": aplicación web para clubes de golf (Argentina). Gestiona canchas, jugadores, torneos, tarjetas digitales, leaderboards, grillas de salidas, torneos administrativos (temporadas con etapas y playoff Match Play) y cuentas de cuotas sociales. Es multi-club.

- `backend/`: Java 21, Spring Boot 3.2, Spring Security + JWT, JPA, Flyway, PostgreSQL, Apache POI (Excel), PDFBox (tarjetas impresas), Lombok. `HandicapService` (Jsoup) no lo usa nadie.
- `frontend/`: React 18, TypeScript (strict), Vite 5, React Router 6, Axios, Tailwind 4, Radix/shadcn, lucide-react, dnd-kit.
- `mobile/`: se gestiona aparte y está en `.gitignore`. No tocar.

## Cómo trabajar

- Respondé siempre en español.
- Al terminar una tarea **no compiles, no corras tests y no pruebes en el navegador** salvo que se pida explícitamente. Resumí los cambios y esperá el pedido de verificación.
- Commit o push solo si se piden. Los mensajes de commit van en español y empiezan con un infinitivo ("Agregar…", "Rediseñar…").

## Comandos

```bash
# Todo el stack (Postgres :5432, backend :8080, frontend :3000)
docker-compose up -d

# Backend (no arranca sin JWT_SECRET, mínimo 32 bytes)
cd backend
export JWT_SECRET="$(openssl rand -base64 64 | tr -d '\n')"
mvn spring-boot:run
mvn test
mvn test -Dtest=ScorecardServiceClosedCardTest   # una sola clase

# Frontend
cd frontend
npm install
npm run dev      # puerto 3000
npm run build    # tsc + vite build (es el chequeo de tipos)
```

- En una base nueva, `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD` crean el primer superadmin.
- `npm run lint` usa `frontend/.eslintrc.cjs` y falla ante cualquier advertencia (`--max-warnings 0`).
- No hay tests de frontend. Los de backend son pocos y unitarios (JUnit 5 + Mockito).

## Backend

Paquete `com.golf.tournament` en `backend/src/main/java/`: `controller` → `service` → `repository` → `model`, más `dto/<dominio>`, `config`, `security`, `exception` y `util`. La API cuelga de `/api` (context-path).

### Autorización (en dos niveles)

1. **Permiso**, en el controller: `@PreAuthorize("hasAnyAuthority('TOTAL', 'GAMES')")`.
2. **Club**, en el service: `CurrentUserProvider.assertClubAccess(courseId)`, `assertCanDelete()`, `assertCanManageAccounts()`, `resolveAccountsCourseId()`. Los listados filtran por el club del usuario salvo que sea superadmin.

Todo endpoint nuevo que toque datos de un club necesita los dos.

| Rol | Alcance |
|---|---|
| `ADMIN` | Superadmin, todos los clubes (`TOTAL`) |
| `ADMIN_CLUB` | Su club: `GAMES`, `ADMINISTRATION`, `CLUB_USERS`; puede eliminar y gestionar cuentas |
| `USER` | Su club: `GAMES`, `ADMINISTRATION`; crea y edita, no elimina |

### Endpoints públicos

Los jugadores no se loguean. Las rutas abiertas están en `config/SecurityConfig.java` e incluyen `/public/**`, `/scorecards/**`, `/players/access/**` e inscripciones.

- Como `/scorecards/**` es `permitAll`, un endpoint nuevo ahí queda público si no lleva `@PreAuthorize`.
- Una tarjeta cerrada (`DELIVERED`, `CANCELLED`, `DISQUALIFIED`, `INACTIVE`) solo la modifica el club o el superadmin: `ScorecardService.assertCanModifyScorecard`. Respetarlo en toda operación de escritura nueva.
- Los DTOs públicos no deben exponer datos personales de jugadores.

### Errores

Lanzar `BadRequestException`, `ResourceNotFoundException`, `DuplicateResourceException` o `UnauthorizedException`; `GlobalExceptionHandler` los traduce. El mensaje llega al usuario, así que va en español.

### Procesos programados

- `TournamentAutoCloseService`: cada minuto inicia y finaliza torneos según su horario y recalcula puntos.
- `HcpSheetUpdateService`: jueves 9:00, actualiza hándicaps desde planillas de Google Sheets.
- `ScorecardEventService`: SSE de concordancia entre jugador y marcador (heartbeat cada 25 s; emitters en memoria, una sola instancia).

Un `@Scheduled` que llame services con validación de club debe ejecutarse con `SystemProcessRunner`.

### Base de datos

- Esquema solo por Flyway: `backend/src/main/resources/db/migration/Vnn__descripcion.sql`. Hibernate está en `ddl-auto: validate`.
- No editar migraciones ya aplicadas; crear la siguiente versión.
- Tablas en snake_case plural, con `created_at` y `updated_at` cuando aplique.
- La API es stateless (JWT): no introducir sesiones ni cookies de sesión.

## Reglas de dominio

- Hay dos tipos de torneo, `CLASICO` y `FRUTALES`, con puntuación propia (`ClasicScoreService`, `FrutalesScoreService`).
- Hándicap de 9 hoyos: usa rating y slope de Ida con dos redondeos (`util/NineHoleCourseHandicapCalculator`). No aproximar dividiendo el de 18 por 2.
- Los ".5" redondean hacia +infinito, también con hándicaps negativos. No usar `RoundingMode.HALF_UP` para eso.
- Match Play: el porcentaje de juego se aplica sobre el HCP Course sin redondear (`util/MatchPlayPlayingHandicap`).
- Diseño del playoff: `docs/diseno-llaves-playoff.md` y `docs/diseno-match-play-playoff.md`.
- Zona horaria: Argentina. En el frontend, formatear fechas `YYYY-MM-DD` con `utils/dateUtils.ts`, sin pasar por `new Date()`.

## Frontend

`frontend/src/`: `pages/`, `components/` (`ui/` = shadcn), `services/` (un archivo por dominio, todos sobre `services/api.ts`), `types/index.ts`, `hooks/useAuth.tsx`, `utils/`.

- Componentes funcionales con hooks. Sin librería de estado ni de data fetching.
- Rutas en `App.tsx`. Las protegidas van **antes** que las públicas; las pantallas de tarjeta quedan fuera de los layouts.
- Al agregar una página pública, sumarla también a `utils/publicPaths.ts`; si no, un visitante termina redirigido a `/login`.
- Permisos en UI: `PermissionRoute`, `hasPermission`, `canDelete`, `canManageAccounts`. Son solo presentación; la validación real es del backend.
- Confirmaciones y mensajes con `components/Modal.tsx`. No agregar `alert()` ni `confirm()` (quedan algunos usos viejos).
- Reutilizar `Table`, `Tabs`, `ActionMenu`, `SearchField` y `Pagination` antes de crear equivalentes.

### Estilo

- Colores y tipografía de marca (Overpass) en `@theme` de `index.css`; clases compartidas en `styles/golfero.css`.
- Los jugadores usan la app al aire libre y desde el celular: campos y botones de 44px o más, texto de 16px o más, buen contraste.

## Idioma

- Código, nombres de variables y tablas: inglés (el dominio ya mezcla nombres en español como `nombre` o `handicapCourse`; seguir el del archivo).
- Comentarios: se admiten en español.
- Textos visibles al usuario: español rioplatense, con el vocabulario de la app (torneo, tarjeta, inscripción, cancha, grilla de salidas).

## Deploy

AWS: EC2 con `docker-compose.production.yml` y RDS PostgreSQL. `deploy.sh` corre en la instancia. Variables en `.env.production` (nunca commitear; plantilla en `.env.production.example`). Detalle en `DEPLOYMENT.md`.

- `ALLOWED_ORIGINS` define CORS.
- `VITE_API_URL` se fija al compilar el frontend.
