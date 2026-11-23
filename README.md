# Vita Ayuda

Plataforma de seguimiento y monitoreo de pacientes para una IPS piloto.

## Funciones disponibles

- Inicio y cierre de sesión mediante cookie HttpOnly y JWT con duración de 24 horas.
- Contraseñas protegidas con hash bcrypt.
- Perfil del paciente vinculado a su cuenta mediante userId.
- Dashboard del paciente, formulario de monitoreo diario e historial de mediciones con gráficas.
- Altas manuales de pacientes y médicos con un administrador de la IPS.
- Agenda de citas por turnos y vistas separadas para el paciente y el médico.
- Reserva del propio paciente con selección de médico, fecha y turnos disponibles, comprobados nuevamente al guardar.
- Atención por cita, historial del paciente, chat de seguimiento y avisos internos de demostración.
- Registro y corrección de las mediciones habilitadas por las condiciones de seguimiento, con fecha del día calculada en America/Bogota.
- Modo de demostración opcional para guardar varios registros completos en el mismo día y compararlos en la evolución y el historial.
- Validación de datos y comprobación de propiedad del paciente en el backend.
- Limitación de intentos de login y comprobación del origen de solicitudes que modifican datos.

Consulta [altas, agenda y seguimiento](docs/nuevos-modulos.md) para preparar el primer administrador y recorrer los módulos. Los avisos quedan desactivados por defecto. Esta versión no incluye SMS, correo ni importación de archivos.

## Requisitos y ejecución

Node.js 22 o superior, npm, Git y un proyecto PostgreSQL en Supabase.

Desde la raíz:

```powershell
npm install
npm run setup:env
```

Configura DATABASE_URL en apps/backend/.env siguiendo [la guía de Supabase](docs/supabase.md). setup:env genera un JWT_SECRET aleatorio solo si no existe y crea los archivos de entorno locales sin reemplazar la configuración existente.

```powershell
npm run db:deploy
npm run db:seed
npm run dev
```

- Aplicación: http://localhost:3000/login
- API: http://localhost:3001/api
- Estado: http://localhost:3001/api/health
- Ctrl+C detiene ambos procesos.

Usa localhost para ambas aplicaciones. FRONTEND_URL debe coincidir con el origen que abre el navegador.

## Cuenta ficticia de demostración

- Correo: paciente@vitaayuda.local
- Contraseña: Paciente2026!

El seed crea el catálogo y la cuenta; al repetirlo conserva las contraseñas y los perfiles existentes. Las mediciones del paciente se registran desde el formulario.

## Registros para la demostración

En apps/backend/.env, `MONITORING_DEMO_MODE=true` permite guardar un registro independiente por envío con todas las mediciones de las condiciones asignadas al paciente. Monitoreo Diario muestra el botón **Guardar nuevo registro** cuando hay un formulario habilitado. El historial separa cada envío y la evolución incluye su hora.

Para volver al registro diario, cambia a `MONITORING_DEMO_MODE=false`, reinicia `npm run dev` y recarga la página. El botón vuelve a registrar o corregir las mediciones de hoy. Los registros de demostración existentes permanecen en el historial. No se requieren cambios en Supabase ni nuevas migraciones.

## Comandos

| Comando | Propósito |
| --- | --- |
| npm run setup:env | Prepara entorno local y secreto JWT |
| npm run dev | Inicia frontend y backend |
| npm run build | Compila paquetes y aplicaciones |
| npm run typecheck | Valida TypeScript |
| npm run db:validate | Valida el esquema Prisma |
| npm run db:deploy | Aplica migraciones versionadas |
| npm run db:seed | Carga catálogo y cuenta ficticia |
| npm run db:studio | Abre Prisma Studio |
| npm run test:integration | Prueba la API con ambos servicios iniciados |
| npm run test:modules | Prueba altas, agenda, atención, seguimiento y avisos con una base de pruebas |

La prueba de integración crea pacientes ficticios temporales, comprueba aislamiento y persistencia, y elimina únicamente sus propios registros al terminar. Requiere conexión a la nueva base y que el backend esté ejecutándose.

## Arquitectura

Monorepo con npm workspaces. Backend NestJS como monolito modular, con arquitectura hexagonal por módulo; frontend Next.js con App Router.

Ver [arquitectura](docs/arquitectura.md), [guion de demostración](docs/demostracion.md) y [configuración de Supabase](docs/supabase.md).
