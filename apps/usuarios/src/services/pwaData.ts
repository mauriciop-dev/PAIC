import { supabase, type PwaMembership } from './pwaAuth';

export interface Communication { id: string; title: string; body: string; attachment_url: string | null; published_at: string | null; }
export interface AccountStatus { apartment: string; status: string; balance: number; observations: string | null; updated_at: string; }
export interface PwaReservation { id: string; area_name: string; reservation_date: string; start_time: string; end_time: string; status: string; payment_proof_url: string; }
export interface GateEvent { id: number; apartment: string; courier?: string; tracking_number?: string | null; visitor_name?: string; status: string; date?: string; entry_time?: string; received_date?: string | null; }
export interface VisitAuthorization { id: string; visitor_name: string; visitor_phone?: string | null; visit_date: string; notes?: string | null; status: string; created_at: string; }
export interface Pqr { id: string; type: string; title: string; description: string; status: string; response_title?: string | null; response_body?: string | null; response_attachment_url?: string | null; created_at: string; }
export interface PwaDocument { id: string; category: string; name: string; description?: string | null; file_url: string; }
export interface DirectoryEntry { id: string; category: string; entity_name: string; phone: string; }
export interface PwaVote { id: string; title: string; description: string | null; questions: Array<{ id: string; question: string; options: Array<{ id: string; label: string }> }> }

function requireClient() { if (!supabase) throw new Error('Supabase no está configurado.'); return supabase; }

export async function loadPwaData(membership: PwaMembership) {
  const client = requireClient();
  const [communications, account, reservations, packages, visitors, pqrs, documents, directories, votes, authorizations] = await Promise.all([
    client.from('pwa_communications').select('id,title,body,attachment_url,published_at').eq('conjunto_id', membership.conjunto_id).eq('status', 'publicado').order('published_at', { ascending: false }),
    client.from('pwa_account_status').select('apartment,status,balance,observations,updated_at').eq('conjunto_id', membership.conjunto_id).eq('apartment', membership.apartment).maybeSingle(),
    client.from('pwa_reservations').select('id,area_name,reservation_date,start_time,end_time,status,payment_proof_url').eq('user_id', membership.user_id).order('reservation_date', { ascending: true }),
    client.from('package_logs').select('id,apartment,courier,tracking_number,status,received_date').eq('conjunto_id', membership.conjunto_id).eq('apartment', membership.apartment).order('received_date', { ascending: false }),
    client.from('visitor_logs').select('id,apartment,visitor_name,status,date,entry_time').eq('conjunto_id', membership.conjunto_id).eq('apartment', membership.apartment).order('date', { ascending: false }),
    client.from('pwa_pqrs').select('id,type,title,description,status,response_title,response_body,response_attachment_url,created_at').eq('user_id', membership.user_id).order('created_at', { ascending: false }),
    client.from('pwa_documents').select('id,category,name,description,file_url').eq('conjunto_id', membership.conjunto_id).order('category'),
    client.from('pwa_directories').select('id,category,entity_name,phone').eq('conjunto_id', membership.conjunto_id).order('category'),
    membership.role === 'residente_principal' ? client.from('pwa_votes').select('id,title,description,pwa_vote_questions(id,question,pwa_vote_options(id,label))').eq('conjunto_id', membership.conjunto_id).eq('status', 'publicada') : Promise.resolve({ data: [], error: null }),
    client.from('pwa_visit_authorizations').select('id,visitor_name,visitor_phone,visit_date,notes,status,created_at').eq('user_id', membership.user_id).order('created_at', { ascending: false }),
  ]);
  const error = communications.error || account.error || reservations.error || pqrs.error || documents.error || directories.error || votes.error || authorizations.error;
  if (error) throw error;
  const [safeCommunications, safePqrs, safeDocuments, safeReservations] = await Promise.all([
    Promise.all(((communications.data || []) as Communication[]).map(async (item) => ({ ...item, attachment_url: await getPwaAttachmentUrl(item.attachment_url) }))),
    Promise.all(((pqrs.data || []) as Pqr[]).map(async (item) => ({ ...item, response_attachment_url: item.response_attachment_url?.startsWith('http') ? item.response_attachment_url : await getPwaAttachmentUrl(item.response_attachment_url) }))),
    Promise.all(((documents.data || []) as PwaDocument[]).map(async (item) => ({ ...item, file_url: item.file_url.startsWith('http') ? item.file_url : (await getPwaAttachmentUrl(item.file_url)) || item.file_url }))),
    Promise.all(((reservations.data || []) as PwaReservation[]).map(async (item) => ({ ...item, payment_proof_url: item.payment_proof_url.startsWith('http') ? item.payment_proof_url : (await getPwaAttachmentUrl(item.payment_proof_url)) || item.payment_proof_url }))),
  ]);
  return { communications: safeCommunications, account: account.data as AccountStatus | null, reservations: safeReservations, packages: (packages.data || []) as GateEvent[], visitors: (visitors.data || []) as GateEvent[], authorizations: (authorizations.data || []) as VisitAuthorization[], pqrs: safePqrs, documents: safeDocuments, directories: (directories.data || []) as DirectoryEntry[], votes: (votes.data || []).map((vote: any) => ({ ...vote, questions: (vote.pwa_vote_questions || []).map((q: any) => ({ ...q, options: q.pwa_vote_options || [] })) })) as PwaVote[] };
}

