import os
import tempfile
import unittest
from pathlib import Path

from sqlalchemy import create_engine, inspect, text

import models


class MigrationTest(unittest.TestCase):
    def test_existing_accounts_get_observed_group_without_data_loss(self):
        with tempfile.TemporaryDirectory() as directory:
            engine = create_engine("sqlite:///" + str(Path(directory) / "old.sqlite"))
            with engine.begin() as connection:
                connection.execute(text("CREATE TABLE departments (id INTEGER PRIMARY KEY, name VARCHAR(80) NOT NULL, \"group\" VARCHAR(80) NOT NULL, version INTEGER NOT NULL)"))
                connection.execute(text("CREATE TABLE roles (id INTEGER PRIMARY KEY, department_id INTEGER NOT NULL, name VARCHAR(80) NOT NULL)"))
                connection.execute(text("CREATE TABLE accounts (username VARCHAR(32) PRIMARY KEY, name VARCHAR(80) NOT NULL, role_id INTEGER NOT NULL, actual_area VARCHAR(80) NOT NULL, actual_title VARCHAR(80) NOT NULL, enabled BOOLEAN NOT NULL, member BOOLEAN NOT NULL, extra BOOLEAN NOT NULL)"))
                connection.execute(text("INSERT INTO departments VALUES (1, 'Tecnología', 'GRP_Tecnologia', 1)"))
                connection.execute(text("INSERT INTO roles VALUES (1, 1, 'Analista')"))
                connection.execute(text("INSERT INTO accounts VALUES ('existente', 'Persona Existente', 1, 'Tecnología', 'Analista', 1, 1, 0)"))
            original_engine = models.engine
            original_password = os.environ.get("ADMIN_PASSWORD")
            try:
                models.engine = engine
                os.environ["ADMIN_PASSWORD"] = "clave-inicial-segura"
                models.initialize()
                self.assertIn("area_member", {column["name"] for column in inspect(engine).get_columns("accounts")})
                with engine.connect() as connection:
                    self.assertEqual(connection.scalar(text("SELECT area_member FROM accounts WHERE username='existente'")), 1)
                    self.assertEqual(connection.scalar(text("SELECT COUNT(*) FROM administrators")), 1)
            finally:
                models.engine = original_engine
                if original_password is None:
                    os.environ.pop("ADMIN_PASSWORD", None)
                else:
                    os.environ["ADMIN_PASSWORD"] = original_password
                engine.dispose()
