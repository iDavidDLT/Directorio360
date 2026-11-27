import os
import re
import tempfile
import unittest
from pathlib import Path

temp = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = "sqlite:///" + str(Path(temp.name) / "test.sqlite")
from app import app

class DirectoryTest(unittest.TestCase):
    def test_0_first_admin_setup_requires_token_in_cloud(self):
        c = app.test_client()
        self.assertEqual(c.get("/admin/login").status_code, 302)
        os.environ["RENDER"] = "true"
        os.environ["ADMIN_SETUP_TOKEN"] = "token-de-prueba"
        try:
            form = c.get("/admin/configurar")
            self.assertIn("Token de instalación", form.text)
            token = re.search(r'name="csrf" value="([^"]+)', form.text)[1]
            data = dict(csrf=token, setup_token="incorrecto", username="admin",
                        password="clave-segura-1234", confirm_password="clave-segura-1234")
            self.assertEqual(c.post("/admin/configurar", data=data).status_code, 422)
            self.assertEqual(c.post("/admin/configurar", data={**data, "setup_token": "token-de-prueba",
                                                             "password": "corta", "confirm_password": "corta"}).status_code, 422)
            self.assertEqual(c.post("/admin/configurar", data={**data, "setup_token": "token-de-prueba"}).status_code, 302)
            self.assertEqual(c.get("/admin").status_code, 200)
            self.assertEqual(c.get("/admin/configurar").status_code, 404)
        finally:
            os.environ.pop("RENDER", None)
            os.environ.pop("ADMIN_SETUP_TOKEN", None)

    def test_admin_feeds_comparator_and_rejects_invalid_writes(self):
        c = app.test_client()
        self.assertEqual(c.get("/admin").status_code, 302)
        token = re.search(rb'name="csrf" value="([^"]+)', c.get("/admin/login").data)[1].decode()
        self.assertEqual(c.post("/admin/login", data=dict(csrf=token, username="wrong", password="clave-segura-1234")).status_code, 401)
        self.assertEqual(c.post("/admin/login", data=dict(csrf=token, username="admin", password="clave-segura-1234")).status_code, 302)
        form = c.get("/admin/nueva").text
        token = re.search(r'name="csrf" value="([^"]+)', form)[1]
        data = dict(csrf=token, username="Prueba", name="Persona Prueba", department="1", role="1",
                    actual_area="Soporte", actual_title="Analista")
        self.assertEqual(c.post("/admin/nueva",data={**data,"csrf":"incorrecto"}).status_code,403)
        self.assertEqual(c.post("/admin/nueva",data={**data,"department":"999"}).status_code,422)
        self.assertNotIn("Persona Prueba",c.get("/").text)
        self.assertEqual(c.post("/admin/nueva",data=data).status_code,302)
        self.assertIn("Persona Prueba",c.get("/").text)
        evaluation = c.get("/api/cuentas/prueba/evaluacion").json
        self.assertEqual(evaluation["differences"], 5)
        self.assertEqual(evaluation["risk"], "alta")
        self.assertFalse(evaluation["alerts"])
        self.assertEqual(c.post("/admin/nueva",data=data).status_code,422)
        self.assertEqual(c.post("/admin/prueba/editar",data={**data,"name":"Editada","member":"on"}).status_code,302)
        evaluation = c.get("/api/cuentas/prueba/evaluacion").json
        self.assertEqual(evaluation["risk"], "crítica")
        self.assertTrue(evaluation["alerts"])
        self.assertIn("Editada",c.get("/").text)
        self.assertEqual(c.post("/admin/prueba/eliminar",data=dict(csrf=token)).status_code,302)
        self.assertNotIn("Editada",c.get("/").text)

    def test_reader_requests_and_admin_decides(self):
        admin = app.test_client()
        token = re.search(r'name="csrf" value="([^"]+)', admin.get("/login").text)[1]
        admin.post("/login", data=dict(csrf=token, username="admin", password="clave-segura-1234"))
        token = re.search(r'name="csrf" value="([^"]+)', admin.get("/admin/usuarios").text)[1]
        self.assertEqual(admin.post("/admin/usuarios", data=dict(csrf=token, username="lector1", password="clave-lector-1234")).status_code, 302)

        reader = app.test_client()
        token = re.search(r'name="csrf" value="([^"]+)', reader.get("/login").text)[1]
        self.assertEqual(reader.post("/login", data=dict(csrf=token, username="lector1", password="clave-lector-1234")).status_code, 302)
        self.assertEqual(reader.get("/admin").status_code, 403)
        self.assertEqual(reader.get("/admin/usuarios").status_code, 403)
        self.assertIn("Mis solicitudes", reader.get("/").text)
        token = re.search(r'name="csrf" value="([^"]+)', reader.get("/solicitudes/nueva").text)[1]
        data = dict(csrf=token, username="solicitada", name="Persona Solicitada", department="1", role="1", reason="Necesita acceso para su trabajo")
        self.assertEqual(reader.post("/solicitudes/nueva", data={**data, "department":"999"}).status_code, 422)
        self.assertEqual(reader.post("/solicitudes/nueva", data=data).status_code, 302)
        self.assertEqual(reader.post("/solicitudes/nueva", data=data).status_code, 422)
        self.assertIn("Pendiente", reader.get("/solicitudes").text)
        self.assertEqual(reader.post("/admin/solicitudes/1/aprobar", data=dict(csrf=token)).status_code, 403)

        token = re.search(r'name="csrf" value="([^"]+)', admin.get("/admin/solicitudes").text)[1]
        self.assertEqual(admin.post("/admin/solicitudes/1/aprobar", data=dict(csrf=token)).status_code, 302)
        self.assertEqual(admin.post("/admin/solicitudes/1/aprobar", data=dict(csrf=token)).status_code, 404)
        self.assertIn("Aprobada", reader.get("/solicitudes").text)
        self.assertIn("Persona Solicitada", reader.get("/").text)
        self.assertEqual(reader.get("/api/cuentas/solicitada/evaluacion").json["risk"], "alta")

        second = {**data, "username":"rechazada", "name":"Persona Rechazada"}
        self.assertEqual(reader.post("/solicitudes/nueva", data=second).status_code, 302)
        self.assertEqual(admin.post("/admin/solicitudes/2/rechazar", data=dict(csrf=token, decision_note="No corresponde al perfil solicitado.")).status_code, 302)
        self.assertIn("Rechazada", reader.get("/solicitudes").text)
        self.assertEqual(reader.get("/api/cuentas/rechazada/evaluacion").status_code, 404)

    def test_z_admin_can_change_username_and_hashed_password(self):
        c = app.test_client()
        token = re.search(rb'name="csrf" value="([^"]+)', c.get("/admin/login").data)[1].decode()
        c.post("/admin/login", data=dict(csrf=token, username="admin", password="clave-segura-1234"))
        other = app.test_client()
        other_token = re.search(rb'name="csrf" value="([^"]+)', other.get("/admin/login").data)[1].decode()
        other.post("/admin/login", data=dict(csrf=other_token, username="admin", password="clave-segura-1234"))
        token = re.search(r'name="csrf" value="([^"]+)', c.get("/admin/credenciales").text)[1]
        self.assertEqual(c.post("/admin/credenciales", data=dict(csrf=token, username="responsable", current_password="wrong", new_password="correcta-larga-123", confirm_password="correcta-larga-123")).status_code, 422)
        self.assertEqual(c.post("/admin/credenciales", data=dict(csrf=token, username="responsable", current_password="clave-segura-1234", new_password="correcta-larga-123", confirm_password="correcta-larga-123")).status_code, 302)
        self.assertEqual(c.get("/admin").status_code, 302)
        self.assertEqual(other.get("/admin").status_code, 302)
        token = re.search(rb'name="csrf" value="([^"]+)', c.get("/admin/login").data)[1].decode()
        self.assertEqual(c.post("/admin/login", data=dict(csrf=token, username="admin", password="clave-segura-1234")).status_code, 401)
        self.assertEqual(c.post("/admin/login", data=dict(csrf=token, username="responsable", password="correcta-larga-123")).status_code, 302)

    def test_zz_admin_password_recovery_uses_token_once(self):
        os.environ["ADMIN_RECOVERY_TOKEN"] = "token-secreto-de-prueba"
        try:
            c = app.test_client()
            token = re.search(r'name="csrf" value="([^"]+)', c.get("/admin/recuperar").text)[1]
            data = dict(csrf=token, recovery_token="token-secreto-de-prueba",
                        password="nueva-clave-segura-123", confirm_password="nueva-clave-segura-123")
            wrong = c.post("/admin/recuperar", data={**data, "recovery_token":"incorrecto"})
            self.assertEqual(wrong.status_code, 422)
            self.assertIn("El token no coincide", wrong.text)
            self.assertEqual(c.post("/admin/recuperar", data={**data, "password":"corta", "confirm_password":"corta"}).status_code, 422)
            success = c.post("/admin/recuperar", data=data)
            self.assertEqual(success.status_code, 302)
            self.assertIn("recuperada=1", success.headers["Location"])
            token = re.search(r'name="csrf" value="([^"]+)', c.get("/admin/recuperar").text)[1]
            used = c.post("/admin/recuperar", data={**data, "csrf":token})
            self.assertEqual(used.status_code, 422)
            self.assertIn("Este token ya se utilizó", used.text)
            token = re.search(r'name="csrf" value="([^"]+)', c.get("/login").text)[1]
            self.assertEqual(c.post("/login", data=dict(csrf=token, username="responsable", password="correcta-larga-123")).status_code, 401)
            self.assertEqual(c.post("/login", data=dict(csrf=token, username="responsable", password="nueva-clave-segura-123")).status_code, 302)
        finally:
            os.environ.pop("ADMIN_RECOVERY_TOKEN", None)



def tearDownModule():
    from models import engine
    engine.dispose()
    temp.cleanup()
