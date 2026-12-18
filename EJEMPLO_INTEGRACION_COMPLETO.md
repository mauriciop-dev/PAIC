# Ejemplo Completo de Integración - Módulo Comunicados

## Archivo Original (Sin Notificaciones)

```typescript
// apps/webapp/components/views/ComunicacionesView.tsx

import React, { useState } from 'react';
import { supabase } from '../../services/supabaseClient';

export function ComunicacionesView() {
  const [comunicados, setComunicados] = useState([]);
  const [nuevoComunicado, setNuevoComunicado] = useState('');

  const handleGuardar = async () => {
    const { data, error } = await supabase
      .from('comunicados')
      .insert({
        titulo: nuevoComunicado,
        conjunto_id: conjuntoId
      });
    
    if (!error) {
      // Actualizar lista
      setComunicados([...comunicados, data]);
    }
  };

  return (
    <div>
      <h1>Comunicados</h1>
      <input 
        value={nuevoComunicado} 
        onChange={e => setNuevoComunicado(e.target.value)}
      />
      <button onClick={handleGuardar}>Guardar</button>
    </div>
  );
}
```

## Archivo Mejorado (Con Notificaciones)

```typescript
// apps/webapp/components/views/ComunicacionesView.tsx

import React, { useState, useEffect } from 'react';
import { supabase } from '../../services/supabaseClient';
import { useNotificationTrigger } from '../../hooks/useNotificationTrigger';
import { useNotifications } from '../../hooks/useNotifications';
import { ModuleBadgeEnhanced } from '../ModuleBadgeEnhanced';

export function ComunicacionesView({ conjuntoId }) {
  const [comunicados, setComunicados] = useState([]);
  const [nuevoComunicado, setNuevoComunicado] = useState('');
  const [loading, setLoading] = useState(false);
  
  // Hooks de notificaciones
  const { notifyComunicado } = useNotificationTrigger(conjuntoId);
  const { unreadCounts, markAsRead } = useNotifications(conjuntoId);
  
  const unreadCount = unreadCounts.comunicado || 0;

  useEffect(() => {
    cargarComunicados();
  }, [conjuntoId]);

  const cargarComunicados = async () => {
    const { data } = await supabase
      .from('comunicados')
      .select('*')
      .eq('conjunto_id', conjuntoId)
      .order('created_at', { ascending: false });
    
    setComunicados(data || []);
  };

  const handleGuardar = async () => {
    setLoading(true);
    try {
      // 1. Guardar comunicado
      const { data, error } = await supabase
        .from('comunicados')
        .insert({
          titulo: nuevoComunicado,
          conjunto_id: conjuntoId,
          created_at: new Date().toISOString()
        })
        .select()
        .single();
      
      if (error) throw error;
      
      // 2. Enviar notificación (NUEVO)
      await notifyComunicado(
        `Nuevo comunicado: ${data.titulo}`,
        `El administrador publicó un nuevo comunicado`,
        null // null = todos los residentes
      );
      
      // 3. Actualizar UI
      setComunicados([data, ...comunicados]);
      setNuevoComunicado('');
      
      // 4. Mostrar feedback al usuario
      alert('Comunicado publicado y notificación enviada');
      
    } catch (error) {
      console.error('Error guardando comunicado:', error);
      alert('Error al guardar');
    } finally {
      setLoading(false);
    }
  };

  const handleVerComunicado = async (comunicado) => {
    // Marcar como leído
    await markAsRead(comunicado.id);
    
    // Navegar al detalle
    // ...
  };

  return (
    <div className="p-4">
      {/* Header con badge */}
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">
          <ModuleBadgeEnhanced 
            tipo="comunicado" 
            conjuntoId={conjuntoId} 
            label="Comunicados" 
          />
        </h1>
        {unreadCount > 0 && (
          <span className="text-sm text-gray-500">
            {unreadCount} sin leer
          </span>
        )}
      </div>

      {/* Formulario -->
      <div className="mb-6 p-4 bg-gray-50 rounded-lg">
        <input
          value={nuevoComunicado}
          onChange={e => setNuevoComunicado(e.target.value)}
          placeholder="Escribe un nuevo comunicado..."
          className="w-full p-2 border rounded mb-2"
          disabled={loading}
        />
        <button
          onClick={handleGuardar}
          disabled={loading || !nuevoComunicado}
          className="bg-blue-600 text-white px-4 py-2 rounded"
        >
          {loading ? 'Publicando...' : 'Publicar Comunicado'}
        </button>
      </div>

      {/* Lista de comunicados -->
      <div className="space-y-3">
        {comunicados.map(comunicado => (
          <div
            key={comunicado.id}
            onClick={() => handleVerComunicado(comunicado)}
            className="p-4 border rounded-lg hover:bg-gray-50 cursor-pointer"
          >
            <h3 className="font-semibold">{comunicado.titulo}</h3>
            <p className="text-sm text-gray-500">
              {new Date(comunicado.created_at).toLocaleDateString()}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
```

## Cambios Clave

### 1. Importaciones Nuevas
```typescript
import { useNotificationTrigger } from '../../hooks/useNotificationTrigger';
import { useNotifications } from '../../hooks/useNotifications';
import { ModuleBadgeEnhanced } from '../ModuleBadgeEnhanced';
```

### 2. Hooks Nuevos
```typescript
const { notifyComunicado } = useNotificationTrigger(conjuntoId);
const { unreadCounts, markAsRead } = useNotifications(conjuntoId);
```

### 3. Envío de Notificación
```typescript
await notifyComunicado(
  `Nuevo comunicado: ${data.titulo}`,
  `El administrador publicó un nuevo comunicado`,
  null
);
```

### 4. Badge en UI
```typescript
<ModuleBadgeEnhanced 
  tipo="comunicado" 
  conjuntoId={conjuntoId} 
  label="Comunicados" 
/>
```

## Resultado

Después de esta integración:
- ✅ Los usuarios reciben notificación push al crear comunicado
- ✅ Badge se actualiza en tiempo real
- ✅ Notificaciones aparecen en PWA del celular
- ✅ Admin puede ver cuántos no leídos hay
- ✅ Todo funciona sin cambiar la lógica existente

## Tiempo de Implementación

**~15 minutos por módulo**

1. Importar hooks (2 min)
2. Inicializar hooks (2 min)
3. Agregar llamada a notify* (5 min)
4. Agregar ModuleBadge (3 min)
5. Probar (3 min)

¡Fácil y rápido!
