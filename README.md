# Directorio360 · Administración MVC

Directorio360 compara cuentas de un directorio con el perfil que deberían tener. El administrador crea, consulta, edita y elimina identidades. El departamento y cargo elegidos definen el perfil esperado; los valores observados se registran por separado. El núcleo del servidor evalúa seis reglas, explica cada desviación, asigna riesgo y detecta cuentas deshabilitadas que aún conservan grupos. Se incluyen seis cuentas ficticias para la entrega académica.

[Aplicación desplegada](https://directorio360-mvc.onrender.com) · [Administrar cuentas](https://directorio360-mvc.onrender.com/admin)

## Ejecutar

Requiere Python 3.12 o posterior. En Windows, desde la raíz:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
$env:ADMIN_USERNAME = 'admin'
$initial = Read-Host 'Contraseña inicial del administrador (mínimo 12 caracteres)' -AsSecureString
$env:ADMIN_PASSWORD = [Net.NetworkCredential]::new('', $initial).Password
.\.venv\Scripts\python app.py
```

Abre http://127.0.0.1:4173 y entra en **Administrar cuentas** con el usuario `admin` y la contraseña inicial que elegiste. El primer inicio crea las tablas, una cuenta administrativa con el hash de la contraseña y seis ejemplos. Después puedes cambiar usuario y contraseña en **Credenciales**. Para los siguientes inicios basta con `.\.venv\Scripts\python app.py`; la contraseña inicial del entorno ya no sustituye la guardada en la base. El antiguo `iniciar.bat` se eliminó porque ocultaba este proceso y no es necesario para ejecutar Python desde el terminal de Visual Studio Code.

SQLite conserva los datos locales en `directorio.sqlite`. En Render se usa PostgreSQL externo mediante `DATABASE_URL`; la base no está integrada en el repositorio. Define `SECRET_KEY` para conservar sesiones entre reinicios.

La interfaz es HTML, CSS y JavaScript estáticos servidos por Flask. No requiere Node, npm, Sass ni un paso de compilación para ejecutarse; `assets/css/main.css` es la hoja de estilos fuente.

## Cómo comprobar la consigna

1. Crea una cuenta y selecciona **Finanzas**. El selector de cargos carga los perfiles financieros. Cambia a **Tecnología** y selecciona **Analista de sistemas**.
2. Registra **Soporte** como departamento observado y desmarca el grupo del departamento. Guarda y busca la cuenta en el comparador. Las filas Departamento y grupo mostrarán datos observados frente al perfil esperado, con explicación y severidad.
3. Intenta crear otra cuenta con el mismo usuario, incluso en mayúsculas. El controlador lo normaliza, rechaza el duplicado con HTTP 422 y la llave primaria protege también las escrituras simultáneas. Una petición manipulada con un cargo ajeno al departamento recibe el mismo código antes del guardado.
4. Deshabilita la cuenta y deja marcada alguna membresía: el riesgo será **crítico** por acceso residual. Edita el dato observado y vuelve al comparador. Eliminar una cuenta también la retira del directorio. La opción **Previsualizar corrección** guarda una vista previa en el navegador; los cambios del administrador se guardan en la base.
5. Consulta `GET /api/cuentas/<usuario>/evaluacion` para ver la respuesta JSON del núcleo: reglas, diferencias, riesgos y alertas. Prueba cambiar las credenciales administrativas desde el panel y volver a iniciar sesión.

## Organización MVC

| Capa | Archivos | Función |
|---|---|---|
| Modelo y núcleo | `models.py`, `data/seed.json` | Departamentos, cargos, cuentas y administrador. Cada cuenta referencia un cargo y cada cargo pertenece a un departamento. `evaluate_account` aplica las reglas de negocio y calcula riesgo. |
| Controlador | `app.py` | Inicio de sesión con hash, cambio de credenciales, protección CSRF, validaciones, transacciones y API JSON. Sirve el comparador desde la misma base. |
| Vista | `views/`, `index.html`, `assets/js/app.js` | Formularios, selectores dependientes, listado, comparación y vista previa local. La vista usa la evaluación entregada por el servidor. |

## Despliegue

El Blueprint `render.yaml` vincula el servicio web y la base PostgreSQL en el plan gratuito de Render. `ADMIN_PASSWORD` es solo la contraseña inicial para crear el administrador la primera vez; después se usa el hash guardado en PostgreSQL. No uses `admin/admin` ni subas contraseñas al repositorio. El panel público usa exclusivamente datos académicos ficticios. La base gratuita actual caduca el **5 de diciembre de 2026** según Render. El servicio puede tardar en despertar después de un período sin visitas. El comando de inicio es `python app.py`.

Ejecuta `python -m unittest discover -s tests` para probar la integración con una base temporal. Se verificaron el despliegue, el login y los selectores dependientes en el navegador.
