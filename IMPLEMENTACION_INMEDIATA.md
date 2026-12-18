# Implementación Inmediata - Sistema de Notificaciones PAIC

## Estado Actual (✅ Completado)

1. ✅ Análisis de código existente
2. ✅ Identificación de archivos base
3. ✅ Plan de implementación detallado
4. ✅ Creación de servicios base
5. ✅ Creación de hooks React
6. ✅ Creación de service worker mejorado
7. ✅ Ejemplos de integración por módulo
8. ✅ Guía de implementación completa

## Próximos Pasos (Requiere Acción Manual)

### PASO 1: Crear Tablas en Supabase (10 min)

**IMPORTANTE**: Ejecutar en https://supabase.com/dashboard/project/vgmwlzhlpehuvfkgqzja/sql/new

**Opción A: Tabla notifications**
```sql
-- Crear tabla notifications
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid references conjuntos(id) not null,
  user_id uuid references users(id),
  tipo text not null,
  titulo text not null,
  cuerpo text,
  datos jsonb,
  leido boolean default false,
  creado_at timestamp with time zone default now()
);

-- Índices
create index if not exists idx_notifications_conjunto on notifications(conjunto_id);
create index if not exists idx_notifications_user on notifications(user_id);
create index if not exists idx_notifications_unread on notifications(conjunto_id, leido) where leido = false;

-- RLS
alter table notifications enable row level security;

create policy "Usuarios pueden ver notificaciones"
  on notifications for select
  using (conjunto_id in (select conjunto_id from users where id = auth.uid()));
```

**Opción B: Tabla pwa_push_subscriptions**
```sql
create table if not exists pwa_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  subscription jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table pwa_push_subscriptions enable row level security;
create policy "Users can manage own subscriptions"
  on pwa_push_subscriptions for all
  using (auth.uid() = user_id);
```

### PASO 2: Desplegar Edge Function (5 min)

1. En Supabase Dashboard > Edge Functions
2. Crear nueva función: `send-pwa-push`
3. Pegar código desde: `apps/webapp/supabase/functions/send-pwa-push/index.ts`
4. Configurar variables de entorno:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `VAPID_PUBLIC_KEY`
   - `VAPID_PRIVATE_KEY`

### PASO 3: Actualizar Service Worker (5 min)

Reemplazar `apps/webapp/public/sw.js` con el contenido de `apps/webapp/public/sw-enhanced.js`

### PASO 4: Integrar en App Principal (15 min)

En `apps/webapp/App.tsx`:

```typescript
import { useEffect } from 'react';
import { initializePushService } from './services/pwaPushServiceImproved';

function App() {
  const { user } = useAuth();
  
  useEffect(() => {
    if (user) {
      initializePushService(user.id);
    }
  }, [user]);

  return <Routes>...</Routes>;
}
```

### PASO 5: Integrar Badges en Menú (20 min)

Reemplazar componentes existentes con ModuleBadgeEnhanced:

```typescript
import { ModuleBadgeEnhanced } from '../components/ModuleBadgeEnhanced';

// Antes:
<div>Comunicados</div>

// Después:
<ModuleBadgeEnhanced 
  tipo="comunicado" 
  conjuntoId={conjuntoId} 
  label="Comunicados"
/>
```

### PASO 6: Agregar Notificaciones a Módulos (Por módulo, 10 min cada uno)

**Ejemplo para Comunicados**:

```typescript
import { useNotificationTrigger } from '../hooks/useNotificationTrigger';

function ComunicadosView() {
  const { notifyComunicado } = useNotificationTrigger(conjuntoId);
  
  const handleSave = async (data) => {
    await supabase.from('comunicados').insert(data);
    await notifyComunicado(`Nuevo comunicado: ${data.titulo}`, data.resumen, null);
  };
}
```

**Repetir para**:
- Reservas (2 direcciones: admin→usuario, usuario→admin)
- PQRs (2 direcciones)
- Documentos
- Votaciones
- Directorio
- Portería (visitantes y paquetes)

### PASO 7: Testing (30 min)

1. Abrir WebApp Admin en escritorio
2. Crear comunicado → Verificar notificación en PWA celular
3. Crear reserva → Verificar notificación a usuario
4. Crear PQR desde PWA → Verificar notificación a admin
5. Registrar visitante → Verificar notificación a residente
6. Aprobar visita → Verificar notificación al portero

## Archivos Creados

1. ✅ `apps/webapp/services/notificationService.ts` - Servicio central de notificaciones
2. ✅ `apps/webapp/services/pwaPushServiceImproved.ts` - Servicio de push mejorado
3. ✅ `apps/webapp/hooks/useNotifications.ts` - Hook para notificaciones en tiempo real
4. ✅ `apps/webapp/hooks/useNotificationTrigger.ts` - Hook para disparar notificaciones
5. ✅ `apps/webapp/components/ModuleBadgeEnhanced.tsx` - Componente de badges
6. ✅ `apps/webapp/public/sw-enhanced.js` - Service worker mejorado
7. ✅ `apps/webapp/supabase/functions/send-pwa-push/index.ts` - Edge Function
8. ✅ `GUIA_IMPLEMENTACION_NOTIFICACIONES.md` - Guía completa
9. ✅ `IMPLEMENTACION_INMEDIATA.md` - Este archivo

## URLs Importantes

- **Supabase Dashboard**: https://supabase.com/dashboard/project/vgmwlzhlpehuvfkgqzja
- **WebApp Admin**: https://app.soypaic.com
- **PWA Usuarios**: https://usuarios.soypaic.com
- **Repositorio**: https://github.com/mauriciop-dev/PAIC

## Variables de Entorno Requeridas

En Vercel (apps/webapp):
```
VITE_VAPID_PUBLIC_KEY=<tu-clave-publica>
VITE_SUPABASE_URL=https://vgmwlzhlpehuvfkgqzja.supabase.co
VITE_SUPABASE_ANON_KEY=<tu-clave-anon>
```

En Supabase Edge Functions:
```
SUPABASE_URL=<url>
SUPABASE_SERVICE_ROLE_KEY=<clave>
VAPID_PUBLIC_KEY=<clave>
VAPID_PRIVATE_KEY=<clave>
```

## Soporte

Si tienes problemas:
1. Revisar logs en Supabase > Edge Functions
2. Revisar console en DevTools del navegador
3. Verificar que las tablas existen en Supabase
4. Verificar que el service worker está registrado

## Tiempo Estimado Total

- Configuración Base: 30 min
- Integración Módulos: 60 min
- Testing: 30 min
- **Total: ~2 horas**

¡Listo para implementar!
