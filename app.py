import hmac
import hashlib
import os
import re
import secrets
from functools import wraps
from flask import Flask, abort, g, redirect, render_template, request, session, url_for
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from werkzeug.security import check_password_hash, generate_password_hash
from models import Account, AccountRequest, AppUser, Department, Role, UsedRecoveryToken, engine, initialize

app = Flask(__name__, static_folder="assets", static_url_path="/assets", template_folder=".")
app.secret_key = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
app.config.update(MAX_CONTENT_LENGTH=16384, SESSION_COOKIE_SAMESITE="Lax", SESSION_COOKIE_SECURE=bool(os.getenv("RENDER")))
initialize()

@app.before_request
def open_session():
    g.db = Session(engine)
    session.setdefault("csrf", secrets.token_urlsafe(32))
    if request.method == "POST" and not hmac.compare_digest(request.form.get("csrf", "").encode(), session["csrf"].encode()):
        abort(403)

@app.teardown_request
def close_session(error):
    if "db" in g:
        g.db.close()

def require_role(*roles):
    def decorate(view):
        @wraps(view)
        def wrapper(*args, **kwargs):
            user = g.db.get(AppUser, session.get("username")) if session.get("username") else None
            if not user or session.get("session_version") != user.session_version:
                session.clear()
                return redirect(url_for("login"))
            if user.role not in roles:
                abort(403)
            return view(*args, **kwargs)
        return wrapper
    return decorate

@app.get("/")
def index():
    accounts = [a.comparison() for a in g.db.scalars(select(Account).order_by(Account.username))]
    if not accounts:
        return render_template("views/empty.html")
    return render_template("index.html", directory_accounts=accounts)

@app.get("/api/cuentas/<username>/evaluacion")
def evaluation_api(username):
    account = g.db.get(Account, username)
    if not account:
        abort(404)
    return account.comparison()["evaluation"]

@app.route("/admin/login", methods=["GET", "POST"])
@app.route("/login", methods=["GET", "POST"])
def login():
    if not g.db.scalar(select(AppUser.username).limit(1)):
        return redirect(url_for("setup_admin"))
    error = None
    if request.method == "POST":
        user = g.db.get(AppUser, request.form.get("username", "").strip().lower())
        if user and check_password_hash(user.password_hash, request.form.get("password", "")):
            session.clear()
            session.update(username=user.username, role=user.role,
                           session_version=user.session_version, csrf=secrets.token_urlsafe(32))
            return redirect(url_for("admin") if user.role == "admin" else url_for("my_requests"))
        error = "Usuario o contraseña incorrectos."
    return render_template("views/login.html", error=error,
                           recovery_available=bool(os.getenv("ADMIN_RECOVERY_TOKEN"))), 401 if error else 200

@app.route("/admin/configurar", methods=["GET", "POST"])
def setup_admin():
    # La instalación inicial se cierra definitivamente al crear el primer administrador.
    if g.db.scalar(select(AppUser.username).limit(1)):
        abort(404)

    required_token = bool(os.getenv("RENDER"))
    setup_token = os.getenv("ADMIN_SETUP_TOKEN", "")
    if required_token and not setup_token:
        abort(503)

    errors = []
    if request.method == "POST":
        username = request.form.get("username", "").strip().lower()
        new_password = request.form.get("password", "")
        if required_token and not hmac.compare_digest(request.form.get("setup_token", ""), setup_token):
            errors.append("Token de instalación incorrecto.")
        if not re.fullmatch(r"[a-z][a-z0-9._-]{2,31}", username):
            errors.append("El usuario debe tener entre 3 y 32 caracteres válidos.")
        if not 12 <= len(new_password) <= 128:
            errors.append("La contraseña debe tener entre 12 y 128 caracteres.")
        if new_password != request.form.get("confirm_password", ""):
            errors.append("Las contraseñas no coinciden.")
        if not errors:
            user = AppUser(username=username, password_hash=generate_password_hash(new_password), role="admin")
            g.db.add(user)
            try:
                g.db.commit()
                session.clear()
                session.update(username=username, role="admin",
                               session_version=user.session_version, csrf=secrets.token_urlsafe(32))
                return redirect(url_for("admin"))
            except IntegrityError:
                g.db.rollback()
                errors.append("La configuración inicial ya fue completada.")
    return render_template("views/setup.html", errors=errors, required_token=required_token), 422 if errors else 200

