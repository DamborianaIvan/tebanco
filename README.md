# Tebanco

Panel personal para registrar sesiones de Spin & Go de PokerStars, movimientos y bonos. Incluye un stake configurable desde USD 0,01, con USD 0,50 como valor inicial. Conserva la banca inicial de USD 20, el límite de pérdida configurable, el cronómetro de la sesión, el archivo histórico de GGPoker y las exportaciones JSON y CSV.

| Carpeta | Contenido |
| --- | --- |
| `backend/` | API REST con Node.js, Express, Mongoose y acceso personal protegido por contraseña. |
| `panel/` | Dashboard en React y Vite, con Motion para las transiciones y Recharts para las visualizaciones. |
| `shared/` | Validación del formato histórico y cálculos de banca compartidos. |
| `docs/` | Despliegue y migración de registros. |

## Desarrollo local

Usá Node.js 24, npm y una instancia MongoDB de desarrollo. Desde la raíz del repositorio:

```bash
npm ci
cp backend/.env.example backend/.env
cp panel/.env.example panel/.env
```

En `backend/.env`, completá `BANCA_PASSWORD` con una contraseña para el panel de entre 8 y 256 caracteres y `JWT_SECRET` con un secreto independiente de al menos 32 caracteres. Podés generar el secreto con `openssl rand -hex 32`. Verificá que `MONGODB_URI` apunte a MongoDB local o a una base de desarrollo de Atlas.

En dos terminales, desde la raíz:

```bash
npm run dev -w backend
npm run dev -w panel
```

Abrí [http://localhost:5173](http://localhost:5173) y entrá con `BANCA_PASSWORD`. La API responde en [http://localhost:5000/api/health](http://localhost:5000/api/health).

## Verificación

```bash
npm test
npm run build
```

Para incluir la integración con MongoDB, definí `TEST_MONGODB_URI` hacia una instancia descartable. La prueba crea una base con un nombre aleatorio. El workflow de GitHub Actions ejecuta esa prueba con MongoDB 8.

## Despliegue y migración

[Guía para publicar en Render, Vercel y MongoDB Atlas e importar los datos del navegador](docs/DESPLIEGUE.md).

## Diseño del panel

- El stake se cambia en Configuración. Cada sesión conserva el valor con el que se inició. Para una sesión anterior cargada a mano, podés indicar el stake que jugaste.
- El historial se pagina en bloques de 15 registros. Los indicadores se calculan sobre el historial completo.
- Los gráficos se cargan al entrar y ofrecen dos vistas, saldo de banca y resultado por sesión.
- El cronómetro de la sesión activa se actualiza en su propio componente. Las transiciones respetan la preferencia de movimiento reducido del dispositivo.
- Los respaldos del HTML siguen siendo compatibles. El formato v1 se archiva como GGPoker, v2 se actualiza y v3 conserva también el estado de la sesión en curso.
