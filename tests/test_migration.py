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
                connection.execute(text("CREATE TABLE administrators (username VARCHAR(32) PRIMARY KEY, password_hash VARCHAR(255) NOT NULL)"))
                connection.execute(text("INSERT INTO departments VALUES (1, 'Tecnología', 'GRP_Tecnologia', 1)"))
                connection.execute(text("INSERT INTO roles VALUES (1, 1, 'Analista')"))
                connection.execute(text("INSERT INTO accounts VALUES ('existente', 'Persona Existente', 1, 'Tecnología', 'Analista', 1, 1, 0)"))
                connection.execute(text("INSERT INTO administrators VALUES ('admin', 'hash-anterior')"))
            original_engine = models.engine
            try:
                models.engine = engine
                models.initialize()
                self.assertIn("area_member", {column["name"] for column in inspect(engine).get_columns("accounts")})
                self.assertIn("session_version", {column["name"] for column in inspect(engine).get_columns("administrators")})
                with engine.connect() as connection:
                    self.assertEqual(connection.scalar(text("SELECT area_member FROM accounts WHERE username='existente'")), 1)
                    self.assertEqual(connection.scalar(text("SELECT session_version FROM administrators WHERE username='admin'")), 1)
                    self.assertEqual(connection.scalar(text("SELECT password_hash FROM administrators WHERE username='admin'")), "hash-anterior")
                    self.assertEqual(connection.scalar(text("SELECT COUNT(*) FROM administrators")), 1)
                    self.assertEqual(connection.scalar(text("SELECT password_hash FROM app_users WHERE username='admin'")), "hash-anterior")
                    self.assertEqual(connection.scalar(text("SELECT role FROM app_users WHERE username='admin'")), "admin")
            finally:
                models.engine = original_engine
                engine.dispose()