@app.route("/admin/recuperar", methods=["GET", "POST"])
def recover_admin():
    # El dueño del despliegue obtiene este token de Render. Cada valor sirve una sola vez.
    recovery_token = os.getenv("ADMIN_RECOVERY_TOKEN", "")
    if not recovery_token:
        abort(404)
    fingerprint = hashlib.sha256(recovery_token.encode()).hexdigest()
    errors = []
    if request.method == "POST":
        password = request.form.get("password", "")
        valid_token = hmac.compare_digest(request.form.get("recovery_token", ""), recovery_token)
        admins = g.db.scalars(select(AppUser).where(AppUser.role == "admin")).all() if valid_token else []
        if not valid_token:
            errors.append("El token no coincide con el valor actual de Render.")
        elif g.db.get(UsedRecoveryToken, fingerprint):
            errors.append("Este token ya se utilizó. Crea uno nuevo en Render.")
        elif len(admins) != 1:
            errors.append("No se encontró un único administrador para recuperar.")
        if not 12 <= len(password) <= 128:
            errors.append("La nueva contraseña debe tener entre 12 y 128 caracteres.")
        if password != request.form.get("confirm_password", ""):
            errors.append("Las contraseñas no coinciden.")
        if not errors:
            user = admins[0]
            user.password_hash = generate_password_hash(password)
            user.session_version += 1
            g.db.add(UsedRecoveryToken(fingerprint=fingerprint))
            try:
                g.db.commit()
                session.clear()
                return redirect(url_for("login", recuperada=1))
            except IntegrityError:
                g.db.rollback()
                errors.append("El token ya fue utilizado.")
    return render_template("views/recover.html", errors=errors), 422 if errors else 200

@app.route("/credenciales", methods=["GET", "POST"])
@app.route("/admin/credenciales", methods=["GET", "POST"])
@require_role("admin", "lector")
def credentials():
    user = g.db.get(AppUser, session["username"])
    errors = []
    if request.method == "POST":
        new_username = request.form.get("username", "").strip().lower()
        current = request.form.get("current_password", "")
        new_password = request.form.get("new_password", "")
        if not check_password_hash(user.password_hash, current):
            errors.append("La contraseña actual no es correcta.")
        if not re.fullmatch(r"[a-z][a-z0-9._-]{2,31}", new_username):
            errors.append("El usuario debe tener entre 3 y 32 caracteres válidos.")
        if user.role == "lector" and new_username != user.username:
            errors.append("El usuario lector no puede cambiar su identificador.")
        if new_username != user.username and g.db.get(AppUser, new_username):
            errors.append("El nombre de usuario ya existe.")
        if new_password and (len(new_password) < 12 or len(new_password) > 128):
            errors.append("La contraseña nueva debe tener entre 12 y 128 caracteres.")
        if new_password != request.form.get("confirm_password", ""):
            errors.append("Las contraseñas nuevas no coinciden.")
        if not errors:
            user.username = new_username
            if new_password:
                user.password_hash = generate_password_hash(new_password)
            user.session_version += 1
            g.db.commit()
            session.clear()
            return redirect(url_for("login"))
    return render_template("views/credentials.html", username=user.username, readonly=user.role == "lector", errors=errors), 422 if errors else 200

@app.post("/admin/salir")
@app.post("/salir")
def logout():
    session.clear()
    return redirect("/")

