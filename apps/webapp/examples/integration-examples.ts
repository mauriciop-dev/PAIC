/**
 * Ejemplos de integración de notificaciones en cada módulo
 * Copiar estos patrones en los componentes existentes
 */

import { useNotificationTrigger } from '../hooks/useNotificationTrigger';

// ============================================
// EJEMPLO 1: Módulo Comunicados
// ============================================
export function ComunicadosView() {
  const { notifyComunicado } = useNotificationTrigger(conjuntoId);
  
  const handleCreateComunicado = async (comunicado: any) => {
    // Guardar comunicado en BD
    const { data, error } = await supabase
      .from('comunicados')
      .insert(comunicado)
      .select()
      .single();
    
    if (!error && data) {
      // Enviar notificación a todos los residentes
      await notifyComunicado(
        `Nuevo comunicado: ${comunicado.titulo}`,
        `El administrador publicó un nuevo comunicado: ${comunicado.titulo}`,
        null // null = todos los residentes
      );
    }
  };
  
  return <div>...</div>;
}

// ============================================
// EJEMPLO 2: Módulo Reservas (Admin → Usuario)
// ============================================
export function ReservasAdminView() {
  const { notifyReserva } = useNotificationTrigger(conjuntoId);
  
  const handleConfirmarReserva = async (reserva: any) => {
    // Actualizar estado de reserva
    await supabase
      .from('reservas')
      .update({ estado: 'confirmada' })
      .eq('id', reserva.id);
    
    // Notificar al usuario
    await notifyReserva(
      `Reserva confirmada`,
      `Tu reserva en ${reserva.area} para el ${reserva.fecha} ha sido confirmada`,
      reserva.user_id, // Usuario específico
      { reservaId: reserva.id, area: reserva.area }
    );
  };
  
  return <div>...</div>;
}

// ============================================
// EJEMPLO 3: Módulo Reservas (Usuario → Admin)
// ============================================
export function ReservasUsuarioView() {
  const { notifyReserva } = useNotificationTrigger(conjuntoId);
  
  const handleCrearReserva = async (reserva: any) => {
    // Crear reserva
    await supabase
      .from('reservas')
      .insert(reserva);
    
    // Notificar al administrador
    await notifyReserva(
      `Nueva solicitud de reserva`,
      `El residente ${reserva.user_name} solicitó reserva en ${reserva.area}`,
      adminId, // ID del admin
      { reservaId: reserva.id, userId: reserva.user_id }
    );
  };
  
  return <div>...</div>;
}

// ============================================
// EJEMPLO 4: Módulo PQR (Admin → Usuario)
// ============================================
export function PQRAdminView() {
  const { notifyPQR } = useNotificationTrigger(conjuntoId);
  
  const handleResponderPQR = async (pqr: any, respuesta: string) => {
    // Actualizar PQR
    await supabase
      .from('pqrs')
      .update({ 
        respuesta,
        estado: 'respondida'
      })
      .eq('id', pqr.id);
    
    // Notificar al usuario
    await notifyPQR(
      `Respuesta a tu PQR`,
      `Tu PQR "${pqr.titulo}" ha sido respondida por el administrador`,
      pqr.user_id,
      { pqrId: pqr.id }
    );
  };
  
  return <div>...</div>;
}

// ============================================
// EJEMPLO 5: Módulo PQR (Usuario → Admin)
// ============================================
export function PQRUsuarioView() {
  const { notifyPQR } = useNotificationTrigger(conjuntoId);
  
  const handleCrearPQR = async (pqr: any) => {
    // Crear PQR
    await supabase
      .from('pqrs')
      .insert(pqr);
    
    // Notificar al administrador
    await notifyPQR(
      `Nuevo PQR recibido`,
      `El residente ${pqr.user_name} ha creado un PQR: ${pqr.titulo}`,
      adminId,
      { pqrId: pqr.id, userId: pqr.user_id }
    );
  };
  
  return <div>...</div>;
}

// ============================================
// EJEMPLO 6: Módulo Documentos
// ============================================
export function DocumentosAdminView() {
  const { notifyDocumento } = useNotificationTrigger(conjuntoId);
  
  const handleSubirDocumento = async (documento: any) => {
    // Subir documento
    await supabase
      .from('documentos')
      .insert(documento);
    
    // Notificar a todos
    await notifyDocumento(
      `Nuevo documento disponible`,
      `Se ha publicado un nuevo documento: ${documento.nombre}`,
      null
    );
  };
  
  return <div>...</div>;
}

// ============================================
// EJEMPLO 7: Módulo Portería (Portero → Usuario)
// ============================================
export function PorteriaAdminView() {
  const { notifyPorteria } = useNotificationTrigger(conjuntoId);
  
  const handleRegistrarVisitante = async (visita: any) => {
    // Registrar visita
    await supabase
      .from('visitas')
      .insert(visita);
    
    // Notificar al residente
    await notifyPorteria(
      `Visitante registrado`,
      `Se ha registrado la visita de ${visita.nombre_visitante} a tu apartamento`,
      visita.user_id,
      { visitaId: visita.id, visitante: visita.nombre_visitante }
    );
  };
  
  const handleRegistrarPaquete = async (paquete: any) => {
    // Registrar paquete
    await supabase
      .from('paquetes')
      .insert(paquete);
    
    // Notificar al residente
    await notifyPorteria(
      `Paquete recibido`,
      `Has recibido un paquete de ${paquete.remitente}`,
      paquete.user_id,
      { paqueteId: paquete.id }
    );
  };
  
  return <div>...</div>;
}

// ============================================
// EJEMPLO 8: Módulo Portería (Usuario → Portero)
// ============================================
export function PorteriaUsuarioView() {
  const { notifyPorteria } = useNotificationTrigger(conjuntoId);
  
  const handleAprobarIngreso = async (visita: any) => {
    // Actualizar estado
    await supabase
      .from('visitas')
      .update({ estado: 'aprobado' })
      .eq('id', visita.id);
    
    // Notificar al portero
    await notifyPorteria(
      `Ingreso aprobado`,
      `El residente aprobó el ingreso de ${visita.nombre_visitante}`,
      porteroId,
      { visitaId: visita.id, visitante: visita.nombre_visitante }
    );
  };
  
  return <div>...</div>;
}

// ============================================
// EJEMPLO 9: Módulo Directorio
// ============================================
export function DirectorioAdminView() {
  const { notifyDirectorio } = useNotificationTrigger(conjuntoId);
  
  const handleCrearContacto = async (contacto: any) => {
    // Crear contacto
    await supabase
      .from('directorio')
      .insert(contacto);
    
    // Notificar a todos
    await notifyDirectorio(
      `Nuevo contacto en directorio`,
      `Se ha agregado un nuevo contacto: ${contacto.nombre}`,
      null
    );
  };
  
  return <div>...</div>;
}

// ============================================
// EJEMPLO 10: Módulo Votaciones
// ============================================
export function VotacionesAdminView() {
  const { notifyVotacion } = useNotificationTrigger(conjuntoId);
  
  const handleCrearVotacion = async (votacion: any) => {
    // Crear votación
    await supabase
      .from('votaciones')
      .insert(votacion);
    
    // Notificar a todos
    await notifyVotacion(
      `Nueva votación abierta`,
      `Se ha abierto una nueva votación: ${votacion.titulo}`,
      null,
      { votacionId: votacion.id }
    );
  };
  
  return <div>...</div>;
}
