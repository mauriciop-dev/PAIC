# Guía de Implementación - Sistema de Notificaciones PAIC

## Resumen Ejecutivo

Este documento describe la implementación completa del sistema de notificaciones para la PWA de usuarios y WebApp de administradores de PAIC.

## 1. Configuración Inicial (Supabase)

### 1.1 Crear tablas en Supabase

Ejecutar las siguientes migraciones en tu proyecto Supabase: https://supabase.com/dashboard/project/vgmwlzhlpehuvfkgqzja/sql/new

**Migración 1: Tabla de notificaciones**
```sql
-- Crear tabla notifications
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid references conjuntos(id) not null,
  user_id uuid references users(id),           -- null = todos los residentes
  tipo text not null,                          -- comunicado | reserva | pqr | documento | votacion | directorio | porteria | visitante | paquete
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
create index if not exists idx_notifications_tipo on notifications(tipo);

-- RLS
alter table notifications enable row level security;

create policy "Usuarios pueden ver notificaciones de su conjunto"
  on notifications
  for select
  using (
    conjunto_id in (
      select conjunto_id from users where id = auth.uid()
    )
  );

create policy "Admin puede crear notificaciones"
  on notifications
  for insert
  with check (
    auth.jwt() ->> 'role' = 'admin'
    or conjunto_id in (
      select conjunto_id from users where id = auth.uid()
    )
  );
```

**Migración 2: Tabla de suscripciones push**
```sql
create table if not exists pwa_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  subscription jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_pwa_push_subscriptions_user_id
  on public.pwa_push_subscriptions(user_id);

create index if not exists idx_pwa_push_subscriptions_updated_at
  on public.pwa_push_subscriptions(updated_at desc);

alter table public.pwa_push_subscriptions enable row level security;

create policy "Users can manage their own push subscriptions"
  on public.pwa_push_subscriptions
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

### 1.2 Configurar Edge Function

En Supabase Dashboard > Edge Functions, crear función `send-pwa-push`:

```bash
supabase functions new send-pwa-push
```

Copiar el código desde `apps/webapp/supabase/functions/send-pwa-push/index.ts`

### 1.3 Variables de Entorno

En Supabase Dashboard > Project Settings > Edge Functions:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `VAPID_PUBLIC_KEY` (generado previamente)
- `VAPID_PRIVATE_KEY` (generado previamente)

## 2. Implementación Frontend

### 2.1 Registrar Service Worker

En el componente principal (App.tsx):

```typescript
useEffect(() => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw-enhanced.js')
      .then(reg => console.log('SW registrado:', reg))
      .catch(err => console.error('Error SW:', err));
  }
}, []);
```

### 2.2 Inicializar Notificaciones al Login

```typescript
import { initializePushService } from '../services/pwaPushServiceImproved';

useEffect(() => {
  if (user) {
    initializePushService(user.id);
  }
}, [user]);
```

### 2.3 Usar Hook en Componentes

```typescript
import { useNotifications } from '../hooks/useNotifications';
import { useNotificationTrigger } from '../hooks/useNotificationTrigger';

function ComunicadosView({ conjuntoId }) {
  const { notifications, unreadCounts } = useNotifications(conjuntoId);
  const { notifyComunicado } = useNotificationTrigger(conjuntoId);

  const handleCreate = async (data) => {
    await supabase.from('comunicados').insert(data);
    await notifyComunicado(
      `Nuevo comunicado: ${data.titulo}`,
      `El administrador publicó: ${data.titulo}`,
      null
    );
  };

  return (
    <div>
      <ModuleBadge tipo="comunicado" conjuntoId={conjuntoId} label="Comunicados" />
      {/* ... */}
    </div>
  );
}
```

## 3. Integración por Módulo

### 3.1 Comunicados

**Archivo**: `apps/webapp/components/views/ComunicacionesView.tsx`

**Cambios**:
```typescript
// Después de crear/editar comunicado
const handleGuardarComunicado = async (comunicado) => {
  await supabase.from('comunicados').insert(comunicado);
  
  // NUEVO: Enviar notificación
  await notifyPwaResidents({
    conjuntoId,
    tipo: 'comunicado',
    titulo: `Nuevo comunicado: ${comunicado.titulo}`,
    cuerpo: comunicado.resumen,
    userId: null
  });
};
```

### 3.2 Reservas

**Admin → Usuario**:
```typescript
// Al confirmar/rechazar reserva
await notifyPwaResidents({
  conjuntoId,
  tipo: 'reserva',
  titulo: `Reserva ${estado}`,
  cuerpo: `Tu reserva en ${area} ha sido ${estado}`,
  userId: reserva.user_id
});
```

**Usuario → Admin**:
```typescript
// Al crear reserva
await notifyPwaResidents({
  conjuntoId,
  tipo: 'reserva',
  titulo: 'Nueva solicitud de reserva',
  cuerpo: `${userName} solicitó reserva en ${area}`,
  userId: adminId
});
```

### 3.3 PQRs

**Admin → Usuario**:
```typescript
await notifyPwaResidents({
  conjuntoId,
  tipo: 'pqr',
  titulo: 'Respuesta a tu PQR',
  cuerpo: `Tu PQR "${pqr.titulo}" ha sido respondida`,
  userId: pqr.user_id
});
```

**Usuario → Admin**:
```typescript
await notifyPwaResidents({
  conjuntoId,
  tipo: 'pqr',
  titulo: 'Nuevo PQR recibido',
  cuerpo: `${userName} ha creado un PQR: ${pqr.titulo}`,
  userId: adminId
});
```

### 3.4 Documentos
```typescript
await notifyPwaResidents({
  conjuntoId,
  tipo: 'documento',
  titulo: 'Nuevo documento disponible',
  cuerpo: `Se ha publicado: ${documento.nombre}`,
  userId: null
});
```

### 3.5 Votaciones
```typescript
await notifyPwaResidents({
  conjuntoId,
  tipo: 'votacion',
  titulo: 'Nueva votación abierta',
  cuerpo: `Se ha abierto votación: ${votacion.titulo}`,
  userId: null
});
```

### 3.6 Directorio
```typescript
await notifyPwaResidents({
  conjuntoId,
  tipo: 'directorio',
  titulo: 'Nuevo contacto en directorio',
  cuerpo: `Se agregó: ${contacto.nombre}`,
  userId: null
});
```

### 3.7 Portería (Visitantes)
```typescript
// Portero → Usuario
await notifyPwaResidents({
  conjuntoId,
  tipo: 'visitante',
  titulo: 'Visitante registrado',
  cuerpo: `${visitante.nombre} está en portería`,
  userId: apartamento.user_id
});

