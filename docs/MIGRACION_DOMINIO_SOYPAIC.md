# Migración de Dominio: paicai.com.co → soypaic.com

> **Fecha:** diciembre 2026 · **Estado del código:** ✅ Completado · **Estado externo (DNS/Vercel/Supabase):** ⏳ Pendiente

---

## 1. Mapa de dominios nuevo

| Subdominio | Aplicación | Directorio | Dominio anterior |
|---|---|---|---|
| `soypaic.com` | Sitio de marketing (página pública) | `apps/marketing` | `paicai.com.co` |
| `www.soypaic.com` | Redirección 308 → `soypaic.com` | (Vercel, dominio alias) | — |
| `app.soypaic.com` | Plataforma administrativa + **login principal** | `apps/webapp` | `app.paicai.com.co` |
| `wpadmin.soypaic.com` | **La misma webapp servida como PWA** para admins de cada copropiedad | `apps/webapp` (segundo dominio del mismo proyecto) | nuevo |
| `usuarios.soypaic.com` | PWA de residentes/usuarios | `apps/usuarios` | `usuarios.paicai.com.co` |
| `docs.soypaic.com` | Centro de documentación | `apps/docs` | `docs.paicai.com.co` |
| `granhermano.soypaic.com` | Superadministración de TODA la plataforma (ex "admin" / ex "Seshat") | `apps/admin` | `admin.paicai.com.co` |

**Notas de arquitectura:**
- `app.soypaic.com` y `wpadmin.soypaic.com` apuntan al **mismo proyecto de Vercel** (`apps/webapp`). No se duplica el deploy: se agregan dos dominios al proyecto. La app ya incluye `manifest.json` y `sw.js`, por lo que es instalable como PWA desde cualquiera de los dos orígenes.
- El Service Worker es **por origen**: los usuarios de `usuarios.soypaic.com` registrarán su SW automáticamente (`/sw.js` es ruta relativa); no hay migración de suscripciones push pendiente porque no hay usuarios activos.

---

## 2. Cambios ya aplicados en el código ✅

### `packages/config/index.ts`
- `DOMAINS` y `BASE_URLS` actualizados con los 6 dominios nuevos (webapp, marketing, usuarios, docs, granhermano, wpadmin).
- `SESHAT_CONFIG` renombrada a `GRANHERMANO_CONFIG` (mismo contenido: allowlist + noindex).

### Referencias hardcodeadas actualizadas
| Archivo | Cambio |
|---|---|
| `apps/docs/src/App.tsx` | Enlaces CTA → `app.soypaic.com` |
| `apps/docs/src/components/Header.tsx` | Email → `docs@soypaic.com` |
| `apps/webapp/components/HelpModal.tsx` | Enlace → `docs.soypaic.com` |
| `apps/webapp/App.tsx` | Demo → `demo@soypaic.com` |
| `apps/webapp/components/views/PwaAdminView.tsx` | URLs de registro → `usuarios.soypaic.com` |
| `apps/webapp/supabase/functions/create-mp-preference/index.ts` | Fallback redirect → `app.soypaic.com` |
| `apps/webapp/supabase/functions/invite-resident/index.ts` | Fallback → `usuarios.soypaic.com` |
| `apps/webapp/supabase/functions/send-pwa-push/index.ts` | VAPID sub → `admin@soypaic.com` |
| `apps/webapp/tests/...` + `playwright.notifications.config.ts` | URLs de e2e → dominios nuevos |
| `apps/admin/src/hooks/useAdminAuth.tsx` | OAuth callback → `granhermano.soypaic.com/auth/callback` |
| `apps/admin/...` (vistas, tests, DEPLOY.md) | Emails y dominios → `soypaic.com` / `wpadmin.soypaic.com` |
| `supabase/functions/create-mp-subscription/index.ts` | Fallback `PAIC_APP_URL` → `app.soypaic.com` |
| `supabase/migrations/20261001_platform_admins.sql` | Comentarios → `granhermano.soypaic.com` |
| `scripts/deploy.sh` | URL de verificación → `wpadmin.soypaic.com` |
| Documentación raíz (`unificar.md`, `README.md`, planes) | Referencias de dominio actualizadas |

