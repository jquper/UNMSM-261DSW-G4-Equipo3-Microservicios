import { Pool } from 'pg';
import * as bcrypt from 'bcrypt';

async function seed() {
  console.log('🌱 Sembrando base de datos de microservicios (K8s / Local)...');

  const connectionString = (dbName: string) =>
    `postgresql://clinica_ms:clinica_ms_pass@localhost:5433/${dbName}`;

  // 1. Especialidades
  console.log('Inserting specialties...');
  const specialtiesPool = new Pool({ connectionString: connectionString('specialties_db') });
  await specialtiesPool.query('DELETE FROM specialties');
  const specialtiesData = [
    { name: 'Medicina General', description: 'Atención primaria y medicina general', color: '#3B82F6' },
    { name: 'Pediatría', description: 'Atención médica a niños y adolescentes', color: '#10B981' },
    { name: 'Ginecología', description: 'Salud femenina y obstetricia', color: '#F59E0B' },
    { name: 'Cardiología', description: 'Enfermedades del corazón y sistema circulatorio', color: '#EF4444' },
    { name: 'Traumatología', description: 'Lesiones musculoesqueléticas y fracturas', color: '#8B5CF6' },
    { name: 'Neurología', description: 'Enfermedades del sistema nervioso', color: '#06B6D4' },
    { name: 'Oftalmología', description: 'Salud ocular y cirugía de ojos', color: '#84CC16' },
    { name: 'Dermatología', description: 'Enfermedades de la piel, cabello y uñas', color: '#F97316' },
    { name: 'Emergencias', description: 'Atención de urgencias y emergencias 24/7', color: '#DC2626' },
  ];
  const specialtiesMap: Record<string, string> = {};
  for (const item of specialtiesData) {
    const res = await specialtiesPool.query(
      'INSERT INTO specialties (name, description, color) VALUES ($1, $2, $3) RETURNING id',
      [item.name, item.description, item.color]
    );
    specialtiesMap[item.name] = res.rows[0].id;
  }
  await specialtiesPool.end();
  console.log('✅ Specialties inserted.');

  // 2. Usuarios (Identity)
  console.log('Inserting users...');
  const identityPool = new Pool({ connectionString: connectionString('identity_db') });
  await identityPool.query('DELETE FROM users');
  const adminHash = await bcrypt.hash('Admin123!', 12);
  const doctorHash = await bcrypt.hash('Doctor123!', 12);
  const staffHash = await bcrypt.hash('Staff123!', 12);

  const insertUser = async (email: string, pass: string, fn: string, ln: string, role: string) => {
    const res = await identityPool.query(
      'INSERT INTO users (email, password, first_name, last_name, role) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [email, pass, fn, ln, role]
    );
    return res.rows[0].id;
  };

  const adminId = await insertUser('admin@clinica.pe', adminHash, 'Administrador', 'Sistema', 'admin');
  await insertUser('recepcion@clinica.pe', staffHash, 'Ana', 'Martínez', 'receptionist');
  const cashierId = await insertUser('caja@clinica.pe', staffHash, 'Rosa', 'Quispe', 'cashier');
  await insertUser('farmacia@clinica.pe', staffHash, 'Luis', 'Mendoza', 'pharmacy_tech');
  await insertUser('enfermeria@clinica.pe', staffHash, 'Carmen', 'Huanca', 'nurse');

  const doctorUsersData = [
    { email: 'dr.garcia@clinica.pe', firstName: 'Carlos', lastName: 'García Ruiz', specialty: 'Medicina General', cmp: 'CMP-12345', fee: '80.00' },
    { email: 'dr.lopez@clinica.pe', firstName: 'María', lastName: 'López Sánchez', specialty: 'Pediatría', cmp: 'CMP-67890', fee: '90.00' },
    { email: 'dr.torres@clinica.pe', firstName: 'Juan', lastName: 'Torres Vega', specialty: 'Ginecología', cmp: 'CMP-11111', fee: '100.00' },
    { email: 'dr.rojas@clinica.pe', firstName: 'Patricia', lastName: 'Rojas Flores', specialty: 'Cardiología', cmp: 'CMP-22222', fee: '120.00' },
    { email: 'dr.chavez@clinica.pe', firstName: 'Roberto', lastName: 'Chávez Pérez', specialty: 'Traumatología', cmp: 'CMP-33333', fee: '110.00' },
    { email: 'dr.mendez@clinica.pe', firstName: 'Sandra', lastName: 'Méndez Castro', specialty: 'Neurología', cmp: 'CMP-44444', fee: '130.00' },
    { email: 'dr.vargas@clinica.pe', firstName: 'Andrés', lastName: 'Vargas Díaz', specialty: 'Oftalmología', cmp: 'CMP-55555', fee: '95.00' },
    { email: 'dr.paredes@clinica.pe', firstName: 'Claudia', lastName: 'Paredes Luna', specialty: 'Dermatología', cmp: 'CMP-66666', fee: '85.00' },
    { email: 'dr.quispe@clinica.pe', firstName: 'Miguel', lastName: 'Quispe Mamani', specialty: 'Emergencias', cmp: 'CMP-77777', fee: '60.00' },
  ];

  const doctorsMap: Array<{ userId: string; specialtyId: string; cmp: string; fee: string }> = [];
  for (const d of doctorUsersData) {
    const uId = await insertUser(d.email, doctorHash, d.firstName, d.lastName, 'doctor');
    doctorsMap.push({
      userId: uId,
      specialtyId: specialtiesMap[d.specialty],
      cmp: d.cmp,
      fee: d.fee,
    });
  }
  await identityPool.end();
  console.log('✅ Users inserted.');

  // 3. Médicos (Doctors)
  console.log('Inserting doctors...');
  const doctorsPool = new Pool({ connectionString: connectionString('doctors_db') });
  await doctorsPool.query('DELETE FROM doctors');
  for (const doc of doctorsMap) {
    await doctorsPool.query(
      'INSERT INTO doctors (user_id, specialty_id, cmp, consultation_fee) VALUES ($1, $2, $3, $4)',
      [doc.userId, doc.specialtyId, doc.cmp, doc.fee]
    );
  }
  await doctorsPool.end();
  console.log('✅ Doctors inserted.');

  // 4. Pacientes (Patients)
  console.log('Inserting patients...');
  const patientsPool = new Pool({ connectionString: connectionString('patients_db') });
  await patientsPool.query('DELETE FROM patients');
  const patientsData = [
    {
      documentType: 'DNI', documentNumber: '12345678',
      firstName: 'Pedro', lastName: 'Ramírez Torres',
      birthDate: '1985-03-15', gender: 'M',
      phone: '987654321', email: 'pedro.ramirez@email.com',
      bloodType: 'O+', district: 'San Isidro',
      address: 'Av. Javier Prado 1234, San Isidro',
      emergencyContactName: 'María Ramírez', emergencyContactPhone: '987111222',
    },
    {
      documentType: 'DNI', documentNumber: '87654321',
      firstName: 'Lucía', lastName: 'Vásquez Huamán',
      birthDate: '1992-07-22', gender: 'F',
      phone: '965432187', email: 'lucia.vasquez@email.com',
      bloodType: 'A+', district: 'Miraflores',
      address: 'Calle Lima 456, Miraflores',
      allergies: 'Penicilina',
    },
    {
      documentType: 'DNI', documentNumber: '45678901',
      firstName: 'Jorge', lastName: 'Mendoza Ríos',
      birthDate: '1978-11-08', gender: 'M',
      phone: '951234567', email: 'jorge.mendoza@email.com',
      bloodType: 'B+', district: 'Surco',
      address: 'Jr. Huallaga 789, Santiago de Surco',
      chronicConditions: 'Diabetes tipo 2, Hipertensión',
    },
  ];
  const patientIds: string[] = [];
  for (const p of patientsData) {
    const res = await patientsPool.query(
      `INSERT INTO patients (document_type, document_number, first_name, last_name, birth_date, gender, phone, email, blood_type, district, address, allergies, chronic_conditions, emergency_contact_name, emergency_contact_phone)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING id`,
      [p.documentType, p.documentNumber, p.firstName, p.lastName, p.birthDate, p.gender, p.phone, p.email, p.bloodType, p.district, p.address, p.allergies || null, p.chronicConditions || null, p.emergencyContactName || null, p.emergencyContactPhone || null]
    );
    patientIds.push(res.rows[0].id);
  }
  await patientsPool.end();
  console.log('✅ Patients inserted.');

  // 5. Cuentas de facturación (Billing)
  console.log('Inserting billing accounts...');
  const billingPool = new Pool({ connectionString: connectionString('billing_db') });
  await billingPool.query('DELETE FROM billing_accounts');
  for (const pId of patientIds) {
    await billingPool.query('INSERT INTO billing_accounts (patient_id, balance) VALUES ($1, $2)', [pId, '0.00']);
  }
  await billingPool.end();
  console.log('✅ Billing accounts inserted.');

  // 6. Cajas registradoras (Cash Register)
  console.log('Inserting cash registers & receipt series...');
  const cashPool = new Pool({ connectionString: connectionString('cash_register_db') });
  await cashPool.query('DELETE FROM cash_registers');
  await cashPool.query('DELETE FROM receipt_series');
  await cashPool.query(
    "INSERT INTO receipt_series (type, prefix, current_number, is_active) VALUES ('boleta', 'B001', 0, true), ('factura', 'F001', 0, true)"
  );
  await cashPool.query(
    "INSERT INTO cash_registers (name, assigned_user_id, status, opening_balance, opened_at) VALUES ('Caja Principal', $1, 'open', '500.00', NOW())",
    [cashierId]
  );
  await cashPool.end();
  console.log('✅ Cash registers and receipt series inserted.');

  // 7. Inventario de Farmacia (Pharmacy)
  console.log('Inserting pharmacy inventory...');
  const pharmacyPool = new Pool({ connectionString: connectionString('pharmacy_db') });
  await pharmacyPool.query('DELETE FROM pharmacy_inventory');
  const medications = [
    { medicationName: 'Paracetamol 500mg', genericName: 'Acetaminofén', presentation: 'Tabletas x 20', concentration: '500mg', stock: 200, minStock: 30, unitPrice: '0.50', expirationDate: '2026-12-31', lotNumber: 'LOT001', location: 'Anaquel A1' },
    { medicationName: 'Ibuprofeno 400mg', genericName: 'Ibuprofeno', presentation: 'Tabletas x 20', concentration: '400mg', stock: 150, minStock: 25, unitPrice: '0.80', expirationDate: '2026-10-31', lotNumber: 'LOT002', location: 'Anaquel A2' },
    { medicationName: 'Amoxicilina 500mg', genericName: 'Amoxicilina', presentation: 'Cápsulas x 21', concentration: '500mg', stock: 80, minStock: 15, unitPrice: '1.20', expirationDate: '2026-08-31', lotNumber: 'LOT003', location: 'Anaquel B1' },
    { medicationName: 'Omeprazol 20mg', genericName: 'Omeprazol', presentation: 'Cápsulas x 14', concentration: '20mg', stock: 120, minStock: 20, unitPrice: '0.60', expirationDate: '2027-03-31', lotNumber: 'LOT004', location: 'Anaquel B2' },
  ];
  for (const med of medications) {
    await pharmacyPool.query(
      `INSERT INTO pharmacy_inventory (medication_name, generic_name, presentation, concentration, stock, min_stock, unit_price, expiration_date, lot_number, location)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [med.medicationName, med.genericName, med.presentation, med.concentration, med.stock, med.minStock, med.unitPrice, med.expirationDate, med.lotNumber, med.location]
    );
  }
  await pharmacyPool.end();
  console.log('✅ Pharmacy inventory inserted.');

  console.log('\n🎉 Sembrado finalizado con éxito!');
}

seed().catch((err) => {
  console.error('❌ Error sembrando base de datos:', err);
  process.exit(1);
});
