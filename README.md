# Registro de trabajos → Notion (v2)

Login con Google + lista de usuarios autorizados en una BD de Notion.

## Estructura
```
src/
  server.js            arranca el servidor
  app.js               configura Express y monta rutas
  config/env.js        valida variables de entorno
  config/fields.js     mapeo de campos (trabajos) y de usuarios
  notion/              client, mappers, jobs, users
  auth/                google.js (verifica token), session.js (cookie firmada)
  middleware/          auth.js, errors.js
  routes/              auth.js, jobs.js
public/                index.html, css/, js/ (módulos)
scripts/propiedades.js lista propiedades reales de tus BD
```

## 1. BD de usuarios autorizados (Notion)
Creá una BD nueva con estas propiedades (nombres exactos, o ajustá `USERS` en `src/config/fields.js`):
- **Nombre** (título)
- **Email** (tipo Email), en minúsculas
- **Activo** (casilla)

Cargá primero **tu propio email** con Activo tildado, o quedarás afuera.
Luego conectá la integración a esta BD (menú "..." > Conexiones) y copiá su ID.

## 2. Google (credenciales)
1. En https://console.cloud.google.com creá un proyecto.
2. Configurá la pantalla de consentimiento (tipo Externo). Con los permisos básicos
   (email y perfil) no necesitás verificación; si la dejás en modo "Testing" solo
   entran los usuarios de prueba que agregues ahí, así que conviene publicarla:
   el control real de acceso lo hace tu BD de Notion.
3. Credenciales > Crear credenciales > **ID de cliente de OAuth** > Aplicación web.
4. En **Orígenes autorizados de JavaScript** agregá:
   - `http://localhost:3000`
   - `https://TU-APP.onrender.com`
   (No hace falta URI de redirección.)
5. Copiá el **Client ID**. No necesitás el client secret.

## 3. Variables (.env en local, panel en Render)
Copiá `.env.example` a `.env` y completá todo. Para `SESSION_SECRET`:
```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
`APP_PASSWORD` ya no se usa: podés borrarla.

## 4. Correr
```
npm install
npm run props    # verifica nombres y tipos de ambas BD
npm run dev      # http://localhost:3000
```

## 5. Render
- Build Command: `npm install`  |  Start Command: `npm start`
- Cargá las 5 variables del `.env` (sin PORT).
- Agregá la URL de Render como origen autorizado en Google.

## Cómo se controla el acceso
- Google confirma quién es la persona (email verificado).
- La BD de Notion decide si puede entrar. La lista se relee cada ~60 s: dar de baja
  a alguien (destildar Activo o borrar la fila) corta su acceso en ese plazo,
  aunque tenga la sesión abierta.
- La sesión es una cookie firmada y HttpOnly que dura 7 días.

## Registrar quién cargó cada trabajo
En `src/config/fields.js`, reemplazá `CREATED_BY = null` por
`{ notion: 'CARGADO POR', type: 'rich_text' }` (creá antes esa propiedad en Notion).

## Pruebas
```
npm test
```
Corre todas las pruebas de la carpeta `tests/` en unos segundos. No usan tu Notion real
(se simula) ni necesitan tu `.env`, y Render las ignora (solo ejecuta `npm start`).

- `mappers`, `session`, `users`: conversión de datos, sesión firmada y lista de autorizados.
- `jobs`: crear, editar, listar, clientes y reglas de validación.
- `api`: acceso a la API (sin sesión, sesión alterada, usuario dado de baja...).
- `frontend`: que los archivos de `public/js` se importen bien entre sí y que las tarjetas se dibujen bien.

Las pruebas leen tu `src/config/fields.js`: si le sacás un campo, las pruebas de ese campo se
saltean solas. Si cambiás una regla a propósito, actualizá la prueba correspondiente.
