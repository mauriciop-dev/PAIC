/**
 * Hook para manejar notificaciones en tiempo real en WebApp y PWA
 * Archivo: apps/webapp/hooks/useNotifications.ts
 */

import { useEffect, useState, useCallback, useRef, useId } from 'react';
import { supabase } from '../services/supabaseClient';
import {
  NotificationType,
  sendNotification,
  markAsRead,
  markAllAsReadByModule,
} from '../services/notificationService';

export interface NotificationItem {
  id: string;
  conjunto_id: string;
  user_id: string | null;
  destinatario_rol?: 'admin' | 'resident' | 'all';
  tipo: NotificationType;
  titulo: string;
  cuerpo: string;
  referencia_recurso?: string | null;
  referenciaRecurso?: string | null;
  tipo_recurso?: NotificationType | null;
  tipoRecurso?: NotificationType | null;
  leido: boolean;
  creado_at: string;
  url?: string;
}

const DEFAULT_COUNTS: Record<NotificationType, number> = {
  comunicado: 0,
  reserva: 0,
  pqr: 0,
  documento: 0,
  votacion: 0,
  directorio: 0,
  porteria: 0,
  visitante: 0,
  paquete: 0,
};

export function useNotifications(
  conjuntoId: string, 
  userId?: string | null,
  destinatarioRol: 'admin' | 'resident' | 'all' = 'admin'
) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCounts, setUnreadCounts] = useState<Record<NotificationType, number>>({ ...DEFAULT_COUNTS });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const channelRef = useRef<any>(null);
  const instanceId = useId();

  // Cargar notificaciones no leídas desde la base de datos
  const loadNotifications = useCallback(async () => {
    if (!conjuntoId) return;

    try {
      setLoading(true);
      let query = supabase
        .from('notifications')
        .select('*')
        .eq('conjunto_id', conjuntoId)
        .eq('leido', false)
        .order('creado_at', { ascending: false })
        .limit(100);

      const { data, error: fetchError } = await query;

      if (fetchError) throw fetchError;

      // Filtrar por destinatario:
      // 1. Rol (admin vs resident vs all)
      // 2. Usuario específico o masiva (user_id null)
      const filtered = (data || []).filter((notif: any) => {
        if (destinatarioRol && destinatarioRol !== 'all' && notif.destinatario_rol && notif.destinatario_rol !== 'all') {
          if (notif.destinatario_rol !== destinatarioRol) return false;
        }
        if (userId) {
          return notif.user_id === null || notif.user_id === userId;
        }
        return true;
      });

      setNotifications(filtered);

      // Contar por tipo
      const counts: Record<NotificationType, number> = { ...DEFAULT_COUNTS };
      filtered.forEach((notif: any) => {
        const t = notif.tipo as NotificationType;
        if (counts[t] !== undefined) {
          counts[t] += 1;
        }
      });

      setUnreadCounts(counts);
      setError(null);
    } catch (err) {
      console.error('Error cargando notificaciones:', err);
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [conjuntoId, userId, destinatarioRol]);

  // Actualizar badge de la app si está soportado por el navegador
  const updateAppBadge = useCallback(async (counts: Record<NotificationType, number>) => {
    try {
      const totalUnread = Object.values(counts).reduce((sum, count) => sum + count, 0);
      if (typeof navigator !== 'undefined' && 'setAppBadge' in navigator) {
        if (totalUnread > 0) {
          await (navigator as any).setAppBadge(totalUnread);
        } else {
          await (navigator as any).clearAppBadge?.() || (navigator as any).setAppBadge(0);
        }
      }
    } catch {
      // Ignorar si el navegador no permite setAppBadge
    }
  }, []);

  // Suscribirse a cambios en tiempo real
  useEffect(() => {
    if (!conjuntoId) return;

    // Cargar notificaciones al montar
    void loadNotifications();

    // Crear canal de Supabase Realtime único por instancia para evitar colisiones entre componentes
    const channelName = `notifications:${conjuntoId}:${instanceId}`;
    const channel = supabase.channel(channelName);
    channelRef.current = channel;

    channel
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `conjunto_id=eq.${conjuntoId}`
      }, (payload: any) => {
        if (payload.eventType === 'INSERT') {
          const newNotif = payload.new as NotificationItem;

          // Filtrar por rol
          if (destinatarioRol && destinatarioRol !== 'all' && newNotif.destinatario_rol && newNotif.destinatario_rol !== 'all') {
            if (newNotif.destinatario_rol !== destinatarioRol) return;
          }

          // Filtrar por destinatario usuario
          if (userId && newNotif.user_id !== null && newNotif.user_id !== userId) {
            return;
          }

          setNotifications(prev => [newNotif, ...prev.filter(n => n.id !== newNotif.id)]);
          setUnreadCounts(prev => {
            const nextCounts = {
              ...prev,
              [newNotif.tipo]: (prev[newNotif.tipo] || 0) + 1
            };
            void updateAppBadge(nextCounts);
            return nextCounts;
          });

          // Notificación del navegador si la pestaña está abierta y tiene permisos
          if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification(newNotif.titulo, {
                body: newNotif.cuerpo,
                icon: '/icon-192x192.png',
                badge: '/badge-72x72.png',
              });
            } catch {
              // Fallback silencioso si no se puede instanciar Notification
            }
          }
        }

        if (payload.eventType === 'UPDATE') {
          const updatedNotif = payload.new as NotificationItem;

          if (userId && updatedNotif.user_id !== null && updatedNotif.user_id !== userId) {
            return;
          }

          setNotifications(prev =>
            prev.map(n => (n.id === updatedNotif.id ? updatedNotif : n))
          );

          if (updatedNotif.leido) {
            setUnreadCounts(prev => {
              const nextCounts = {
                ...prev,
                [updatedNotif.tipo]: Math.max(0, (prev[updatedNotif.tipo] || 0) - 1)
              };
              void updateAppBadge(nextCounts);
              return nextCounts;
            });
          }
        }

        if (payload.eventType === 'DELETE') {
          const deletedId = payload.old?.id;
          if (deletedId) {
            setNotifications(prev => prev.filter(n => n.id !== deletedId));
          }
        }
      })
      .subscribe();

    channelRef.current = channel;

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [conjuntoId, userId, destinatarioRol, instanceId, loadNotifications, updateAppBadge]);

  // Marcar una notificación individual como leída
  const markAsReadCallback = useCallback(async (notificationId: string) => {
    try {
      await markAsRead([notificationId]);

      const target = notifications.find(n => n.id === notificationId);
      const affectedType = target?.tipo;

      setNotifications(prev =>
        prev.map(n => {
          if (n.id === notificationId) {
            return { ...n, leido: true };
          }
          return n;
        })
      );

      if (affectedType) {
        setUnreadCounts(prev => {
          const nextCounts = {
            ...prev,
            [affectedType]: Math.max(0, (prev[affectedType] || 0) - 1)
          };
          void updateAppBadge(nextCounts);
          return nextCounts;
        });
      }
    } catch (err) {
      console.error('Error marcando como leída:', err);
    }
  }, [notifications, updateAppBadge]);

  // Marcar todas las notificaciones de un módulo como leídas (ej. al abrir la pestaña PQRs o Reservas)
  const markModuleAsRead = useCallback(async (tipo: NotificationType) => {
    try {
      await markAllAsReadByModule(conjuntoId, tipo, destinatarioRol === 'all' ? 'admin' : destinatarioRol);

      setNotifications(prev =>
        prev.map(n => (n.tipo === tipo ? { ...n, leido: true } : n))
      );

      setUnreadCounts(prev => {
        const nextCounts = { ...prev, [tipo]: 0 };
        void updateAppBadge(nextCounts);
        return nextCounts;
      });
    } catch (err) {
      console.error(`Error marcando módulo ${tipo} como leído:`, err);
    }
  }, [conjuntoId, destinatarioRol, updateAppBadge]);

  // Marcar todas como leídas
  const markAllAsRead = useCallback(async (tipo?: NotificationType) => {
    if (tipo) {
      await markModuleAsRead(tipo);
    } else {
      const unreadIds = notifications.filter(n => !n.leido).map(n => n.id);
      if (unreadIds.length > 0) {
        await markAsRead(unreadIds);
      }
      setNotifications(prev => prev.map(n => ({ ...n, leido: true })));
      const resetCounts = { ...DEFAULT_COUNTS };
      setUnreadCounts(resetCounts);
      void updateAppBadge(resetCounts);
    }
  }, [notifications, markModuleAsRead, updateAppBadge]);

  // Enviar nueva notificación
  const sendNewNotification = useCallback(async (data: {
    tipo: NotificationType;
    titulo: string;
    cuerpo?: string;
    userId?: string | null;
    destinatarioRol?: 'admin' | 'resident' | 'all';
    referenciaRecurso?: string | null;
    tipoRecurso?: NotificationType | null;
    url?: string;
  }) => {
    return await sendNotification({
      conjuntoId,
      destinatarioRol: data.destinatarioRol || destinatarioRol,
      ...data,
    });
  }, [conjuntoId, destinatarioRol]);

  // Obtener contador para un tipo específico
  const getCountForType = useCallback((tipo: NotificationType) => {
    return unreadCounts[tipo] || 0;
  }, [unreadCounts]);

  return {
    notifications,
    unreadCounts,
    loading,
    error,
    markAsRead: markAsReadCallback,
    markModuleAsRead,
    markAllAsRead,
    sendNotification: sendNewNotification,
    getCountForType,
    refresh: loadNotifications,
  };
}
