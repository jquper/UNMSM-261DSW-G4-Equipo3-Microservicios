/**
 * Puebla Consul KV con la configuración centralizada, equivalente a los
 * yaml de `261DSWSpringMSDemo01Config/src/main/resources/configurations/`.
 * Uso: npm run seed:config  (requiere Consul corriendo en CONSUL_HOST/CONSUL_PORT)
 */
import Consul = require('consul');

const consul = new Consul({
  host: process.env.CONSUL_HOST || 'localhost',
  port: process.env.CONSUL_PORT || '8500',
  promisify: true,
}) as any;

// Config compartida por todos los servicios (equivalente a los valores comunes
// que el Config Server serviría a cada módulo: secretos JWT, Redis, secreto del gateway).
const SHARED_CONFIG: Record<string, string> = {
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || 'dev_change_this_access_secret_please',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'dev_change_this_refresh_secret_please',
  JWT_ACCESS_EXPIRES_IN: '15m',
  JWT_REFRESH_EXPIRES_IN: '7d',
  GATEWAY_SHARED_SECRET: process.env.GATEWAY_SHARED_SECRET || 'dev_change_this_gateway_secret_please',
  REDIS_HOST: process.env.REDIS_HOST || 'redis',
  REDIS_PORT: process.env.REDIS_PORT || '6379',
  REDIS_PASSWORD: process.env.REDIS_PASSWORD || 'redis_pass',
};

// Tabla de rutas del Gateway, equivalente al bloque `spring.cloud.gateway.routes`
// del 261DSWSpringMSDemo01Gateway.yaml. Se amplía en cada fase al agregar servicios.
// Las entradas más específicas (login/refresh) van antes: el matching del
// Gateway usa longest-prefix, así que el orden aquí no importa, pero se lee
// mejor de arriba hacia abajo en el mismo sentido.
const GATEWAY_ROUTES = [
  // Rutas heredadas /api/v1 (Frontend Monolítico)
  { pathPrefix: '/api/v1/auth/login', serviceName: 'identity-service', public: true },
  { pathPrefix: '/api/v1/auth/refresh', serviceName: 'identity-service', public: true },
  { pathPrefix: '/api/v1/auth', serviceName: 'identity-service' },
  { pathPrefix: '/api/v1/specialties', serviceName: 'specialties-service' },
  { pathPrefix: '/api/v1/doctors', serviceName: 'doctors-service' },
  { pathPrefix: '/api/v1/patients', serviceName: 'patients-service' },
  { pathPrefix: '/api/v1/billing', serviceName: 'billing-service' },
  { pathPrefix: '/api/v1/tickets', serviceName: 'tickets-service' },
  { pathPrefix: '/api/v1/appointments', serviceName: 'appointments-service' },
  { pathPrefix: '/api/v1/emergencies', serviceName: 'emergencies-service' },
  { pathPrefix: '/api/v1/cash-register', serviceName: 'cash-register-service' },
  { pathPrefix: '/api/v1/medical-records', serviceName: 'medical-records-service' },
  { pathPrefix: '/api/v1/prescriptions', serviceName: 'prescriptions-service' },
  { pathPrefix: '/api/v1/pharmacy', serviceName: 'pharmacy-service' },

  // Rutas nativas de microservicios
  { pathPrefix: '/api/identity/auth/login', serviceName: 'identity-service', public: true },
  { pathPrefix: '/api/identity/auth/refresh', serviceName: 'identity-service', public: true },
  { pathPrefix: '/api/identity', serviceName: 'identity-service' },
  { pathPrefix: '/api/specialties', serviceName: 'specialties-service' },
  { pathPrefix: '/api/doctors', serviceName: 'doctors-service' },
  { pathPrefix: '/api/patients', serviceName: 'patients-service' },
  { pathPrefix: '/api/billing', serviceName: 'billing-service' },
  { pathPrefix: '/api/tickets', serviceName: 'tickets-service' },
  { pathPrefix: '/api/appointments', serviceName: 'appointments-service' },
  { pathPrefix: '/api/emergencies', serviceName: 'emergencies-service' },
  { pathPrefix: '/api/cash-register', serviceName: 'cash-register-service' },
  { pathPrefix: '/api/medical-records', serviceName: 'medical-records-service' },
  { pathPrefix: '/api/prescriptions', serviceName: 'prescriptions-service' },
  { pathPrefix: '/api/pharmacy', serviceName: 'pharmacy-service' },
];

async function seed() {
  for (const [key, value] of Object.entries(SHARED_CONFIG)) {
    await consul.kv.set(`config/shared/${key}`, value);
  }
  await consul.kv.set('config/gateway/ROUTES', JSON.stringify(GATEWAY_ROUTES));

  // eslint-disable-next-line no-console
  console.log(`Consul KV poblado: ${Object.keys(SHARED_CONFIG).length} claves compartidas + rutas del gateway.`);
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    // eslint-disable-next-line no-console
    console.error('Error poblando Consul KV:', err);
    process.exit(1);
  });