@app.route("/admin/usuarios", methods=["GET", "POST"])
@require_role("admin")
def app_users():
    errors = []
    if request.method == "POST":
        username = request.form.get("username", "").strip().lower()
        new_password = request.form.get("password", "")
        if not re.fullmatch(r"[a-z][a-z0-9._-]{2,31}", username):
            errors.append("El usuario debe tener entre 3 y 32 caracteres válidos.")
        if not 12 <= len(new_password) <= 128:
            errors.append("La contraseña debe tener entre 12 y 128 caracteres.")
        if g.db.get(AppUser, username):
            errors.append("Ese usuario ya existe.")
        if not errors:
            g.db.add(AppUser(username=username, password_hash=generate_password_hash(new_password), role="lector"))
            try:
                g.db.commit()
                return redirect(url_for("app_users"))
            except IntegrityError:
                g.db.rollback()
                errors.append("Ese usuario ya existe.")
    readers = g.db.scalars(select(AppUser).where(AppUser.role == "lector").order_by(AppUser.username)).all()
    return render_template("views/users.html", readers=readers, errors=errors), 422 if errors else 200

@app.get("/solicitudes")
@require_role("lector")
def my_requests():
    requests = g.db.scalars(select(AccountRequest).where(AccountRequest.requested_by == session["username"])
                            .order_by(AccountRequest.id.desc())).all()
    return render_template("views/requests_user.html", requests=requests)

@app.route("/solicitudes/nueva", methods=["GET", "POST"])
@require_role("lector")
def new_request():
    errors = []
    values = {}
    if request.method == "POST":
        values = {key: request.form.get(key, "").strip() for key in
                  ("username", "name", "department", "role", "reason")}
        username = values["username"].lower()
        if not re.fullmatch(r"[a-z][a-z0-9._-]{2,31}", username):
            errors.append("El usuario solicitado debe tener entre 3 y 32 caracteres válidos.")
        if not 1 <= len(values["name"]) <= 80:
            errors.append("Indica el nombre completo (máximo 80 caracteres).")
        if not 10 <= len(values["reason"]) <= 500:
            errors.append("Explica el motivo en 10 a 500 caracteres.")
        role = g.db.get(Role, int(values["role"])) if re.fullmatch(r"[0-9]{1,9}", values["role"]) else None
        if not role or str(role.department_id) != values["department"]:
            errors.append("El cargo no pertenece al departamento seleccionado.")
        if g.db.get(Account, username):
            errors.append("Esa cuenta ya existe en el directorio.")
        pending = g.db.scalar(select(AccountRequest.id).where(AccountRequest.username == username,
                          AccountRequest.status == "pendiente").limit(1))
        if pending:
            errors.append("Ya hay una solicitud pendiente para esa cuenta.")
        if not errors:
            g.db.add(AccountRequest(requested_by=session["username"], username=username,
                                    name=values["name"], role=role, reason=values["reason"]))
            g.db.commit()
            return redirect(url_for("my_requests"))
    roles = [dict(id=r.id, name=r.name, department=r.department_id) for r in g.db.scalars(select(Role).order_by(Role.name))]
    departments = g.db.scalars(select(Department).order_by(Department.name)).all()
    return render_template("views/request_form.html", values=values, errors=errors,
                           roles=roles, departments=departments), 422 if errors else 200

def show_admin_requests(errors=None):
    requests = g.db.scalars(select(AccountRequest).order_by(AccountRequest.id.desc())).all()
    return render_template("views/requests_admin.html", requests=requests, errors=errors or []), 422 if errors else 200

@app.get("/admin/solicitudes")
@require_role("admin")
def admin_requests():
    return show_admin_requests()

@app.post("/admin/solicitudes/<int:request_id>/aprobar")
@require_role("admin")
def approve_request(request_id):
    item = g.db.get(AccountRequest, request_id)
    if not item or item.status != "pendiente":
        abort(404)
    if g.db.get(Account, item.username):
        return show_admin_requests(["La cuenta ya existe; revisa la solicitud antes de aprobarla."])
    g.db.add(Account(username=item.username, name=item.name, role=item.role,
                     actual_area="Pendiente de verificación", actual_title="Pendiente de verificación",
                     enabled=False, area_member=False, member=False, extra=False))
    item.status = "aprobada"
    item.decision_note = "Registro creado; faltan verificar datos y permisos observados."
    try:
        g.db.commit()
    except IntegrityError:
        g.db.rollback()
        return show_admin_requests(["La cuenta ya existe; revisa la solicitud antes de aprobarla."])
    return redirect(url_for("admin_requests"))

