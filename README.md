# Clínica Privada — Microservicios NestJS

Réplica del patrón arquitectónico del demo Java (`microservicios/demo/261DSWSpringMSDemo01Container-master`)
usando NestJS: **Gateway + Consul (discovery + config) + un microservicio por módulo de dominio**,
cada uno con su propia base de datos. Ver el plan completo en
`C:\Users\jquispe4\.claude\plans\warm-discovering-oasis.md` (contexto, inventario de servicios,
tiers de dependencia y roadmap de fases).

## Estado actual: Completado (Todos los 12 microservicios e infraestructura listos)

El proyecto cuenta con la implementación completa de los 12 microservicios integrados y compilando limpiamente mediante `npm run build`.

### Componentes de la Arquitectura
- **Consul** (`consul`, puerto 8500): discovery + KV store de configuración.
- **Redis** (`redis`, puerto 6379 en K8s): blacklist de sesiones JWT.
- **API Gateway** (`gateway`, puerto 3000 / NodePort 30000): valida JWTs, expone políticas CORS, maneja enrutamiento dinámico con reescritura de rutas legadas (`/api/v1/...` -> `/api/...`) y propaga la identidad de usuario.
- **PostgreSQL** (`postgres`, puerto 5432 / expuesto en 5433): una sola instancia, con las 12 bases de datos lógicas aisladas (`init-databases.sql`).
- **12 Microservicios de Dominio**: `identity`, `specialties`, `doctors`, `patients`, `billing`, `tickets`, `appointments`, `emergencies`, `cash-register`, `medical-records`, `prescriptions`, `pharmacy`.

---

## Cómo correr y desplegar todo en Kubernetes (Docker Desktop / Minikube)

El proyecto incluye manifiestos preparados para orquestación nativa en **Kubernetes**. Sigue estos pasos para iniciarlo localmente:

### 1. Compilar las imágenes locales
En la raíz de `microservicios/clinica-ms/`, construye las imágenes para que estén disponibles en el registro local de tu clúster:
```bash
docker build -t config-seed:latest -f Dockerfile.seed .
docker build -t gateway:latest -f gateway/Dockerfile .
docker build -t identity-service:latest -f services/identity/Dockerfile .
docker build -t specialties-service:latest -f services/specialties/Dockerfile .
docker build -t doctors-service:latest -f services/doctors/Dockerfile .
docker build -t patients-service:latest -f services/patients/Dockerfile .
docker build -t billing-service:latest -f services/billing/Dockerfile .
docker build -t tickets-service:latest -f services/tickets/Dockerfile .
docker build -t appointments-service:latest -f services/appointments/Dockerfile .
docker build -t emergencies-service:latest -f services/emergencies/Dockerfile .
docker build -t cash-register-service:latest -f services/cash-register/Dockerfile .
docker build -t medical-records-service:latest -f services/medical-records/Dockerfile .
docker build -t prescriptions-service:latest -f services/prescriptions/Dockerfile .
docker build -t pharmacy-service:latest -f services/pharmacy/Dockerfile .
```

### 2. Iniciar la Infraestructura Base
```bash
kubectl apply -f k8s/infrastructure/
```
*Esto iniciará Postgres, Redis, Consul y sembrará la configuración KV usando el Job de configuración.*

### 3. Crear las tablas de las bases de datos (Drizzle Kit)
Dado que Postgres corre dentro del clúster, debes redirigir temporalmente el puerto 5432:
1. Abre una terminal secundaria y ejecuta:
   ```bash
   kubectl port-forward svc/postgres 5433:5432
   ```
2. Mientras la terminal del port-forward esté activa, corre los scripts de Drizzle en tu terminal principal:
   ```bash
   # En Windows PowerShell:
   npm run db:push:identity; npm run db:push:specialties; npm run db:push:doctors; npm run db:push:patients; npm run db:push:billing; npm run db:push:tickets; npm run db:push:appointments; npm run db:push:emergencies; npm run db:push:cash-register; npm run db:push:medical-records; npm run db:push:prescriptions; npm run db:push:pharmacy
   ```
3. (Opcional) Si quieres poblar el clúster con la data de prueba del frontend (usuarios, especialidades, médicos, pacientes, etc.):
   ```bash
   npm run db:seed
   ```
4. Ya puedes cerrar el port-forward (Ctrl+C).

### 4. Desplegar los Microservicios y el API Gateway
```bash
kubectl apply -f k8s/services/
kubectl apply -f k8s/gateway.yaml
```

### 5. Acceso local y Monitoreo
* **Frontend / API Gateway:** Accede a la API mediante `http://localhost:30000` (NodePort mapeado externamente).
* **Consul Web UI:** Haz un port-forward de Consul (`kubectl port-forward svc/consul 8500:8500`) y accede en tu navegador a `http://localhost:8500/ui`.

---

## Smoke test manual (Kubernetes)

```bash
# Validar salud del gateway
curl http://localhost:30000/health

# Iniciar Sesión (Usuario admin creado en la siembra)
curl -X POST http://localhost:30000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@clinica.pe","password":"Admin123!"}'

# Con el accessToken devuelto:
curl -H "Authorization: Bearer <accessToken>" http://localhost:30000/api/v1/auth/me
curl -H "Authorization: Bearer <accessToken>" http://localhost:30000/api/v1/specialties
```

UI de Consul: http://localhost:8500/ui — ahí se ve el catálogo de servicios registrados y el KV store.

## Construir un nuevo servicio (siguientes fases)

Usar `services/specialties` como plantilla (es el más simple) o `services/identity` si el
servicio necesita JWT/Redis. Pasos:

1. Registrar el proyecto en `nest-cli.json` (`type: "application"`, `root: "services/<nombre>"`)
   y agregar el path alias no hace falta (los servicios no se importan entre sí, solo los `libs/`).
2. `services/<nombre>/`: `tsconfig.app.json`, `drizzle.config.ts`, `.env.example`, `Dockerfile`
   (copiar y ajustar rutas de uno existente), `src/database/schema.ts` (solo las tablas propias,
   ver la tabla de tiers en el plan), `src/app.module.ts` (`ConfigModule.forRoot`,
   `ServiceRegistryModule.forRoot()`, `DatabaseModule.forRoot(schema)`, `HealthModule`,
   `GatewaySecretGuard`+`RolesGuard` como `APP_GUARD`), `src/main.ts` (`loadConsulConfig(...)`
   antes de `NestFactory.create`, `ValidationPipe` global).
3. Controllers en `api/<nombre>/...`, usando `@Roles()`/`@CurrentUser()` de `@clinica-ms/common`
   igual que en `identity`/`specialties` (no hace falta Guard de JWT local: eso ya lo hizo el
   Gateway).
4. Para llamar a otro servicio: inyectar `InternalHttpService` de `@clinica-ms/internal-http`.
5. Agregar su(s) ruta(s) en `GATEWAY_ROUTES` (`libs/config/src/seed/seed-config.ts`) y volver a
   correr `npm run seed:config` (o reiniciar `config-seed` con `docker compose up -d config-seed`).
6. Sumarlo a `docker-compose.yml` (sin publicar puerto al host — solo el Gateway y la infra lo
   necesitan) + su base de datos en `postgres-init/init-databases.sql` + script `db:push:<nombre>`
   en `package.json`.