export async function uploadPwaAttachment(file: File, userId: string) { if (!supabase) throw new Error('Supabase no está configurado.'); const path = `${userId}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`; const { error } = await supabase.storage.from('pwa-attachments').upload(path, file, { contentType: file.type, upsert: false }); if (error) throw error; return path; }
export async function getPwaAttachmentUrl(path: string | null | undefined) {
  if (!supabase || !path) return null;
  if (path.startsWith('http')) return path;
  const { data, error } = await supabase.storage.from('pwa-attachments').createSignedUrl(path, 3600);
  return error ? path : data.signedUrl;
}
export async function createPqr(input: { conjuntoId: string; apartment: string; userId: string; type: string; title: string; description: string; attachmentUrl?: string | null }) { if (!supabase) throw new Error('Supabase no está configurado.'); const { data, error } = await supabase.from('pwa_pqrs').insert({ conjunto_id: input.conjuntoId, apartment: input.apartment, user_id: input.userId, type: input.type, title: input.title, description: input.description, attachment_url: input.attachmentUrl || null }).select('id').single(); if (error) throw error;
  // Notificar a admin (push)
  await supabase.functions.invoke('send-pwa-push', { body: { conjuntoId: input.conjuntoId, destinatarioRol: 'admin', title: 'Nueva PQR recibida', body: `${input.title} (Apto ${input.apartment})`, type: 'pqr', id: data.id, url: `/pqrs/${data.id}` } });
  // Registrar en tabla central de notificaciones (badge WebApp admin)
  await supabase.from('notifications').insert({
    conjunto_id: input.conjuntoId,
    user_id: null,
    destinatario_rol: 'admin',
    tipo: 'pqr',
    titulo: 'Nueva PQR recibida',
    cuerpo: `${input.title} (Apto ${input.apartment})`,
    referencia_recurso: data.id,
    tipo_recurso: 'pqr',
    url: `/pqrs/${data.id}`,
    leido: false,
    creado_at: new Date().toISOString()
  });
  return data; }
export async function answerVote(voteId: string, questionId: string, optionId: string, userId: string) { if (!supabase) throw new Error('Supabase no está configurado.'); const { error } = await supabase.from('pwa_vote_answers').insert({ vote_id: voteId, question_id: questionId, option_id: optionId, user_id: userId }); if (error) throw error; }
export async function createReservation(input: { conjuntoId: string; apartment: string; userId: string; areaName: string; date: string; startTime: string; endTime: string; paymentProofPath: string }) { if (!supabase) throw new Error('Supabase no está configurado.'); const { data, error } = await supabase.rpc('pwa_create_reservation', { target_conjunto: input.conjuntoId, target_apartment: input.apartment, target_area: input.areaName, target_date: input.date, target_start: input.startTime, target_end: input.endTime, target_payment_proof: input.paymentProofPath }); if (error) throw error;
  // Notificar a admin
  await supabase.functions.invoke('send-pwa-push', { body: { conjuntoId: input.conjuntoId, destinatarioRol: 'admin', title: 'Nueva reserva solicitada', body: `Reserva para ${input.areaName} el ${input.date} (Apto ${input.apartment})`, type: 'reserva', id: data, url: `/reservas/${data}` } });
  // Registrar en tabla central de notificaciones (badge WebApp admin)
  await supabase.from('notifications').insert({
    conjunto_id: input.conjuntoId,
    user_id: null,
    destinatario_rol: 'admin',
    tipo: 'reserva',
    titulo: 'Nueva reserva solicitada',
    cuerpo: `Reserva para ${input.areaName} el ${input.date} (Apto ${input.apartment})`,
    referencia_recurso: String(data),
    tipo_recurso: 'reserva',
    url: `/reservas/${data}`,
    leido: false,
    creado_at: new Date().toISOString()
  });
  return data; }