@app.post("/admin/solicitudes/<int:request_id>/rechazar")
@require_role("admin")
def reject_request(request_id):
    item = g.db.get(AccountRequest, request_id)
    if not item or item.status != "pendiente":
        abort(404)
    note = request.form.get("decision_note", "").strip()
    if not 10 <= len(note) <= 240:
        return show_admin_requests(["Explica el rechazo en 10 a 240 caracteres."])
    item.status = "rechazada"
    item.decision_note = note
    g.db.commit()
    return redirect(url_for("admin_requests"))

@app.get("/admin")
@require_role("admin")
def admin():
    accounts = g.db.scalars(select(Account).order_by(Account.username)).all()
    return render_template("views/list.html", accounts=accounts)

@app.route("/admin/nueva", methods=["GET","POST"])
@app.route("/admin/<username>/editar", methods=["GET","POST"])
@require_role("admin")
def form(username=None):
    account = g.db.get(Account, username) if username else None
    if username and not account:
        abort(404)
    errors = []
    values = {}
    if account:
        values = dict(username=username, name=account.name, department=str(account.role.department_id),
                      role=str(account.role_id), actual_area=account.actual_area, actual_title=account.actual_title,
                      enabled=account.enabled, member=account.member, extra=account.extra,
                      area_member=account.area_member)
    if request.method == "POST":
        values = {k: request.form.get(k, "").strip() for k in
                  ("username","name","department","role","actual_area","actual_title")}
        values.update({k: k in request.form for k in ("enabled","member","extra","area_member")})
        identity = username or values["username"].lower()
        if not re.fullmatch(r"[a-z][a-z0-9._-]{2,31}", identity):
            errors.append("El usuario debe iniciar con una letra y tener entre 3 y 32 caracteres válidos.")
        if not all(1 <= len(values[k]) <= 80 for k in ("name","actual_area","actual_title")):
            errors.append("Completa nombre, departamento observado y cargo observado (máximo 80 caracteres).")
        role = g.db.get(Role, int(values["role"])) if re.fullmatch(r"[0-9]{1,9}", values["role"]) else None
        if not role or str(role.department_id) != values["department"]:
            errors.append("El cargo seleccionado no pertenece al departamento.")
        if not account and g.db.get(Account, identity):
            errors.append("Ese usuario de directorio ya existe.")
        if not errors:
            record = account or Account(username=identity)
            for key in ("name","actual_area","actual_title","enabled","member","extra","area_member"):
                setattr(record, key, values[key])
            record.role = role
            g.db.add(record)
            try:
                g.db.commit()
                return redirect(url_for("admin"))
            except IntegrityError:
                g.db.rollback()
                errors.append("No se pudo guardar. Comprueba que el usuario sea único.")
    roles = [dict(id=r.id, name=r.name, department=r.department_id) for r in g.db.scalars(select(Role).order_by(Role.name))]
    return render_template("views/form.html", values=values, editing=bool(username), roles=roles,
                           departments=g.db.scalars(select(Department).order_by(Department.name)).all(), errors=errors), 422 if errors else 200

@app.post("/admin/<username>/eliminar")
@require_role("admin")
def delete(username):
    account = g.db.get(Account, username)
    if not account:
        abort(404)
    g.db.delete(account)
    g.db.commit()
    return redirect(url_for("admin"))

if __name__ == "__main__":
    from waitress import serve
    serve(app, host="0.0.0.0" if os.getenv("RENDER") else "127.0.0.1", port=int(os.getenv("PORT",4173)))

