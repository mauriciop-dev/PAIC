# Nuevo Manifest.json para PAIC

Se debe actualizar el manifest.json con el siguiente contenido:

```json
{
  "name": "PAIC - Plataforma de Administración Inteligente de Copropiedades",
  "short_name": "PAIC",
  "description": "Solución integral para la gestión y administración inteligente de copropiedades",
  "start_url": "/",
  "scope": "/",
  "display": "standalone",
  "orientation": "any",
  "background_color": "#f0fdf4",
  "theme_color": "#16a34a",
  "lang": "es-CO",
  "categories": ["productivity", "utilities"],
  "icons": [
    {
      "src": "android-icon-192x192.png",
      "sizes": "192x192",
      "type": "image/png",
      "purpose": "any maskable"
    },
    {
      "src": "android-icon-512x512.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "any maskable"
    }
  ],
  "shortcuts": [
    {
      "name": "Comunicados",
      "short_name": "Comunicados",
      "description": "Ver comunicados del conjunto",
      "url": "/?module=comunicados"
    },
    {
      "name": "Reservas",
      "short_name": "Reservas",
      "description": "Gestionar reservas de áreas comunes",
      "url": "/?module=reservas"
    },
    {
      "name": "Portería",
      "short_name": "Portería",
      "description": "Ver visitas y paquetes",
      "url": "/?module=porteria"
    }
  ]
}
```