export async function createVisitAuthorization(input: { conjuntoId: string; apartment: string; userId: string; visitorName: string; visitorPhone: string; visitDate: string; notes: string }) { if (!supabase) throw new Error('Supabase no está configurado.'); const { data, error } = await supabase.from('pwa_visit_authorizations').insert({ conjunto_id: input.conjuntoId, apartment: input.apartment, user_id: input.userId, visitor_name: input.visitorName, visitor_phone: input.visitorPhone || null, visit_date: input.visitDate, notes: input.notes || null }).select('id').single(); if (error) throw error;
  // Notificar a portería/admin
  await supabase.functions.invoke('send-pwa-push', { body: { conjuntoId: input.conjuntoId, destinatarioRol: 'admin', title: 'Nueva autorización de visita', body: `${input.visitorName} para Apto ${input.apartment} el ${input.visitDate}`, type: 'porteria', id: data.id, url: `/visitantes/${data.id}` } });
  // Registrar en tabla central de notificaciones (badge WebApp admin/portería)
  await supabase.from('notifications').insert({
    conjunto_id: input.conjuntoId,
    user_id: null,
    destinatario_rol: 'admin',
    tipo: 'porteria',
    titulo: 'Nueva autorización de visita',
    cuerpo: `${input.visitorName} para Apto ${input.apartment} el ${input.visitDate}`,
    referencia_recurso: data.id,
    tipo_recurso: 'porteria',
    url: `/visitantes/${data.id}`,
    leido: false,
    creado_at: new Date().toISOString()
  });
  return data; }

export async function updateVisitorLogStatus(input: { conjuntoId: string; logId: number; status: 'Aprobado' | 'Rechazado'; userId: string }) { if (!supabase) throw new Error('Supabase no está configurado.'); const now = new Date().toTimeString().slice(0,5); const updates = input.status === 'Aprobado' ? { status: 'Ingresó', entry_time: now } : { status: 'Rechazado' }; const { error } = await supabase.from('visitor_logs').update(updates).eq('conjunto_id', input.conjuntoId).eq('id', input.logId); if (error) throw error;
  // Notificar a portería (tabla central de notificaciones)
  const { data: log } = await supabase.from('visitor_logs').select('apartment,visitor_name').eq('id', input.logId).single();
  const title = input.status === 'Aprobado' ? 'Visita aprobada' : 'Visita rechazada';
  const body = log ? `${log.visitor_name || 'Visitante'} - Apto ${log.apartment}` : `Visita ${input.status.toLowerCase()}`;
  await supabase.from('notifications').insert({
    conjunto_id: input.conjuntoId,
    user_id: null,
    tipo: 'porteria',
    titulo: title,
    cuerpo: body,
    referencia_recurso: String(input.logId),
    tipo_recurso: 'porteria',
    url: `/visitantes/${input.logId}`,
    leido: false,
    creado_at: new Date().toISOString()
  });
  return updates; }
export async function inviteAdditionalUser(membershipId: string, email: string) { if (!supabase) throw new Error('Supabase no está configurado.'); const { error } = await supabase.rpc('pwa_create_invitation', { target_membership: membershipId, target_email: email }); if (error) throw error; const appUrl = window.location.origin; const emailResult = await supabase.functions.invoke('send-email', { body: { to: [email], subject: 'Invitación a PAIC Residentes', html: `<h2>Has sido invitado a PAIC Residentes</h2><p>Usa tu cuenta de Google para ingresar a la aplicación.</p><p><a href="${appUrl}">Abrir PAIC Residentes</a></p>` } }); if (emailResult.error) throw emailResult.error; }
