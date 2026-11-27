import hmac
import os
import re
import secrets
from functools import wraps
from flask import Flask, abort, g, redirect, render_template, request, session, url_for
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from werkzeug.security import check_password_hash, generate_password_hash
from models import Account, Administrator, Department, Role, engine, initialize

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

def protected(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        administrator = g.db.get(Administrator, session.get("admin_username")) if session.get("admin") else None
        if not administrator or session.get("session_version") != administrator.session_version:
            session.clear()
            return redirect(url_for("login"))
        return view(*args, **kwargs)
    return wrapper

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

@app.route("/admin/login", methods=["GET","POST"])
def login():
    if not g.db.scalar(select(Administrator.username).limit(1)):
        return redirect(url_for("setup_admin"))
    error = None
    if request.method == "POST":
        administrator = g.db.get(Administrator, request.form.get("username", ""))
        if administrator and check_password_hash(administrator.password_hash, request.form.get("password", "")):
            session.clear()
            session.update(admin=True, admin_username=administrator.username,
                           session_version=administrator.session_version, csrf=secrets.token_urlsafe(32))
            return redirect(url_for("admin"))
        error = "Usuario o contraseña incorrectos."
    return render_template("views/login.html", error=error), 401 if error else 200

@app.route("/admin/configurar", methods=["GET", "POST"])
def setup_admin():
    # La instalación inicial se cierra definitivamente al crear el primer administrador.
    if g.db.scalar(select(Administrator.username).limit(1)):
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
            administrator = Administrator(username=username, password_hash=generate_password_hash(new_password))
            g.db.add(administrator)
            try:
                g.db.commit()
                session.clear()
                session.update(admin=True, admin_username=username,
                               session_version=administrator.session_version, csrf=secrets.token_urlsafe(32))
                return redirect(url_for("admin"))
            except IntegrityError:
                g.db.rollback()
                errors.append("La configuración inicial ya fue completada.")
    return render_template("views/setup.html", errors=errors, required_token=required_token), 422 if errors else 200

@app.route("/admin/credenciales", methods=["GET", "POST"])
@protected
def credentials():
    administrator = g.db.get(Administrator, session["admin_username"])
    errors = []
    if request.method == "POST":
        new_username = request.form.get("username", "").strip().lower()
        current = request.form.get("current_password", "")
        new_password = request.form.get("new_password", "")
        if not check_password_hash(administrator.password_hash, current):
            errors.append("La contraseña actual no es correcta.")
        if not re.fullmatch(r"[a-z][a-z0-9._-]{2,31}", new_username):
            errors.append("El usuario debe tener entre 3 y 32 caracteres válidos.")
        if new_username != administrator.username and g.db.get(Administrator, new_username):
            errors.append("El nombre de usuario ya existe.")
        if new_password and (len(new_password) < 12 or len(new_password) > 128):
            errors.append("La contraseña nueva debe tener entre 12 y 128 caracteres.")
        if new_password != request.form.get("confirm_password", ""):
            errors.append("Las contraseñas nuevas no coinciden.")
        if not errors:
            administrator.username = new_username
            if new_password:
                administrator.password_hash = generate_password_hash(new_password)
            administrator.session_version += 1
            g.db.commit()
            session.clear()
            return redirect(url_for("login"))
    return render_template("views/credentials.html", username=administrator.username, errors=errors), 422 if errors else 200

@app.post("/admin/salir")
def logout():
    session.clear()
    return redirect("/")

@app.get("/admin")
@protected
def admin():
    accounts = g.db.scalars(select(Account).order_by(Account.username)).all()
    return render_template("views/list.html", accounts=accounts)

@app.route("/admin/nueva", methods=["GET","POST"])
@app.route("/admin/<username>/editar", methods=["GET","POST"])
@protected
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
@protected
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

