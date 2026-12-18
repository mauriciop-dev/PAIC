import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push';

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (request) => {
  // Handle CORS preflight
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader) return new Response('Unauthorized', { status: 401, headers: corsHeaders });
    const token = authHeader.replace('Bearer ', '');
    const { data: caller } = await supabase.auth.getUser(token);
    if (!caller.user) return new Response('Unauthorized', { status: 401, headers: corsHeaders });

    const payload = await request.json();
    // Soportar formato legacy { payload: { conjuntoId: ... } }
    if (!payload.conjuntoId && payload.payload?.conjuntoId) {
      payload.conjuntoId = payload.payload.conjuntoId;
      payload.title = payload.title || payload.payload?.title;
      payload.body = payload.body || payload.payload?.body;
      payload.destinatarioRol = payload.destinatarioRol || payload.payload?.destinatarioRol;
    }
    if (!payload.conjuntoId) return new Response('conjuntoId is required', { status: 400, headers: corsHeaders });

    // Validar autorización: Administrador del conjunto o Residente activo del conjunto
    const { data: profile } = await supabase.from('user_profiles').select('role,conjunto_id').eq('id', caller.user.id).maybeSingle();
    const isAdmin = profile && ['trial', 'subscriber'].includes(profile.role) && profile.conjunto_id === payload.conjuntoId;

    let isResident = false;
    if (!isAdmin) {
      const { data: membership } = await supabase.from('pwa_memberships').select('conjunto_id').eq('user_id', caller.user.id).eq('conjunto_id', payload.conjuntoId).eq('status', 'activo').maybeSingle();
      isResident = Boolean(membership);
    }

    if (!isAdmin && !isResident) {
      return new Response('Forbidden', { status: 403, headers: corsHeaders });
    }

    const destinatarioRol = payload.destinatarioRol || 'resident';
    let subscriptions: any[] = [];

    if (destinatarioRol === 'admin') {
      // Destinatario: Administradores del conjunto
      const { data: adminProfiles } = await supabase
        .from('user_profiles')
        .select('id')
        .eq('conjunto_id', payload.conjuntoId)
        .in('role', ['trial', 'subscriber']);
      
      const adminIds = (adminProfiles || []).map((p: any) => p.id).filter((id: string) => !payload.userIds?.length || payload.userIds.includes(id));

      if (adminIds.length > 0) {
        // Consultar suscripciones push en ambas tablas (pwa_push_subscriptions y push_subscriptions)
        const [pwaSubs, adminSubs] = await Promise.all([
          supabase.from('pwa_push_subscriptions').select('subscription,user_id').in('user_id', adminIds),
          supabase.from('push_subscriptions').select('endpoint,p256dh,auth,user_id').in('user_id', adminIds)
        ]);

        const formattedAdminSubs = (adminSubs.data || []).map((s: any) => ({
          user_id: s.user_id,
          subscription: {
            endpoint: s.endpoint,
            keys: { p256dh: s.p256dh, auth: s.auth }
          }
        }));

        subscriptions = [...(pwaSubs.data || []), ...formattedAdminSubs];
      }
    } else {
      // Destinatario: Residentes del conjunto
      const { data: members, error: membersError } = await supabase
        .from('pwa_memberships')
        .select('user_id')
        .eq('conjunto_id', payload.conjuntoId)
        .eq('status', 'activo');
      
      if (membersError) throw membersError;
      const memberIds = (members || []).map((row: any) => row.user_id).filter((id: string) => !payload.userIds?.length || payload.userIds.includes(id));
      
      if (memberIds.length > 0) {
        const { data: subs, error: subsError } = await supabase
          .from('pwa_push_subscriptions')
          .select('subscription,user_id')
          .in('user_id', memberIds);
        if (subsError) throw subsError;
        subscriptions = subs || [];
      }
    }

    if (payload.dryRun) {
      return Response.json({
        total: subscriptions?.length || 0,
        destinatarioRol,
        sent: 0,
        failed: 0,
        removed: 0,
      }, { headers: corsHeaders });
    }

    const vapidSubject = Deno.env.get('VAPID_SUBJECT');
    const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY');
    const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY');
    if (!vapidSubject || !vapidPublicKey || !vapidPrivateKey) throw new Error('VAPID no está configurado.');
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

    const defaultTitle = destinatarioRol === 'admin' ? 'PAIC Administración' : 'PAIC Residentes';
    const defaultIcon = destinatarioRol === 'admin' ? '/icon-192x192.png' : '/logo-paic.png';
    const defaultBadge = destinatarioRol === 'admin' ? '/badge-72x72.png' : '/badge-paic.png';

    const result = await Promise.allSettled((subscriptions || []).map((row) => webpush.sendNotification(row.subscription, JSON.stringify({
      title: payload.title || defaultTitle,
      body: payload.body || '',
      type: payload.type || 'default',
      id: payload.id || 'default',
      url: payload.url || '/',
      icon: payload.icon || defaultIcon,
      badge: payload.badge || defaultBadge,
      data: {
        url: payload.url || '/',
        type: payload.type || 'default',
        id: payload.id || 'default',
        destinatarioRol
      }
    }))));

    const expired = (subscriptions || []).filter((_, index) => {
      if (result[index].status !== 'rejected') return false;
      const statusCode = (result[index] as PromiseRejectedResult).reason?.statusCode;
      return statusCode === 404 || statusCode === 410;
    }).map((row) => row.user_id);

    if (expired.length) {
      await Promise.all([
        supabase.from('pwa_push_subscriptions').delete().in('user_id', expired),
        supabase.from('push_subscriptions').delete().in('user_id', expired)
      ]);
    }

    return Response.json({
      total: subscriptions?.length || 0,
      destinatarioRol,
      sent: result.filter((item) => item.status === 'fulfilled').length,
      failed: result.filter((item) => item.status === 'rejected').length,
      removed: expired.length,
    }, { headers: corsHeaders });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Push failed' }, { status: 500, headers: corsHeaders });
  }
});