// Usuario → Portero
await notifyPwaResidents({
  conjuntoId,
  tipo: 'visitante',
  titulo: 'Ingreso aprobado',
  cuerpo: `El residente aprobó el ingreso de ${visitante.nombre}`,
  userId: portero.user_id
});
```

### 3.8 Portería (Paquetes)
```typescript
// Portero → Usuario
await notifyPwaResidents({
  conjuntoId,
  tipo: 'paquete',
  titulo: 'Paquete recibido',
  cuerpo: `Has recibido un paquete de ${remitente}`,
  userId: apartamento.user_id
});
```

## 4. Badges en Tiempo Real

### 4.1 Componente ModuleBadge

```typescript
import { useModuleBadge } from '../hooks/useModuleBadge';

function MenuItem({ tipo, conjuntoId }) {
  const { count } = useModuleBadge(tipo, conjuntoId);
  
  return (
    <div>
      <span>Comunicados</span>
      {count > 0 && <span className="badge">{count}</span>}
    </div>
  );
}
```

### 4.2 Actualización Automática de Badge

El hook `useNotifications` ya maneja la actualización automática de badges en:
- Icono de la PWA (navigator.setAppBadge)
- Badges en los módulos
- Contadores de notificaciones

## 5. Testing

### 5.1 Pruebas Manuales

1. **Probar suscripción a push**:
   - Abrir PWA en celular
   - Aceptar permisos de notificación
   - Verificar que se guarde en Supabase

2. **Probar envío de notificación**:
   - Crear comunicado en WebApp Admin
   - Verificar que aparezca en PWA de usuarios
   - Verificar badge se actualiza

3. **Probar bidireccional**:
   - Crear PQR en PWA de usuario
   - Verificar que admin reciba notificación
   - Verificar badge en WebApp

4. **Probar portería**:
   - Registrar visita en portería
   - Verificar notificación al residente
   - Aprobar desde PWA
   - Verificar notificación al portero

### 5.2 Pruebas con Usuarios de Prueba

**Usuarios disponibles**:
- Admin Aures: shadowalkalone@gmail.com
- PWA Aures: hmauricio.pineda@gmail.com
- Superadmin: micnux.ia@gmail.com

## 6. Checklist Final

- [ ] Tablas creadas en Supabase
- [ ] Edge Function desplegada
- [ ] Service Worker registrado
- [ ] Hook useNotifications implementado
- [ ] useNotificationTrigger implementado
- [ ] ModuleBadge integrado en cada módulo
- [ ] Notificaciones en Comunicados
- [ ] Notificaciones en Reservas
- [ ] Notificaciones en PQRs
- [ ] Notificaciones en Documentos
- [ ] Notificaciones en Votaciones
- [ ] Notificaciones en Directorio
- [ ] Notificaciones en Portería (Visitantes)
- [ ] Notificaciones en Portería (Paquetes)
- [ ] Pruebas completadas

## 7. Troubleshooting

### Problema: No llegan notificaciones push
**Solución**: 
- Verificar permisos de notificación
- Verificar service worker registrado
- Revisar logs de Edge Function
- Verificar VAPID keys configuradas

### Problema: Badges no se actualizan
**Solución**:
- Verificar suscripción a canal realtime
- Verificar que useNotifications esté montado
- Revisar console para errores

### Problema: Notificaciones duplicadas
**Solución**:
- Verificar que no se inserte dos veces
- Revisar triggers de Supabase
- Verificar que no haya múltiples suscripciones

## Soporte

Para problemas o mejoras, contactar al equipo de desarrollo PAIC.