### Verificación
- `pnpm build:all` → las 5 apps compilan sin errores.
- `grep paicai.com.co` en `apps/`, `packages/`, `supabase/`, `scripts/` → 0 resultados (solo quedan logs históricos en `.workbuddy-ai/` y `.hermes/`, que no se tocan).

---

## 3. Configuración externa pendiente ⏳

### 3.1 DNS (en el registrar de `soypaic.com`)

| Registro | Tipo | Valor | Sirve a |
|---|---|---|---|
| `@` (raíz) | A / ALIAS | `76.76.21.21` | Vercel → marketing |
| `www` | CNAME | `cname.vercel-dns.com` | Redirect 308 → raíz |
| `app` | CNAME | `cname.vercel-dns.com` | webapp |
| `wpadmin` | CNAME | `cname.vercel-dns.com` | webapp (PWA admin) |
| `usuarios` | CNAME | `cname.vercel-dns.com` | PWA residentes |
| `docs` | CNAME | `cname.vercel-dns.com` | documentación |
| `granhermano` | CNAME | `cname.vercel-dns.com` | superadmin |

> Si el dominio queda administrado por Vercel (transferencia de DNS), basta con agregar los subdominios desde el dashboard y Vercel crea los registros solos.

### 3.2 Vercel (por proyecto)

| Proyecto Vercel | Root Directory | Dominios a agregar |
|---|---|---|
| Marketing | `apps/marketing` | `soypaic.com` (primario) + `www.soypaic.com` → Vercel hace el **308** automático al fijar la raíz como dominio primario |
| WebApp (paic) | `apps/webapp` | `app.soypaic.com` + `wpadmin.soypaic.com` |
| Usuarios | `apps/usuarios` | `usuarios.soypaic.com` |
| Docs | `apps/docs` | `docs.soypaic.com` |
| Admin (granhermano) | `apps/admin` | `granhermano.soypaic.com` |

Pasos por proyecto: *Settings → Domains → Add* → esperar emisión de certificado SSL.

**Para el 308 de `www`:** en el proyecto de marketing, agregar ambos dominios y marcar `soypaic.com` como *Primary*. Vercel redirige `www.soypaic.com → https://soypaic.com` con 308 automáticamente.

### 3.3 Supabase — Auth (Dashboard → Authentication → URL Configuration)

- **Site URL:** `https://app.soypaic.com`
- **Redirect URLs (allowlist):**
  - `https://app.soypaic.com/**`
  - `https://wpadmin.soypaic.com/**`
  - `https://usuarios.soypaic.com/**`
  - `https://granhermano.soypaic.com/**`
  - `https://soypaic.com/**` (si marketing inicia flujos de auth)
- Agregar en producción la lista de dominios **antiguos NO se conserva** (no hay usuarios): no hace falta allowlist de `paicai.com.co`.

### 3.4 Supabase — Secrets / Variables de Edge Functions

Revisar y actualizar en *Edge Functions → Secrets* (o donde estén configuradas):

| Variable | Valor nuevo |
|---|---|
| `PAIC_APP_URL` | `https://app.soypaic.com` |
| `PWA_RESIDENTS_URL` | `https://usuarios.soypaic.com` |
| `VAPID_SUBJECT` | `mailto:admin@soypaic.com` |
| `SITE_URL` (si existe) | `https://app.soypaic.com` |

> Las funciones ya tienen fallbacks hardcodeados a los dominios nuevos, pero conviene fijar los secrets para no depender de los fallbacks.

Después de cambiar secrets, **redeployar todas las Edge Functions** (`supabase functions deploy`).

### 3.5 Google OAuth (Google Cloud Console → Credenciales)

En el cliente OAuth usado por Supabase Auth, agregar a *Authorized redirect URIs*:
- `https://granhermano.soypaic.com/auth/callback` (lo exige `useAdminAuth.tsx`)
- `https://app.soypaic.com/**` (si la webapp usa OAuth)
- `https://usuarios.soypaic.com/**` (si la PWA de residentes usa OAuth)

Y en *Authorized JavaScript origins*: los 4–5 dominios nuevos.

### 3.6 Mercado Pago

