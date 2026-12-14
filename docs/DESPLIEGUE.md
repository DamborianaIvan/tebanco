# Despliegue de Tebanco

Usá un repositorio privado independiente. Importá el mismo repositorio en Render y Vercel con la raíz del proyecto en la raíz del Git. Ambos proveedores usan el lockfile de npm de la raíz.

1. **MongoDB Atlas.** Creá un proyecto o una base dedicada llamada `tebanco`. Creá un usuario de base con `readWrite` sobre esa base y copiá la URI de conexión para Node.js. Agregá los rangos salientes del servicio de Render a la lista de acceso de Atlas. En Render los encontrás en **Connect → Outbound** del servicio.
2. **Vercel.** Importá el repositorio para reservar el dominio de producción. Usá Node.js 24 y los comandos de `vercel.json`. El deploy que use datos reales debe recibir `VITE_API_URL` antes de compilarlo.
3. **Render.** Creá un Blueprint con `render.yaml`. Ingresá `MONGODB_URI`, `BANCA_PASSWORD` y `PANEL_ORIGIN` con el origen exacto de Vercel, por ejemplo `https://tebanco.vercel.app`, sin barra final. Render genera `JWT_SECRET`. Si el primer arranque falla mientras completás la lista de acceso de Atlas, volvé a desplegar después de agregar los rangos.
4. **Vercel.** Definí `VITE_API_URL` en el entorno Production con el dominio HTTPS de Render sin el sufijo `/api` y redeplegá. El panel incorpora ese valor durante el build.
5. **Validación.** Verificá que `/api/health` en Render responda `{"status":"ok"}`. Entrá al panel, registrá una sesión de prueba y abrí el panel en otro navegador para confirmar que ambos muestran la misma banca. Eliminá el registro de prueba antes de importar el historial.

Las credenciales se configuran en Render. `VITE_API_URL` es la única variable requerida por el frontend y su valor es público. Si cambiás la contraseña por pérdida o exposición, rotá también `JWT_SECRET` para invalidar las sesiones emitidas.

## Importación desde la versión HTML

1. Abrí el HTML original en el mismo navegador y con la misma URL o ruta de archivo donde anotaste las sesiones.
2. Entrá en **Configuración → Exportar copia JSON**. Este paso conserva los registros aunque el sitio nuevo tenga un dominio distinto.
3. Entrá al panel publicado y usá **Configuración → Restaurar copia**. Una copia v2 o v3 reemplaza los datos de banca del destino tras una confirmación. Una copia v1 se importa al archivo separado de GGPoker.
4. Verificá saldo, historial, fecha de los registros y sesión en curso. Conservá el JSON original como copia de respaldo.

La revisión de la banca aumenta con cada guardado. Si otro dispositivo guarda antes, usá **Actualizar banca** para recuperar la revisión vigente y luego repetí el cambio.
