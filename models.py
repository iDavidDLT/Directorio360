import json
import os
from datetime import datetime, timezone
from pathlib import Path
from sqlalchemy import Column, ForeignKey, Integer, String, Boolean, DateTime, create_engine, select, event, inspect, text
from sqlalchemy.orm import declarative_base, Session, relationship

ROOT = Path(__file__).parent
url = os.environ.get("DATABASE_URL", "sqlite:///" + str(ROOT / "directorio.sqlite"))
engine = create_engine(url.replace("postgresql://", "postgresql+psycopg://", 1), pool_pre_ping=True)
if engine.dialect.name == "sqlite":
    @event.listens_for(engine, "connect")
    def enable_keys(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")

Base = declarative_base()

class Department(Base):
    __tablename__ = "departments"
    id = Column(Integer, primary_key=True)
    name = Column(String(80), unique=True, nullable=False)
    group = Column(String(80), nullable=False)
    version = Column(Integer, nullable=False)

class Role(Base):
    __tablename__ = "roles"
    id = Column(Integer, primary_key=True)
    department_id = Column(ForeignKey("departments.id"), nullable=False)
    name = Column(String(80), nullable=False)
    department = relationship(Department)

class Account(Base):
    __tablename__ = "accounts"
    username = Column(String(32), primary_key=True)
    name = Column(String(80), nullable=False)
    role_id = Column(ForeignKey("roles.id"), nullable=False)
    role = relationship(Role)
    actual_area = Column(String(80), nullable=False)
    actual_title = Column(String(80), nullable=False)
    enabled = Column(Boolean, nullable=False)
    member = Column(Boolean, nullable=False)
    extra = Column(Boolean, nullable=False)
    area_member = Column(Boolean, nullable=False, default=True)

    def comparison(self):
        department = self.role.department
        return dict(id=self.username, name=self.name, initials="".join(w[0] for w in self.name.split()[:2]).upper(),
                    area=department.name, version=department.version, evaluation=evaluate_account(self))

class Administrator(Base):
    # Tabla anterior: se conserva para migrar el acceso existente sin perder la clave.
    __tablename__ = "administrators"
    username = Column(String(32), primary_key=True)
    password_hash = Column(String(255), nullable=False)
    session_version = Column(Integer, nullable=False, default=1)

class AppUser(Base):
    __tablename__ = "app_users"
    username = Column(String(32), primary_key=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(12), nullable=False)  # admin o lector
    session_version = Column(Integer, nullable=False, default=1)

class UsedRecoveryToken(Base):
    __tablename__ = "used_recovery_tokens"
    fingerprint = Column(String(64), primary_key=True)

class AccountRequest(Base):
    __tablename__ = "account_requests"
    id = Column(Integer, primary_key=True)
    requested_by = Column(String(32), nullable=False)
    username = Column(String(32), nullable=False)
    name = Column(String(80), nullable=False)
    role_id = Column(ForeignKey("roles.id"), nullable=False)
    role = relationship(Role)
    reason = Column(String(500), nullable=False)
    status = Column(String(16), nullable=False, default="pendiente")
    decision_note = Column(String(240), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))

def evaluate_account(account):
    """Compara la cuenta con su perfil y devuelve diferencias y nivel de riesgo."""
    department = account.role.department
    checks = [
        ("department", "Departamento", department.name, account.actual_area, "media", "El departamento observado no corresponde al perfil."),
        ("title", "Cargo", account.role.name, account.actual_title, "media", "El cargo observado no corresponde al perfil."),
        ("enabled", "Cuenta habilitada", "Sí", "Sí" if account.enabled else "No", "alta", "Una cuenta del directorio está deshabilitada."),
        ("area-group", department.group, "Miembro", "Miembro" if account.area_member else "No miembro", "alta", "Falta el grupo que concede acceso al departamento."),
        ("access-group", "GRP_AccesoPortal", "Miembro", "Miembro" if account.member else "No miembro", "media", "Falta el acceso al portal requerido por el perfil."),
        ("extra-group", "GRP_Reportes", "No miembro", "Miembro" if account.extra else "No miembro", "alta", "Existe un permiso de reportes no autorizado por el perfil."),
    ]
    rows = []
    risk = "sin riesgo"
    risk_order = {"sin riesgo": 0, "media": 1, "alta": 2, "crítica": 3}
    for key, name, expected, observed, severity, reason in checks:
        matches = expected == observed
        rows.append(dict(id=key, name=name, expected=expected, observed=observed,
                         matches=matches, severity=None if matches else severity,
                         reason=None if matches else reason))
        if not matches and risk_order[severity] > risk_order[risk]:
            risk = severity

    alerts = []
    if not account.enabled and (account.member or account.area_member or account.extra):
        alerts.append(dict(severity="crítica", reason="Cuenta deshabilitada con membresías activas: revisar y retirar accesos residuales."))
        risk = "crítica"
    return dict(rows=rows, alerts=alerts, risk=risk,
                differences=sum(not row["matches"] for row in rows))

def initialize():
    Base.metadata.create_all(engine)
    # Preserve existing accounts when upgrading a deployed database.
    if "area_member" not in {column["name"] for column in inspect(engine).get_columns("accounts")}:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE accounts ADD COLUMN area_member BOOLEAN NOT NULL DEFAULT TRUE"))
    if "session_version" not in {column["name"] for column in inspect(engine).get_columns("administrators")}:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE administrators ADD COLUMN session_version INTEGER NOT NULL DEFAULT 1"))
    with Session(engine) as db, db.begin():
        if not db.scalar(select(AppUser.username).limit(1)):
            for administrator in db.scalars(select(Administrator)):
                db.add(AppUser(username=administrator.username,
                               password_hash=administrator.password_hash,
                               role="admin", session_version=administrator.session_version))
        if db.scalar(select(Department.id).limit(1)):
            return
        departments, roles = {}, {}
        for row in json.loads((ROOT / "data/seed.json").read_text(encoding="utf-8")):
            area, title = row["area"], row["title"]
            if area not in departments:
                departments[area] = Department(name=area, group=row["group"], version=row["version"])
            if (area, title) not in roles:
                roles[area, title] = Role(department=departments[area], name=title)
            db.add(Account(username=row["id"], name=row["name"], role=roles[area, title],
                           actual_area=row["actualArea"], actual_title=title, enabled=row["enabled"],
                           member=row["member"], extra=row["extra"], area_member=True))
