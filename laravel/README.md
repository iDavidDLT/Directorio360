# Directorio360 · Laravel + React

Administración MVC de identidades y accesos. Laravel 13 valida, guarda y evalúa cuentas; React 19 con TypeScript presenta el comparador y los formularios; Bootstrap 5 aporta la cuadrícula, tablas y controles. PostgreSQL en Render conserva los datos. Para desarrollo local se puede usar SQLite.

## Core

`app/Services/EvaluationService.php` compara seis criterios de cada cuenta: departamento, cargo, estado, grupo del área, acceso al portal y permiso extra de reportes. Devuelve la diferencia, su motivo, severidad y el riesgo mayor. Una cuenta deshabilitada que conserva grupos genera una alerta crítica. `GET /api/cuentas/{usuario}/evaluacion` entrega el mismo resultado en JSON.

| Capa | Archivos principales | Función |
|---|---|---|
| Modelo | `app/Models/`, `app/Services/EvaluationService.php` | Relaciones y reglas del core. |
| Controlador | `app/Http/Controllers/`, `routes/web.php` | Sesiones, permisos, validaciones y API. |
| Vista | `resources/views/directory.blade.php`, `resources/js/` | Blade sirve el HTML inicial; React/TypeScript muestra y edita los datos con Bootstrap. |

`resources/js/api.ts` contiene un **mixin de TypeScript**, `WithJsonRequests`, usado por `DirectoryApi` y `AdminApi` para compartir peticiones JSON, token CSRF y manejo de errores. No calcula el riesgo: esa regla se mantiene en Laravel.

## Roles y solicitudes

El visitante consulta el comparador. El lector inicia sesión, solicita una cuenta y ve su estado. El administrador crea lectores, gestiona cuentas y aprueba o rechaza solicitudes. Al aprobar, se crea un registro deshabilitado con datos observados pendientes de verificación. La aplicación representa un directorio académico: no aprovisiona Active Directory.

La validación de datos sensibles ocurre en el servidor. `AccountController::fields` y `RequestController::store` comprueban el formato y unicidad del usuario y que `role_id` pertenezca a `department_id`. React filtra el selector de cargos para ayudar al usuario, pero una petición manipulada también se rechaza con HTTP 422. Laravel protege las escrituras con CSRF y rutas por rol.

## Ejecutar en Windows

Requiere PHP 8.4, Composer, Node.js y npm. Desde esta carpeta:

```powershell
composer install
npm ci
npm run build
Copy-Item .env.example .env
New-Item database/database.sqlite -ItemType File
php artisan key:generate
php artisan migrate --seed
php artisan serve --host=127.0.0.1 --port=8000
```

Abre `http://127.0.0.1:8000`. El primer ingreso permite crear el administrador; la contraseña debe tener al menos 12 caracteres. En Render se exige `ADMIN_SETUP_TOKEN` para esa instalación inicial. El administrador anterior de la versión Flask permanece en `app_users`, pero sus hashes `scrypt` no son compatibles con bcrypt de Laravel: debe restablecer la clave con `ADMIN_RECOVERY_TOKEN` una vez en la nueva versión. Los lectores anteriores también necesitan que el administrador restablezca sus claves. No se guardan contraseñas en Git.

Para repetir las verificaciones:

```powershell
php artisan test
npm run build
```

## Despliegue

`Dockerfile` compila los recursos React/TypeScript y ejecuta Laravel en Render. El servicio necesita `DATABASE_URL` con la URL **interna** de PostgreSQL, `APP_KEY`, `ADMIN_SETUP_TOKEN` y `ADMIN_RECOVERY_TOKEN`; las variables se guardan en Render, nunca en Git. El contenedor ejecuta migraciones y semilla al iniciar. La migración comprueba si ya existen las tablas para conservar los registros del proyecto anterior.

La base PostgreSQL gratuita actual de Render caduca el 5 de diciembre de 2026; después será necesario actualizarla o migrar los datos a otra base. La URL pública funciona directamente en un navegador, pero aparecer en un buscador depende de la indexación.
