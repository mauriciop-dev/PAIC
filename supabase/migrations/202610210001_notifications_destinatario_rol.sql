-- ============================================================
-- PAIC - Migración: destinatario_rol y soporte bidireccional
-- Archivo: supabase/migrations/202610210001_notifications_destinatario_rol.sql
-- ============================================================

-- 1. Añadir columna destinatario_rol para diferenciar notificaciones para el Administrador vs Residentes
ALTER TABLE public.notifications
ADD COLUMN IF NOT EXISTS destinatario_rol TEXT DEFAULT 'resident' CHECK (destinatario_rol IN ('resident', 'admin', 'all')),
ADD COLUMN IF NOT EXISTS url TEXT,
ADD COLUMN IF NOT EXISTS referencia_recurso UUID,
ADD COLUMN IF NOT EXISTS tipo_recurso TEXT;

-- 2. Comentarios
COMMENT ON COLUMN public.notifications.destinatario_rol IS 'Destinatario del aviso: admin (administrador de la copropiedad), resident (residentes), o all (ambos)';
COMMENT ON COLUMN public.notifications.url IS 'Ruta interna para navegación directa al interactuar con la notificación';

-- 3. Índices para consultas de badges de alta frecuencia
CREATE INDEX IF NOT EXISTS idx_notifications_badge_admin
  ON public.notifications(conjunto_id, destinatario_rol, leido)
  WHERE leido = false;

CREATE INDEX IF NOT EXISTS idx_notifications_badge_user
  ON public.notifications(conjunto_id, user_id, leido)
  WHERE leido = false;

CREATE INDEX IF NOT EXISTS idx_notifications_tipo_leido
  ON public.notifications(conjunto_id, tipo, destinatario_rol, leido);

-- 4. Actualizar políticas RLS para lectura y escritura bidireccional
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Política de lectura:
-- Administrador: ve notificaciones de su conjunto con destinatario 'admin' o 'all'.
-- Residente: ve notificaciones de su conjunto con destinatario 'resident' o 'all' dirigidas a él o a todos (user_id IS NULL).
DROP POLICY IF EXISTS "Permitir lectura para residentes y admin" ON public.notifications;
DROP POLICY IF EXISTS "notifications_select_policy" ON public.notifications;

CREATE POLICY "notifications_select_policy" ON public.notifications
  FOR SELECT TO authenticated
  USING (
    -- Caso 1: Administrador del conjunto (registrado en user_profiles)
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND up.conjunto_id = notifications.conjunto_id
        AND notifications.destinatario_rol IN ('admin', 'all')
    )
    OR
    -- Caso 2: Residente activo en pwa_memberships
    EXISTS (
      SELECT 1 FROM public.pwa_memberships m
      WHERE m.user_id = auth.uid()
        AND m.conjunto_id = notifications.conjunto_id
        AND m.status = 'activo'
        AND notifications.destinatario_rol IN ('resident', 'all')
        AND (notifications.user_id IS NULL OR notifications.user_id = auth.uid())
    )
    OR
    -- Caso 3: Creador o destinatario directo explícito
    notifications.user_id = auth.uid()
  );

-- Política de inserción:
-- Tanto administradores como residentes miembros pueden insertar notificaciones en su respectivo conjunto
DROP POLICY IF EXISTS "Permitir escritura para admin" ON public.notifications;
DROP POLICY IF EXISTS "notifications_insert_policy" ON public.notifications;

CREATE POLICY "notifications_insert_policy" ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = auth.uid() AND up.conjunto_id = notifications.conjunto_id
    )
    OR
    EXISTS (
      SELECT 1 FROM public.pwa_memberships m
      WHERE m.user_id = auth.uid() AND m.conjunto_id = notifications.conjunto_id AND m.status = 'activo'
    )
  );

-- Política de actualización (para marcar como leída leido = true)
DROP POLICY IF EXISTS "Permitir actualización" ON public.notifications;
DROP POLICY IF EXISTS "notifications_update_policy" ON public.notifications;

CREATE POLICY "notifications_update_policy" ON public.notifications
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = auth.uid() AND up.conjunto_id = notifications.conjunto_id
    )
    OR
    EXISTS (
      SELECT 1 FROM public.pwa_memberships m
      WHERE m.user_id = auth.uid() AND m.conjunto_id = notifications.conjunto_id AND m.status = 'activo'
    )
  );
