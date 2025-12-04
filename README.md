# Panel de masas madre · Saint Latte

Proyecto listo para:

- Frontend en **GitHub Pages** (panel tipo scrum + costos + stats).
- Backend en **Google Sheets + Apps Script** (base de datos y recordatorios por WhatsApp).

Solo necesitas cambiar **una línea** en todo el frontend:

```js
// archivo: config.js
const WEB_APP_URL = "https://script.google.com/macros/s/TU_WEB_APP_AQUI/exec";
```

Pon ahí la URL de tu Web App de Apps Script y listo.

---

## 1. Preparar Google Sheets

1. Crea una hoja de cálculo de Google llamada, por ejemplo, `Masas Madre`.
2. En la primera hoja, cámbiale el nombre a **Pedidos**.
3. En la fila 1 pega exactamente estos encabezados:

   | A           | B       | C            | D           | E          | F            | G           | H         | I            | J    |
   |------------|---------|--------------|-------------|------------|--------------|-------------|-----------|--------------|------|
   | ID         | Nombre  | Telefono     | FechaEntrega| NumHogazas | TipoMasa     | TipoConjunto| Subtipo   | SubtiposTexto| Notas|
   | Estado     |         |              |             |            |              |             |           |              |      |

   Es decir, columna A = `ID`, B = `Nombre`, ..., J = `Notas`, K = `Estado`.

4. Guarda la hoja. No necesitas copiar el ID en el código porque el script estará **vinculado** a esta hoja.

---

## 2. Apps Script backend

1. En tu Google Sheet ve a: **Extensiones → Apps Script**.
2. Borra cualquier código que haya.
3. Copia el contenido de `apps_script/Code.gs` (de este proyecto) y pégalo en el editor.
4. Arriba en **Configuración del proyecto**, pon la zona horaria:  
   `America/Mexico_City`.
5. En la parte superior de `Code.gs` rellena:

   ```js
   const WHATSAPP_TOKEN = 'TU_ACCESS_TOKEN_DE_META';
   const PHONE_NUMBER_ID = 'TU_PHONE_NUMBER_ID';
   const DESTINOS = [
     '5214645796026',
     '5214561862343'
   ];
   ```

   - `WHATSAPP_TOKEN`: token de acceso de WhatsApp Cloud API.
   - `PHONE_NUMBER_ID`: ID del número de negocio de WhatsApp.

   (Si aún no tienes esto, el panel funcionará igual, solo que sin enviar WhatsApp.)

---

## 3. Publicar la Web App de Apps Script

1. En Apps Script, clic en **Deploy → New deployment**.
2. Tipo: **Web app**.
3. Descripción: `API Panel Masas Madre`.
4. **Execute as**: `Me`.
5. **Who has access**: `Anyone`.
6. Da clic en **Deploy**.
7. Copia la URL que aparece (algo como `https://script.google.com/macros/s/XXXXX/exec`).

---

## 4. Conectar el frontend (GitHub Pages)

1. En este proyecto, abre el archivo `config.js`.
2. Sustituye la línea:

   ```js
   const WEB_APP_URL = "https://script.google.com/macros/s/TU_WEB_APP_AQUI/exec";
   ```

   por la URL de tu Web App de Apps Script.

   > Esa es la **única línea** que tienes que cambiar en todo el frontend.

3. Crea un repositorio en GitHub, por ejemplo: `saintlatte-masas-madre`.
4. Sube estos archivos a la raíz del repo:

   - `index.html`
   - `config.js`
   - `app.js`

   La carpeta `apps_script/` y este `README.md` son solo de referencia (no son necesarios para que la página funcione).

5. En GitHub, ve a **Settings → Pages**:
   - Source: `Deploy from a branch`.
   - Branch: `main` (o `master`), carpeta `/ (root)`.

6. Espera unos segundos y GitHub te dará un enlace del estilo:

   `https://tuusuario.github.io/saintlatte-masas-madre/`

   Abre ese enlace desde tu iPad y deberías ver el panel funcionando.

---

## 5. Cómo funciona el flujo

- Cuando registras un pedido en el formulario:
  - El frontend hace un `POST` a `WEB_APP_URL` con `action=crearPedido`.
  - Apps Script escribe una nueva fila en la hoja `Pedidos`.
- Cuando abres el tablero de Progreso (Scrum) o de Stats:
  - El frontend hace un `GET` a `WEB_APP_URL?action=listPedidos`.
  - Apps Script lee todas las filas de la hoja y las devuelve como JSON.
- Desde ahí:
  - El tablero pinta los pedidos en las columnas (Nuevo / En proceso / Listo / Entregado).
  - Los stats calculan:
    - Total de hogazas.
    - Subtipo más pedido.
    - Qué hogazas debes empezar hoy.

---

## 6. Recordatorio diario por WhatsApp (7:30 am CDMX)

En Apps Script ya está el código:

- `obtenerPedidosParaHoy()`
- `construirMensajeRecordatorio(pedidos)`
- `enviarWhatsappTexto(to, text)`
- `enviarRecordatorioMasasHoy()`

Para que el recordatorio se mande solo:

1. En Apps Script ve al menú de **Triggers / Desencadenadores**.
2. Añade un nuevo desencadenador:
   - Función: `enviarRecordatorioMasasHoy`
   - Evento: **Time-driven**
   - Tipo: `Day timer`
   - Hora aproximada: 7–8 am (hora de CDMX).
3. Guarda.

Cada mañana, alrededor de las 7:30, Apps Script:

1. Busca en la hoja `Pedidos` aquellas filas cuya **fecha de inicio** (fecha de entrega – 1 día) sea **hoy**.
2. Construye un resumen con:
   - Cliente
   - Número de hogazas
   - Masa
   - Subtipo / mix
   - Fecha de entrega
   - Notas
3. Envía ese resumen por WhatsApp a los números listados en `DESTINOS`.

---

## 7. Notas finales

- Si abres el panel y no ves pedidos, revisa:
  - Que la hoja se llame **Pedidos**.
  - Que los encabezados sean exactamente: `ID, Nombre, Telefono, FechaEntrega, NumHogazas, TipoMasa, TipoConjunto, Subtipo, SubtiposTexto, Notas, Estado`.
  - Que la Web App esté desplegada con acceso `Anyone`.
  - Que `WEB_APP_URL` sea exactamente la URL de despliegue (termina en `/exec`).

- Si el cambio de estado en el tablero no se refleja:
  - Revisa que la columna `ID` tenga valor único en cada fila (el script lo genera solo).
  - Revisa los permisos de la Web App.

Con esto ya tienes:

- Panel visual bonito y responsive para tu iPad.
- Base de datos en Google Sheets.
- Recordatorios diarios por WhatsApp conectados a tus pedidos reales.