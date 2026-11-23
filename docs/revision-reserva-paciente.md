# Revisión con Antigravity: reserva de citas del paciente

Alcance: permitir que el paciente elija médico, fecha y hora desde Mis Citas, manteniendo la gestión del administrador y las restricciones de acceso. Esta revisión no añade otros módulos.

## Implementación

- Backend appointments: DTO específico para el paciente, puertos y casos de uso de catálogo, disponibilidad y reserva propia.
- Repositorio Prisma: busca el paciente por el usuario autenticado; valida perfiles activos y rol único; consulta únicamente horas libres. Reutiliza los índices únicos de turnos y el mismo guardado de administración.
- Frontend: componente patient-booking, integrado en appointment-board, con búsqueda de médicos por nombre o especialidad y selección de fecha y horas libres. Cancela consultas obsoletas y actualiza opciones después del guardado o de un conflicto.
- Se mantienen bloqueados para el paciente el directorio administrativo, la creación para terceros, la reprogramación y la cancelación.
- Sin cambios del esquema, migraciones, paquetes, SMS, correo ni Supabase.

Disponibilidad corresponde a turnos de 30 minutos de la política existente, en Bogotá, sin colisiones y con médico activo. No se implementan jornadas laborales, vacaciones ni duraciones variables. Véase nuevos-modulos.md para el contrato y el recorrido.

## Puntos a revisar

1. Que un paciente nunca pueda suplantar patientId ni createdById y las respuestas no filtren nombres de otros pacientes, motivos ni IDs de citas ajenas.
2. Que catálogo, disponibilidad y reserva rechacen roles no admitidos y perfiles/médicos inactivos o con varios roles.
3. Validación estricta de fecha de consulta, zona horaria del guardado, turnos pasados y medias horas.
4. Disponibilidad del médico y del propio paciente, incluso con distintos médicos.
5. Concurrencia entre reserva del paciente y agenda administrativa: un solo guardado y 409 para el conflicto.
6. Cancelación administrativa que libera el turno y persistencia de la reserva en ambas vistas.
7. Interfaz: carga, búsqueda vacía, falta de médicos, falta de horas, errores, cambios rápidos de médico/fecha, respuestas fuera de orden y actualización después de un conflicto.
8. Conservación de las pruebas anteriores de roles, atención, seguimiento, avisos y monitoreo.

Pruebas nuevas: appointment-booking.unit.cjs y extensión de modules.integration.cjs. Esta última usa cuentas ficticias y una fecha futura, y limpia sus propios registros al finalizar.

Verificación realizada: compilación completa OK; 5/5 pruebas unitarias; 3/3 pruebas de integración en PostgreSQL local temporal. En navegador se creó un médico ficticio, el paciente seleccionó fecha y hora, reservó, recargó para verificar persistencia y el médico comprobó la cita en su propia agenda. Evidencia local ignorada por Git: .verification/reserva-paciente.jpg. No se conectó esta prueba a Supabase.

Ejecuta la compilación, las pruebas unitarias y la integración únicamente contra una base de pruebas. No hagas commit/push ni apliques migraciones en Supabase. Corrige fallos reproducibles dentro de este alcance y comunica archivo, causa y evidencia de la corrección. Evita sustituir los cambios previos realizados por otros agentes.
