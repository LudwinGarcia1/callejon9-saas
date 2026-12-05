import http from 'k6/http';
import { check, sleep } from 'k6';

// Configuracion de perfiles de carga reproducibles (CAL-92 / SLA-2026-RESTOHUB-001)
export const options = {
  scenarios: {
    // Escenario 1: Smoke test rapido de verificacion
    smoke: {
      executor: 'constant-vus',
      vus: 2,
      duration: '10s',
      startTime: '0s',
      tags: { test_type: 'smoke' },
    },
    // Escenario 2: Carga tipica concurrente de restaurante
    restaurant_load: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '15s', target: 5 },  // Subida gradual
        { duration: '30s', target: 10 }, // Carga sostenida (10 mesas/meseros concurrentes)
        { duration: '15s', target: 0 },  // Descenso
      ],
      startTime: '10s',
      tags: { test_type: 'load' },
    },
  },
  // Umbrales exigidos por el SLA en la seccion 04 (Desempeño)
  thresholds: {
    'http_req_duration': ['p(95)<800', 'p(99)<2000'], // p95 < 800ms, p99 < 2s
    'http_req_failed': ['rate<0.005'],                // Menos del 0.5% de errores
  },
};

const BASE_URL = __ENV.TARGET_URL || 'https://restohub.azurewebsites.net';
const API_URL = __ENV.API_URL || 'https://app-callejon9-api-prod-70af93.azurewebsites.net';

export default function () {
  // 1. Probar salud y conexion a base de datos
  const healthRes = http.get(`${API_URL}/actuator/health`);
  check(healthRes, {
    'health status es 200': (r) => r.status === 200,
    'health responde UP': (r) => r.json('status') === 'UP',
  });

  sleep(0.5);

  // 2. Consulta de Catalogo y Menu Dinamico por Mesa (RLS con tenant 'pruebas')
  const catalogRes = http.get(`${BASE_URL}/api/v1/public/pruebas/catalog`);
  check(catalogRes, {
    'catalogo status es 200': (r) => r.status === 200,
    'catalogo tiene productos': (r) => r.json('products') && r.json('products').length > 0,
  });

  sleep(1);

  // 3. Carga de interfaz web
  const webRes = http.get(`${BASE_URL}/login`);
  check(webRes, {
    'pantalla login status es 200': (r) => r.status === 200,
  });

  sleep(1);
}
