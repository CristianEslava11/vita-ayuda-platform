const path = require('node:path');
process.loadEnvFile(path.join(__dirname, '../.env'));
const { PrismaClient } = require('@prisma/client');
const { hash } = require('bcryptjs');
const { VITAL_FIELDS, CHRONIC_CONDITIONS } = require('@vita-ayuda/shared');
const prisma = new PrismaClient();
async function bootstrapAdmin(roleId) {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!email && !password) return false;
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password?.trim() || password.length < 12 || Buffer.byteLength(password) > 72) {
    throw new Error('Configura un correo válido y una contraseña de al menos 12 caracteres y hasta 72 bytes para el administrador.');
  }
  const existing = await prisma.user.findUnique({ where: { email }, include: { userRoles: true } });
  if (existing) {
    if (existing.userRoles.length === 1 && existing.userRoles[0].roleId === roleId) return true;
    throw new Error('El correo del administrador ya existe con otro rol. El seed no cambia roles existentes.');
  }
  await prisma.user.create({ data: { email, passwordHash: await hash(password, 12), userRoles: { create: { roleId } } } });
  return true;
}
async function main() {
  const role = await prisma.role.upsert({ where: { nombre: 'PATIENT' }, update: {}, create: { nombre: 'PATIENT', descripcion: 'Paciente de la IPS' } });
  const admin = await prisma.role.upsert({ where: { nombre: 'ADMIN' }, update: {}, create: { nombre: 'ADMIN', descripcion: 'Personal de administración' } });
  await prisma.role.upsert({ where: { nombre: 'DOCTOR' }, update: {}, create: { nombre: 'DOCTOR', descripcion: 'Médico de la IPS' } });
  for (const nombre of ['Medicina general', 'Medicina interna', 'Cardiología']) {
    await prisma.specialty.upsert({ where: { nombre }, update: {}, create: { nombre } });
  }
  // Catálogo de muestra CIE-10 de la OMS; no contiene reglas ni umbrales.
  for (const { code, name } of CHRONIC_CONDITIONS) {
    await prisma.disease.upsert({ where: { code }, update: { name }, create: { code, name } });
  }
  const hasAdmin = await bootstrapAdmin(admin.id);
  for (const field of VITAL_FIELDS) {
    await prisma.vitalSignType.upsert({ where: { nombre: field.key }, update: { unidadBase: field.unit, descripcion: field.label }, create: { nombre: field.key, unidadBase: field.unit, descripcion: field.label } });
  }
  const email = 'paciente@vitaayuda.local';
  const user = await prisma.user.upsert({ where: { email }, update: {}, create: { email, passwordHash: await hash('Paciente2026!', 12) } });
  const roles = await prisma.userRole.findMany({ where: { userId: user.id } });
  if (!roles.length || (roles.length === 1 && roles[0].roleId === role.id)) {
    await prisma.userRole.upsert({ where: { userId_roleId: { userId: user.id, roleId: role.id } }, update: {}, create: { userId: user.id, roleId: role.id } });
    await prisma.patient.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id, nombres: 'Paciente', apellidos: 'Demo' } });
  }
  console.log('Catálogos de roles, especialidades y mediciones preparados.');
  console.log(hasAdmin ? 'Administrador preparado; se conserva su contraseña si ya existía.' : 'Sin administrador inicial: configura BOOTSTRAP_ADMIN_EMAIL y BOOTSTRAP_ADMIN_PASSWORD si lo necesitas.');
}
main().catch(error => {
  console.error(error.constructor === Error ? error.message : 'No fue posible preparar los datos. Revisa la migración y la conexión.');
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
