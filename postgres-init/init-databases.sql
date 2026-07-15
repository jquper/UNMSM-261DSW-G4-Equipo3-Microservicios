-- Un Postgres compartido, una base de datos lógica por servicio (aislamiento
-- de esquema/conexión sin levantar un contenedor de BD por servicio, a
-- diferencia del demo Java). Ver plan: "Arquitectura objetivo".
CREATE DATABASE identity_db;
CREATE DATABASE specialties_db;
CREATE DATABASE doctors_db;
CREATE DATABASE patients_db;
CREATE DATABASE billing_db;
CREATE DATABASE tickets_db;
CREATE DATABASE appointments_db;
CREATE DATABASE emergencies_db;
CREATE DATABASE cash_register_db;
CREATE DATABASE medical_records_db;
CREATE DATABASE prescriptions_db;
CREATE DATABASE pharmacy_db;
