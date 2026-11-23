# Altas, agenda y seguimiento de Vita Ayuda

Esta versión mantiene una IPS piloto y las interfaces del portal del paciente. Se agregaron los módulos Administración, Citas, Atención, Seguimiento y Avisos al monorepo.

## Preparación local

Desde la raíz, ejecuta `npm run setup:env` si todavía no tienes los archivos locales. Conserva la conexión de Supabase en `apps/backend/.env` y agrega:

```dotenv
BOOTSTRAP_ADMIN_EMAIL=
BOOTSTRAP_ADMIN_PASSWORD=
INTERNAL_ALERTS_ENABLED=false
```

Completa el correo y una contraseña única del primer administrador (mínimo 12 caracteres y máximo 72 bytes). Son valores locales. No uses el correo del paciente de demostración. El seed no promueve otras cuentas ni cambia la contraseña de un administrador existente. Después de crear el primer administrador puedes retirar las variables BOOTSTRAP de tu archivo local. La interfaz de altas crea exclusivamente pacientes y médicos; no crea administradores.

Antes de iniciar el backend con este código:

```powershell
npm run db:deploy
npm run db:seed
npm run dev
```

Prisma aplica las migraciones pendientes sobre el esquema actual. La migración de consulta agrega una columna opcional para conservar las notas anteriores. El seed prepara roles, especialidades y las tres condiciones del seguimiento.

## Recorrido

1. Abre `http://localhost:3000/login` e ingresa con el administrador configurado.
2. En **Altas de cuenta**, crea un paciente y un médico ficticios. El backend guarda la cuenta, el rol y el perfil juntos, y las contraseñas se almacenan como hashes. Cada médico tiene una especialidad en este alcance.
3. En **Agenda de la IPS**, selecciona el paciente, el médico y un turno futuro. En este avance los turnos son de 30 minutos, en punto o a la media hora, con horario de Bogotá. No se gestiona disponibilidad laboral ni turnos de duración variable. La agenda valida conflictos de médico y paciente incluso ante solicitudes simultáneas. Puedes reprogramar o cancelar turnos que no hayan iniciado; una cancelación libera el turno.
4. Ingresa a **Mis Citas** como paciente. En **Agendar mi cita**, busca un médico por nombre o especialidad, elige una fecha y una hora disponible y confirma el motivo. La cuenta del paciente se obtiene de la sesión. El backend consulta los turnos ocupados del médico y del propio paciente; no muestra datos de otras personas. En **Mi Agenda**, el médico ve también las citas reservadas por sus pacientes. Cada cuenta consulta únicamente las citas que le corresponden. El administrador conserva la gestión de agenda, sin acceso a notas, mediciones ni conversaciones.
5. Como médico asignado, entra a **Mi Agenda → Ver cita → Iniciar cita**. Puedes iniciarla antes de la hora agendada o hasta dos horas después de esa hora. El sistema conserva la fecha agendada, registra el inicio real y desde entonces da dos horas para completar la consulta. Durante ese plazo, **Continuar consulta** vuelve a abrir hasta diez notas anteriores, 60 mediciones recientes y el formulario de atención. La agenda administrativa bloquea la reprogramación y cancelación mientras la consulta está activa.
6. Escribe el resumen, el diagnóstico y el plan de tratamiento y seguimiento. Si el paciente aún no tiene una condición del catálogo de seguimiento, selecciona al menos una condición confirmada para completar la consulta. Puedes registrar las indicaciones del médico como parte de la nota. Al guardar se vinculan las condiciones, se cierra la cita y se abre la conversación en una transacción. El médico puede abrir **Ver consulta** y el paciente puede leer la nota en **Historial de atención**.
7. En **Seguimiento**, médico y paciente pueden intercambiar mensajes de texto. La escritura vence siete días después del cierre de la atención y ambos pueden leer los mensajes conservados. La lista cuenta los mensajes sin leer y se actualiza cada diez segundos mientras la pestaña está visible.
8. Opcional, solo con datos ficticios: activa `INTERNAL_ALERTS_ENABLED=true` y reinicia el backend. En **Reglas de demostración**, el administrador puede definir una comparación de prueba para un tipo de medición y una condición registrada. Los nuevos guardados de monitoreo evalúan la regla. Si coincide para ese paciente, aparece un aviso en **Avisos**; se puede marcar como leído. Corregir una medición que deja de coincidir retira el aviso activo. No hay evaluación retroactiva, alertas clínicas ni envíos por canales externos.

No hay registro público, gestión masiva, SMS, correo, recepción como rol separado ni diagnóstico automatizado. La versión es para el avance académico; antes de datos reales se deben revisar los controles operativos y el uso clínico.

## Portal médico

