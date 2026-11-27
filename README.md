# Directorio360 · Administración MVC

Directorio360 compara cuentas de un directorio con el perfil que deberían tener. El administrador crea, consulta, edita y elimina identidades. El departamento y cargo elegidos definen el perfil esperado; los valores observados se registran por separado. El núcleo del servidor evalúa seis reglas, explica cada desviación, asigna riesgo y detecta cuentas deshabilitadas que aún conservan grupos. Se incluyen seis cuentas ficticias para la entrega académica.

[Aplicación desplegada](https://directorio360-mvc.onrender.com) · [Administrar cuentas](https://directorio360-mvc.onrender.com/admin)

## Ejecutar

Requiere Python 3.12 o posterior. En Windows, desde la raíz:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python app.py
```

Abre http://127.0.0.1:4173 y pulsa **Administración**. En el primer inicio aparece **Crear administrador**: elige un usuario y una contraseña de al menos 12 caracteres. La aplicación guarda solo el hash de la contraseña y cierra esa pantalla de configuración. En los siguientes inicios ejecuta `.\.venv\Scripts\python app.py` y entra con las credenciales que creaste. Puedes cambiarlas después en **Credenciales**.

SQLite conserva los datos locales en `directorio.sqlite`. En Render se usa PostgreSQL externo mediante `DATABASE_URL`; la base no está integrada en el repositorio. Define `SECRET_KEY` para conservar sesiones entre reinicios.

La interfaz usa HTML, CSS y JavaScript sencillos servidos por Flask. No requiere React, TypeScript, Node, npm ni compilación. `assets/js/app.js` muestra la evaluación que envía Python; las reglas del negocio están solo en `models.py`.

## Cómo comprobar la consigna

1. Crea una cuenta y selecciona **Finanzas**. El selector de cargos carga los perfiles financieros. Cambia a **Tecnología** y selecciona **Analista de sistemas**.
2. Registra **Soporte** como departamento observado y desmarca el grupo del departamento. Guarda y busca la cuenta en el comparador. Las filas Departamento y grupo mostrarán datos observados frente al perfil esperado, con explicación y severidad.
3. Intenta crear otra cuenta con el mismo usuario, incluso en mayúsculas. El controlador lo normaliza, rechaza el duplicado con HTTP 422 y la llave primaria protege también las escrituras simultáneas. Una petición manipulada con un cargo ajeno al departamento recibe el mismo código antes del guardado.
4. Deshabilita la cuenta y deja marcada alguna membresía: el riesgo será **crítico** por acceso residual. Abre **Editar cuenta** desde el comparador, corrige el dato en Administración y vuelve al panel. El cambio se guarda en la base y se vuelve a evaluar. Eliminar una cuenta también la retira del directorio.
5. Consulta `GET /api/cuentas/<usuario>/evaluacion` para ver la respuesta JSON del núcleo: reglas, diferencias, riesgos y alertas. Prueba cambiar las credenciales administrativas desde el panel y volver a iniciar sesión.

## Organización MVC

| Capa | Archivos | Función |
|---|---|---|
| Modelo y núcleo | `models.py`, `data/seed.json` | Departamentos, cargos, cuentas y administrador. Cada cuenta referencia un cargo y cada cargo pertenece a un departamento. `evaluate_account` aplica las reglas de negocio y calcula riesgo. |
| Controlador | `app.py` | Inicio de sesión con hash, cambio de credenciales, protección CSRF, validaciones, transacciones y API JSON. Sirve el comparador desde la misma base. |
| Vista | `views/`, `index.html`, `assets/js/app.js` | Formularios, selectores dependientes, listado y comparación. JavaScript solo muestra y filtra resultados calculados en Python. |

## Despliegue

El Blueprint `render.yaml` vincula el servicio web y la base PostgreSQL en el plan gratuito de Render. Para una instalación nueva en Render, abre **Administración** y completa **Crear administrador** con el valor de `ADMIN_SETUP_TOKEN` que Render genera en *Environment*. Ese token se exige solo en la nube y deja de servir para crear cuentas cuando ya existe un administrador. No uses `admin/admin` ni subas contraseñas al repositorio. La instalación actual conserva su administrador existente en PostgreSQL; el cambio no altera su contraseña. El panel público usa exclusivamente datos académicos ficticios. La base gratuita actual caduca el **5 de diciembre de 2026** según Render. El servicio puede tardar en despertar después de un período sin visitas. El comando de inicio es `python app.py`.

Ejecuta `python -m unittest discover -s tests` para probar la integración con una base temporal. Se verificaron el despliegue, el login y los selectores dependientes en el navegador.
