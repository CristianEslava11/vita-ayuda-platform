# Publicar Vita Ayuda en Render

El Blueprint `render.yaml` crea `vita-ayuda-web` para el frontend Next.js y `vita-ayuda-api` para el backend NestJS. Ambos servicios usan el plan Free y se construyen desde la raíz del monorepo. Comparte la URL del frontend para acceder a la aplicación.

## 1. Preparar Supabase y GitHub

- Usa una base con las migraciones aplicadas y datos ficticios para la entrega pública. Si ya ejecutaste `npm run db:deploy` sobre esa misma base, puedes continuar.
- Si eliges una base nueva, configúrala localmente y ejecuta `npm run db:deploy`, `npm run db:generate` y `npm run db:seed` antes de conectarla a Render. El seed prepara los catálogos y permite crear el administrador inicial. [Configuración de Supabase](supabase.md) · [Primer administrador](nuevos-modulos.md#preparación-local)
- Usa cuentas ficticias con contraseñas propias para la demostración pública. Si la base contiene la cuenta ficticia que figura en el README, desactívala desde Administración después de resolver sus citas pendientes.
- Sube a `main` el commit que agrega `render.yaml` y los cambios de despliegue.

## 2. Crear el Blueprint

1. En el panel de Render, selecciona **New → Blueprint** y conecta el repositorio `vita-ayuda-platform`.
2. Selecciona la rama `main`, usa `render.yaml` como ruta del Blueprint y ponle el nombre **Vita Ayuda**.
3. Cuando Render pida `DATABASE_URL` para `vita-ayuda-api`, pega la URI PostgreSQL de **Session pooler** de Supabase. Usa el puerto `5432` y `sslmode=require`. Pega únicamente la URI, sin comillas ni el prefijo `DATABASE_URL=`. [URI de Prisma en Supabase](https://supabase.com/docs/guides/database/prisma)
4. Confirma que la vista previa muestre dos **Web Services** en el plan **Free** y selecciona **Deploy Blueprint**. Render genera `JWT_SECRET` para la API y asigna `BACKEND_URL` al frontend a partir de la URL pública de la API. [Crear un Blueprint](https://render.com/docs/infrastructure-as-code#setup) · [Variables de un Blueprint](https://render.com/docs/blueprint-spec#setting-environment-variables)

## 3. Autorizar el origen de la aplicación

1. Una vez creados ambos servicios, abre `vita-ayuda-web` y copia su URL HTTPS desde el panel de Render.
2. Abre `vita-ayuda-api` y entra a **Environment**. Agrega `FRONTEND_URL` con la URL que copiaste, tal como aparece, sin agregar `/login` ni `/api`.
3. Guarda con **Save and deploy** y espera que la API vuelva a estar disponible. [Variables de entorno de Render](https://render.com/docs/configure-environment-variables)

Si el guion requiere varios registros diarios o avisos, configura respectivamente `MONITORING_DEMO_MODE=true` o `INTERNAL_ALERTS_ENABLED=true` en el entorno de `vita-ayuda-api`.

## 4. Verificar el despliegue

1. Abre `/api/health` desde la URL del **frontend**. Debe mostrar un JSON con `status: "ok"` y `database: "configured"`. Eso comprueba que el reenvío funciona y que la API tiene una URI configurada.
2. Abre `/login` en una ventana privada e inicia sesión con una cuenta ficticia. Recarga el panel para verificar que la sesión se conserva.
3. Reserva y cancela una cita ficticia. Confirma que queda en el historial y que el turno se libera. El inicio de sesión y la cita verifican la conexión efectiva con Supabase.

En el plan Free, los servicios entran en reposo tras 15 minutos sin solicitudes. Si la primera consulta tarda o muestra una página de arranque, abre `/api/health` en la URL directa de `vita-ayuda-api` y espera su respuesta. Después vuelve a la aplicación y verifica el inicio de sesión antes de sustentar. [Límites del plan Free](https://render.com/docs/free#spinning-down-on-idle)

Si el inicio de sesión responde `429`, espera un minuto antes de volver a intentarlo. Las solicitudes que llegan por una misma dirección del proxy pueden compartir el límite de intentos.

Para una actualización que incluya migraciones, aplica `npm run db:deploy` desde tu entorno local contra la base de esa entrega antes de publicar el código que las necesita. El Blueprint construye y arranca ambos servicios.
