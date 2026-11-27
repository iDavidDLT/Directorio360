# Directorio360 · Administración MVC

Directorio360 compara cuentas de un directorio con el perfil que deberían tener. El lector consulta los resultados y solicita cuentas; el administrador revisa esas solicitudes y mantiene las cuentas. El departamento y cargo elegidos definen el perfil esperado; los valores observados se registran por separado. El núcleo del servidor evalúa seis reglas, explica cada desviación, asigna riesgo y detecta cuentas deshabilitadas que aún conservan grupos. Se incluyen seis cuentas ficticias para la entrega académica.

[Aplicación desplegada](https://directorio360-mvc.onrender.com) · [Iniciar sesión](https://directorio360-mvc.onrender.com/login)

## Ejecutar

Requiere Python 3.12 o posterior. En Windows, desde la raíz:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python app.py
```

Abre http://127.0.0.1:4173 y pulsa **Entrar**. En el primer inicio aparece **Crear administrador**: elige un usuario y una contraseña de al menos 12 caracteres. La aplicación guarda solo el hash de la contraseña y cierra esa pantalla de configuración. En los siguientes inicios ejecuta `.\.venv\Scripts\python app.py` y entra con las credenciales que creaste. Puedes cambiarlas después en **Credenciales**. Si ya habías creado un administrador, la migración conserva su usuario y contraseña.

## Usuarios y solicitudes

| Perfil | Puede hacer |
|---|---|
| Visitante | Consultar el comparador público y la API de evaluación. |
| Lector | Consultar el comparador, solicitar cuentas, ver el estado de sus solicitudes y cambiar su contraseña. |
| Administrador | Crear lectores, aprobar o rechazar solicitudes y crear, editar o eliminar cuentas del directorio. |

El administrador entra en **Lectores**, define el usuario y una contraseña inicial de al menos 12 caracteres y la entrega al lector por un canal privado. El lector entra con esas credenciales, cambia su contraseña en **Credenciales** y usa **Nueva solicitud**. Selecciona departamento y cargo mediante listas relacionadas, escribe el motivo y consulta el estado en **Mis solicitudes**. El servidor vuelve a comprobar la relación departamento–cargo, los campos, la existencia de la cuenta y las solicitudes pendientes antes de guardar.

Las cuentas del directorio aparecen en `/admin` y los usuarios lectores en `/admin/usuarios`. El administrador ve y cambia su propio usuario en **Credenciales**. Si olvidó únicamente la contraseña, entra en `/admin/recuperar` y usa el `ADMIN_RECOVERY_TOKEN` guardado en **Render → directorio360-mvc → Environment**. No necesita escribir el usuario si existe un único administrador. Elige una contraseña nueva de al menos 12 caracteres. Cada valor del token se acepta una sola vez: para otra recuperación hay que generar y guardar un valor nuevo en Render. `ADMIN_PASSWORD` no cambia la contraseña almacenada en PostgreSQL. La contraseña anterior no puede leerse porque solo se guarda su hash. No compartas el token ni la contraseña ni los subas a Git.

En **Solicitudes**, el administrador puede aprobar o rechazar con un motivo. La aprobación crea un registro **deshabilitado** con datos observados pendientes de verificación; después debe completar esos datos y permisos en **Cuentas**. Esta aplicación representa un directorio académico en PostgreSQL: no crea usuarios en Active Directory ni en otro sistema externo. El estado aprobado significa que se registró la cuenta en Directorio360.

SQLite conserva los datos locales en `directorio.sqlite`. En Render se usa PostgreSQL externo mediante `DATABASE_URL`; la base no está integrada en el repositorio. Define `SECRET_KEY` para conservar sesiones entre reinicios.

La interfaz usa HTML, CSS y JavaScript sencillos servidos por Flask. No requiere React, TypeScript, Node, npm ni compilación. `assets/js/app.js` muestra la evaluación que envía Python; las reglas del negocio están solo en `models.py`.

## Cómo comprobar la consigna

1. Crea una cuenta y selecciona **Finanzas**. El selector de cargos carga los perfiles financieros. Cambia a **Tecnología** y selecciona **Analista de sistemas**.
2. Registra **Soporte** como departamento observado y desmarca el grupo del departamento. Guarda y busca la cuenta en el comparador. Las filas Departamento y grupo mostrarán datos observados frente al perfil esperado, con explicación y severidad.
3. Intenta crear otra cuenta con el mismo usuario, incluso en mayúsculas. El controlador lo normaliza, rechaza el duplicado con HTTP 422 y la llave primaria protege también las escrituras simultáneas. Una petición manipulada con un cargo ajeno al departamento recibe el mismo código antes del guardado.
4. Deshabilita la cuenta y deja marcada alguna membresía: el riesgo será **crítico** por acceso residual. Abre **Editar cuenta** desde el comparador, corrige el dato en Administración y vuelve al panel. El cambio se guarda en la base y se vuelve a evaluar. Eliminar una cuenta también la retira del directorio.
5. Crea un lector en **Lectores**. En otra sesión entra como lector, crea una solicitud y comprueba que no puedes abrir `/admin`. Como administrador, aprueba o rechaza la solicitud. El lector verá la decisión y, si fue aprobada, el registro deshabilitado aparecerá en la comparación.
6. Consulta `GET /api/cuentas/<usuario>/evaluacion` para ver la respuesta JSON del núcleo: reglas, diferencias, riesgos y alertas. Prueba cambiar las credenciales desde el panel y volver a iniciar sesión.

## Organización MVC

| Capa | Archivos | Función |
|---|---|---|
| Modelo y núcleo | `models.py`, `data/seed.json` | Departamentos, cargos, cuentas, usuarios y solicitudes. Cada cuenta y solicitud referencia un cargo; cada cargo pertenece a un departamento. `evaluate_account` aplica las reglas de negocio y calcula riesgo. |
| Controlador | `app.py` | Sesiones con roles, contraseñas con hash, protección CSRF, validaciones, transacciones, decisiones y API JSON. Sirve el comparador desde la misma base. |
| Vista | `views/`, `index.html`, `assets/js/app.js` | Formularios, selectores dependientes, listas y comparación. JavaScript muestra y filtra resultados calculados en Python. |

## Despliegue

El Blueprint `render.yaml` vincula el servicio web y la base PostgreSQL en el plan gratuito de Render. Para una instalación nueva en Render, abre **Entrar** y completa **Crear administrador** con el valor de `ADMIN_SETUP_TOKEN` que Render genera en *Environment*. Ese token se exige solo en la nube y deja de servir para crear cuentas cuando ya existe un administrador. `ADMIN_RECOVERY_TOKEN` es un secreto distinto para restablecer su contraseña. No uses `admin/admin` ni subas contraseñas al repositorio. La instalación actual conserva su administrador existente en PostgreSQL; la migración copia el hash existente y no cambia su contraseña. El panel público usa exclusivamente datos académicos ficticios. La base gratuita actual caduca el **5 de diciembre de 2026** según Render; pasado ese plazo hace falta renovar o sustituir la base. El servicio puede tardar en despertar después de un período sin visitas. El comando de inicio es `python app.py`.

La URL es pública y abre directamente en el navegador. Aparecer en resultados de Google u otro buscador depende de su indexación, que no se puede garantizar ni sucede de inmediato.

Ejecuta `python -m unittest discover -s tests` para probar la integración con una base temporal. Se verificaron el despliegue, el login y los selectores dependientes en el navegador.
