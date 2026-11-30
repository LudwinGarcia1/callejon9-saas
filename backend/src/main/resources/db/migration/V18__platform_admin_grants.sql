-- ============================================================
-- Operacion de la plataforma por el super administrador.
--
-- V11 dejo plans en solo lectura y subscriptions en SELECT, INSERT porque
-- ningun codigo las modificaba. El panel de plataforma ahora necesita:
--
--   plans          INSERT, UPDATE: crear planes y corregir precio y limites.
--                  Sigue sin DELETE: una suscripcion historica no puede
--                  quedar apuntando a un plan borrado.
--   subscriptions  UPDATE: al cambiar de plan, la suscripcion vigente se
--                  cierra (CANCELED, canceled_at) y se abre otra. Sigue sin
--                  DELETE: el historial de suscripciones se conserva.
--
-- El plano de control no tiene RLS, asi que la barrera para estas
-- escrituras es la autorizacion por rol SUPER_ADMIN en el backend
-- (/api/v1/platform/**). DatabaseSecurityContractTest exige esta matriz.
-- ============================================================

GRANT INSERT, UPDATE ON plans TO callejon9_app;

GRANT UPDATE ON subscriptions TO callejon9_app;
