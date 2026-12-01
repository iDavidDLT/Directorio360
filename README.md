# Directorio360

Administración MVC de identidades y accesos para el core aprobado. La implementación actual está en [`laravel/`](laravel/README.md): **Laravel + Bootstrap + React + TypeScript**. El servidor compara el perfil esperado de cada cuenta con seis datos observados, calcula el riesgo y publica el diagnóstico mediante una API JSON.

**Aplicación pública:** https://directorio360-laravel.onrender.com
**API de ejemplo:** https://directorio360-laravel.onrender.com/api/cuentas/atorres/evaluacion

## Abrir y ejecutar

Abre esta carpeta en Visual Studio Code y entra en `laravel/`. Allí están `app/` (modelo, controladores y core), `routes/web.php` (rutas y API), `resources/js/` (React, TypeScript y mixin) y `resources/views/` (vista Blade). Los comandos de instalación, pruebas y despliegue están en [laravel/README.md](laravel/README.md).

El despliegue usa PostgreSQL administrado en Render. La base no está integrada en Git. Los secretos (`DATABASE_URL`, `APP_KEY` y tokens de administración) se configuran como variables de entorno en Render. La rama `main` conserva la versión anterior en Flask para mantener activo su servicio; esta rama contiene la versión nueva sin el código Flask.

El servicio y la base usan recursos gratuitos. La base actual caduca el **5 de diciembre de 2026**, según Render: hay que migrar los datos o cambiar el plan antes de esa fecha para conservar el servicio.
