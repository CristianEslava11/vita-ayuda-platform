# Vita Ayuda

Plataforma para una IPS piloto que reúne la reserva de citas, la atención médica y el seguimiento de pacientes con condiciones crónicas.

## Funciones por rol

| Rol | Funciones |
| --- | --- |
| Paciente | Reserva una cita eligiendo médico, fecha y turno. Puede cancelar citas propias futuras que aún no han iniciado. Registra signos vitales según las condiciones asignadas y consulta su evolución, historial de atención, avisos y conversaciones de seguimiento. |
| Médico | Consulta su panel, filtra la agenda e inicia las citas asignadas. Registra notas de atención, diagnósticos, condiciones y tratamientos. Durante la consulta o el seguimiento vigente, consulta la ficha y la evolución del paciente. También puede responder mensajes, revisar alertas y consultar las reglas configuradas. |
| Administración | Crea, edita, desactiva y reactiva cuentas de médicos y pacientes. Configura los horarios semanales y bloquea fechas completas. Gestiona la agenda de la IPS, reprograma y cancela citas, y administra las reglas de avisos. |

Las citas duran 30 minutos y se muestran en hora de Bogotá. Los médicos empiezan con un horario editable de lunes a viernes, de 08:00 a 17:00. El backend vuelve a comprobar el horario, los bloqueos y los cruces al reservar o reprogramar. La cancelación conserva la cita en el historial y libera el turno. La desactivación de una cuenta requiere resolver primero sus citas futuras o en atención. [Guía de módulos](docs/nuevos-modulos.md)

Las contraseñas se guardan con bcrypt. La sesión usa un JWT de 24 horas en una cookie `HttpOnly`. El backend verifica el rol, el estado de la cuenta y el acceso a cada registro. También limita los intentos de inicio de sesión y valida el origen de las solicitudes que modifican datos. [Arquitectura y controles de acceso](docs/arquitectura.md)

## Requisitos y ejecución

Node.js 22 o superior, npm, Git y un proyecto PostgreSQL en Supabase.

En la raíz del repositorio, instala las dependencias y prepara los archivos de entorno.

```powershell
npm install
npm run setup:env
```

Configura `DATABASE_URL` en `apps/backend/.env`. El comando `npm run setup:env` genera `JWT_SECRET` si está vacío y conserva la configuración existente. [Configuración de Supabase](docs/supabase.md)

Para crear el primer administrador, define `BOOTSTRAP_ADMIN_EMAIL` y `BOOTSTRAP_ADMIN_PASSWORD` en el mismo archivo antes de ejecutar el seed. Usa una contraseña de al menos 12 caracteres y hasta 72 bytes. [Preparación del administrador](docs/nuevos-modulos.md#preparación-local)

Aplica las migraciones, genera el cliente Prisma, carga los catálogos e inicia el sistema.

```powershell
npm run db:deploy
npm run db:generate
npm run db:seed
npm run dev
```

- [Aplicación](http://localhost:3000/login)
- [Estado de la API](http://localhost:3001/api/health)

La API usa `http://localhost:3001/api` por defecto. Abre la aplicación con el mismo origen configurado en `FRONTEND_URL`. Presiona `Ctrl+C` para detener ambos servicios.

Para actualizar una base ya preparada, detén los servicios, aplica `npm run db:deploy` y vuelve a iniciar con `npm run dev`. Las migraciones de horarios conservan las citas existentes.

## Despliegue en Render

El Blueprint `render.yaml` crea un servicio para Next.js y otro para NestJS. El frontend publica la aplicación y reenvía `/api` al backend. La base de datos permanece en Supabase. [Guía de despliegue](docs/render.md)

## Demostración

El seed crea los catálogos y una cuenta ficticia de paciente. Al repetirlo, conserva las contraseñas y los perfiles existentes.

- **Correo** `paciente@vitaayuda.local`
- **Contraseña** `Paciente2026!`

Con una cuenta de administrador, crea un médico ficticio y configura su horario. Como paciente, reserva una cita. Como médico, inicia la consulta y asigna al paciente una condición de seguimiento al guardar la nota. Luego vuelve al portal del paciente para registrar las mediciones habilitadas por esa condición y revisar el historial, la gráfica de evolución y el chat de seguimiento. [Guion de demostración](docs/demostracion.md)

En `apps/backend/.env`, `MONITORING_DEMO_MODE=true` permite guardar varios registros independientes el mismo día con **Guardar nuevo registro**. Con `MONITORING_DEMO_MODE=false`, el formulario registra o corrige las mediciones del día y conserva el historial. `INTERNAL_ALERTS_ENABLED=true` habilita la evaluación de las reglas de avisos que configure Administración para la demostración. Ambas opciones están desactivadas por defecto. Reinicia el backend después de cambiar su configuración.

## Comandos

| Comando | Propósito |
| --- | --- |
| `npm run setup:env` | Prepara el entorno local y el secreto JWT |
| `npm run dev` | Inicia el frontend y el backend |
| `npm run build` | Compila los paquetes y las aplicaciones |
| `npm run typecheck` | Valida TypeScript |
| `npm run db:validate` | Valida el esquema Prisma |
| `npm run db:deploy` | Aplica las migraciones versionadas |
| `npm run db:generate` | Genera el cliente Prisma |
| `npm run db:seed` | Carga los catálogos, el paciente ficticio y el administrador inicial si está configurado |
| `npm run db:studio` | Abre Prisma Studio |
| `npm run test:unit` | Ejecuta las pruebas unitarias del backend |
| `npm run test:integration` | Comprueba sesión, aislamiento y monitoreo |
| `npm run test:modules` | Comprueba cuentas, horarios, citas, atención, seguimiento y avisos |

Ejecuta las pruebas de integración con el backend conectado a una base PostgreSQL de pruebas con migraciones y catálogos cargados. Configura `DATABASE_URL` para esa base y define `VITA_MODULES_TEST=true` para `npm run test:modules`. [Configuración de las pruebas](docs/nuevos-modulos.md#comprobaciones)

## Arquitectura

Vita Ayuda es un monorepo con npm workspaces. El frontend usa Next.js con App Router. El backend usa NestJS como monolito modular y aplica arquitectura hexagonal por módulo. Prisma gestiona la persistencia en PostgreSQL. [Arquitectura del proyecto](docs/arquitectura.md)
