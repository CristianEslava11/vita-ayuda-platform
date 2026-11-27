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
3. En **Gestión de cuentas**, abre la cuenta de un médico para configurar el horario semanal y bloquear días completos. En **Agenda de la IPS**, selecciona al paciente, al médico y un turno futuro de 30 minutos en hora de Bogotá. La agenda ofrece turnos dentro de los intervalos del médico y comprueba conflictos de médico y paciente incluso ante solicitudes simultáneas.
4. Ingresa a **Mis Citas** como paciente. En **Agendar mi cita**, busca un médico por nombre o especialidad, elige una fecha y una hora disponible y confirma el motivo. La cuenta del paciente se obtiene de la sesión. Las citas propias futuras se pueden cancelar desde esa pantalla hasta que comience la consulta. En **Mi Agenda**, el médico ve las citas que le corresponden. El administrador conserva la gestión de agenda, sin acceso a notas, mediciones ni conversaciones.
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
- Un turno disponible es futuro, dura 30 minutos, cabe completo dentro del horario semanal del médico y su fecha no está bloqueada. El sistema comprueba que ambas cuentas estén activas y que ninguna tenga un turno ocupado en ese horario.
- El paciente cancela su cita desde **Mis Citas** mientras sea futura y aún no haya iniciado. La cita queda en el historial como cancelada y el turno vuelve a estar disponible. Administración conserva la reprogramación y la cancelación administrativa.

## Horarios y gestión de cuentas

- La migración `20261126090000_doctor_availability` agrega horarios y fechas bloqueadas. Establece para los médicos existentes un horario inicial de lunes a viernes de 08:00 a 17:00 en Bogotá y conserva todas las citas existentes. Los médicos creados desde Administración reciben el mismo horario inicial.
- Cada día puede tener varios intervalos sin cruces. Para cerrar un día concreto, bloquea la fecha completa. Si un cambio afecta citas futuras o en atención, el sistema pide resolverlas en la agenda.
- En **Gestión de cuentas**, busca por nombre, correo o identificación. Puedes corregir los datos de un médico o paciente y desactivar o reactivar su cuenta conservando el historial. La ficha de gestión enlaza a la agenda de esa cuenta cuando hay citas pendientes.

Para probar el flujo, ajusta el horario de un médico ficticio y bloquea una fecha. Como paciente, verifica que ese día no se ofrezcan turnos y reserva en otra fecha. Comprueba que el turno ocupado desaparezca de disponibilidad y que Administración vea la cita pendiente en ambas cuentas. Cancélala desde el portal del paciente, verifica que aparece en el historial y comprueba que vuelve a ofrecerse el turno.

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