1. **Webhook:** verificar que la URL de `mercadopago-webhook` (Supabase) siga vigente — no cambia con el dominio, pero confirmar en el panel.
2. **Back URLs / redirecciones de pago:** apuntan a `app.soypaic.com` (ya actualizado en `create-mp-subscription` y `create-mp-preference`). Si en el panel de MP hay URLs configuradas manualmente para "suscripcionaprobada", actualizarlas a `https://soypaic.com/suscripcionaprobada` o `https://app.soypaic.com/...` según el flujo.

### 3.7 Resend (emails transaccionales)

- Si se envía desde `@paicai.com.co`, crear el dominio `soypaic.com` en Resend, agregar los registros DKIM/SPF/DMARC al DNS y migrar el `from` a `@soypaic.com`.
- Los correos institucionales (`contacto@`, `docs@`, `soporte@`, `admin@`) deben crearse en el proveedor de email con el nuevo dominio.

### 3.8 Otros

- **GA4:** el Measurement ID `G-XHW9CWKTYY` no cambia; opcionalmente crear un data stream por subdominio o dejar uno global.
- **PostHog:** en el proyecto de `apps/admin`, agregar los dominios nuevos a la allowlist si se usa.
- **Search Console:** registrar `soypaic.com` y enviar sitemap cuando el marketing esté en producción.
- **Reglas RLS / BD:** sin cambios (no dependen del dominio). El comentario de la migración `20261001_platform_admins.sql` ya quedó actualizado.

---

## 4. Orden de ejecución sugerido (día de corte)

1. `git push` de este repo con los cambios de dominio.
2. Crear/actualizar los 5 proyectos en Vercel apuntando al monorepo (Root Directory por app) y agregar los dominios nuevos (sin borrar aún los viejos).
3. Configurar DNS en el registrar (tabla 3.1). Esperar propagación (Vercel emite SSL solo).
4. Fijar `soypaic.com` como primario en marketing → verifica el **308 de www**.
5. Supabase Auth: Site URL + Redirect URLs (3.3).
6. Actualizar secrets de Edge Functions y redeployar (3.4).
7. Google OAuth: origins + redirect URIs (3.5).
8. Mercado Pago y Resend (3.6, 3.7).
9. **Pruebas end-to-end** (checklist §5).
10. Cuando todo funcione: eliminar dominios `*.paicai.com.co` de los proyectos Vercel y, opcionalmente, configurar redirects 308 desde el dominio viejo → nuevo en el registrar (el dominio viejo expira o se redirige).

---

## 5. Checklist de verificación post-migración

- [ ] `https://soypaic.com` carga el marketing; `https://www.soypaic.com` responde **308** hacia la raíz.
- [ ] `https://app.soypaic.com` → login con email/contraseña funciona.
- [ ] `https://wpadmin.soypaic.com` → misma app, instalable como PWA (Añadir a pantalla de inicio funciona, manifest OK en Lighthouse).
- [ ] `https://usuarios.soypaic.com` → registro PWA, Service Worker registrado (`navigator.serviceWorker.ready`), notificación push de prueba llega.
- [ ] `https://docs.soypaic.com` → carga y sus CTAs apuntan a `app.soypaic.com`.
- [ ] `https://granhermano.soypaic.com` → login superadmin (allowlist `hmauricio.pineda@gmail.com`), Google OAuth callback OK, dashboard con métricas reales.
- [ ] Invitación de residente (Edge Function `invite-resident`) genera link con `usuarios.soypaic.com`.
- [ ] Flujo de suscripción Mercado Pago crea preferencia y regresa a `app.soypaic.com`.
- [ ] Noindex activo en `granhermano.soypaic.com` (verificar `robots` meta).
- [ ] Emails de prueba (Resend) llegan desde el nuevo dominio sin caer en spam.

---

## 6. Decisiones registradas

1. `app.soypaic.com` = la webapp administrativa actual (incluye el login principal). ✅ decidió el usuario.
2. `wpadmin.soypaic.com` = la **misma** webapp servida como PWA (segundo dominio del mismo proyecto Vercel). ✅ decidió el usuario.
3. `seshat.paicai.com.co` (spec) se migra como `granhermano.soypaic.com`; la spec `apps/webapp/SESHAT_SPEC.md` quedó con dominios actualizados. ✅ decidió el usuario.
4. Migración total de una vez; no se conservan dominios antiguos (no hay usuarios activos). ✅ decidió el usuario.