- **Panel médico** muestra la próxima cita, la consulta en curso si existe y los turnos del día en Bogotá. **Mi Agenda** filtra por fecha, estado, paciente y motivo.
- **Mis pacientes** muestra los pacientes activos con una cita programada o completada con el médico. La ficha muestra las citas con ese médico y habilita las condiciones, notas y mediciones durante una consulta iniciada o su seguimiento de siete días. Durante el seguimiento, las notas de la ficha son las redactadas por ese médico.
- **Monitoreo clínico** presenta las últimas mediciones, su evolución y el historial reciente de hasta 30 días. Las condiciones nuevas se registran al completar una consulta.
- **Alertas activas** permite marcar uno o varios avisos visibles como leídos. El estado de lectura pertenece a cada médico. **Reglas clínicas** permite consultar la configuración y su estado. Administración gestiona los cambios.

La migración `20261123090000_doctor_workspace` agrega la lectura de mensajes y alertas médicas. Aplícala con `npm run db:deploy` antes de iniciar esta versión.

## Monitoreo según las condiciones registradas

Antes de que el médico asigne una condición del catálogo, el paciente puede consultar su historial pero el formulario de monitoreo está pendiente. Al completar la consulta, recarga **Monitoreo Diario** para ver las mediciones habilitadas.

| Condición | Campos del proyecto |
| --- | --- |
| E11 · Diabetes mellitus tipo 2 | Glucosa |
| I10 · Hipertensión arterial | Presión sistólica y diastólica, y frecuencia cardíaca |
| I50 · Insuficiencia cardíaca | Presión sistólica y diastólica, frecuencia cardíaca, peso y saturación de oxígeno |

Con varias condiciones se combinan sus campos una sola vez. La API aplica la misma regla al guardar en modo diario o demostración. Los datos anteriores siguen disponibles en el historial. Las condiciones previas fuera de este catálogo se conservan y por sí solas no habilitan un formulario. En visitas posteriores, se pueden asociar condiciones adicionales.

Para ensayar con una cuenta ficticia nueva, revisa primero que el monitoreo aparezca pendiente. Reserva un turno próximo y, al llegar la hora, completa la consulta como el médico asignado con E11. Vuelve al portal del paciente y comprueba que solo aparezca Glucosa. Guarda una medición y revisa que el diagnóstico figure en el historial de atención.

## Reserva desde el portal del paciente

- El paciente reserva en `POST /api/appointments/mine` enviando solo `doctorId`, `startsAt` con zona horaria y `reason`. Enviar `patientId` o `createdById` se rechaza. La identidad y el autor se obtienen del usuario autenticado.
- `GET /api/appointments/doctors?search=...` es un catálogo acotado de médicos activos con un único rol DOCTOR: identificador del médico, nombre y especialidad. No expone correos, cuentas ni pacientes.
- `GET /api/appointments/availability?doctorId=...&date=AAAA-MM-DD` devuelve únicamente turnos futuros libres de ese día en Bogotá. También excluye los turnos ocupados del propio paciente, incluso si tiene cita con otro médico.
- La disponibilidad es una consulta previa: si otro envío ocupa el turno antes de confirmar, el guardado responde 409 y la pantalla vuelve a consultar las horas. Los índices únicos parciales existentes resuelven los conflictos entre pacientes y administración.
- “Disponible” significa cuenta/perfil activo, turno futuro de 30 minutos y ausencia de otra cita programada del médico o paciente. Aún no existen jornadas, vacaciones ni bloqueos de agenda laboral. Se conserva la política de turnos actual; no se presumen horarios laborales del médico.
- El paciente reserva para sí mismo. La reprogramación y cancelación continúan a cargo del administrador. No hay nueva migración, dependencia o cambio en SMS/correo para este ajuste.

Prueba manual: crea al menos un médico activo, entra como paciente, reserva desde **Mis Citas**, comprueba la cita tras recargar y luego ingresa como ese médico para verla en su agenda. Reserva ese horario para otro paciente o con otro médico para el mismo paciente: debe rechazarse el choque. Cancela desde administración y verifica que la hora vuelve a estar disponible al actualizar.

## Comprobaciones

```powershell
npm run build
npm run test:unit
```

Para validar la API, aplica migraciones y ejecuta el seed en una base de pruebas, arranca el backend conectado a ella y ejecuta:

```powershell
$env:DATABASE_URL = '<URI de la base PostgreSQL de pruebas>'
$env:VITA_MODULES_TEST = 'true'
npm run test:integration
npm run test:modules
```

Configura `VITA_TEST_API_URL` y `FRONTEND_URL` si se usan otros puertos. Para comprobar también la evaluación activa, arranca ese backend de pruebas con `INTERNAL_ALERTS_ENABLED=true`; con la bandera apagada la prueba verifica que no se generan avisos. El conjunto nuevo crea cuentas y datos ficticios temporales y limpia sus propios registros. Revisa que la URL de prueba corresponda al backend en ejecución.

La evaluación no demuestra accesibilidad integral, rendimiento bajo carga, alta disponibilidad ni habilitación para tratamiento clínico.
