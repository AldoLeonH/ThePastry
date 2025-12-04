/**
 * Panel de masas madre – Backend en Google Apps Script
 * - Guarda pedidos en la hoja "Pedidos"
 * - Expone API para el front en GitHub Pages
 * - Envia recordatorio diario por WhatsApp (Cloud API)
 */

const HOJA_PEDIDOS = 'Pedidos';

// WhatsApp Cloud API config (reemplaza con tus datos reales)
const WHATSAPP_TOKEN = 'TU_ACCESS_TOKEN_DE_META';
const PHONE_NUMBER_ID = 'TU_PHONE_NUMBER_ID';
const DESTINOS = [
  '5214645796026', // 464 579 6026
  '5214561862343'  // 456 186 2343
];

/**
 * Web API entrypoint GET
 * ?action=listPedidos
 */
function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || '';
  if (action === 'listPedidos') {
    return apiListPedidos_();
  }

  const out = { ok: false, error: 'Acción GET no soportada' };
  return ContentService.createTextOutput(JSON.stringify(out))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Web API entrypoint POST
 * body: { action: 'crearPedido'|'actualizarEstado', data: {...} }
 */
function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    const outErr = { ok: false, error: 'JSON inválido en POST' };
    return ContentService.createTextOutput(JSON.stringify(outErr))
      .setMimeType(ContentService.MimeType.JSON);
  }

  const action = body.action;
  const data = body.data || {};

  try {
    if (action === 'crearPedido') {
      apiCrearPedido_(data);
      return ContentService.createTextOutput(JSON.stringify({ ok: true }))
        .setMimeType(ContentService.MimeType.JSON);
    } else if (action === 'actualizarEstado') {
      apiActualizarEstado_(data.id, data.estado);
      return ContentService.createTextOutput(JSON.stringify({ ok: true }))
        .setMimeType(ContentService.MimeType.JSON);
    } else {
      const out = { ok: false, error: 'Acción POST no soportada' };
      return ContentService.createTextOutput(JSON.stringify(out))
        .setMimeType(ContentService.MimeType.JSON);
    }
  } catch (err2) {
    const out = { ok: false, error: String(err2) };
    return ContentService.createTextOutput(JSON.stringify(out))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Devuelve todos los pedidos como JSON.
 */
function apiListPedidos_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(HOJA_PEDIDOS);
  if (!sh) throw new Error('No existe la hoja "Pedidos"');

  const data = sh.getDataRange().getValues();
  if (data.length < 2) {
    const outEmpty = { ok: true, pedidos: [] };
    return ContentService.createTextOutput(JSON.stringify(outEmpty))
      .setMimeType(ContentService.MimeType.JSON);
  }

  const headers = data[0];
  const rows = data.slice(1);
  const pedidos = [];

  rows.forEach((row) => {
    const empty = row.join('').trim() === '';
    if (empty) return;

    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = row[i];
    });
    pedidos.push(obj);
  });

  const out = { ok: true, pedidos: pedidos };
  return ContentService.createTextOutput(JSON.stringify(out))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Crea un nuevo pedido en la hoja.
 * data: {Nombre, Telefono, FechaEntrega, NumHogazas, TipoMasa, TipoConjunto, Subtipo, SubtiposTexto, Notas}
 */
function apiCrearPedido_(data) {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(HOJA_PEDIDOS);
  if (!sh) throw new Error('No existe la hoja "Pedidos"');

  const headers = sh.getDataRange().getValues()[0];
  const idx = function(name) { return headers.indexOf(name); };

  const row = new Array(headers.length).fill('');
  const id = 'ped_' + new Date().getTime();

  row[idx('ID')] = id;
  row[idx('Nombre')] = data.Nombre || '';
  row[idx('Telefono')] = data.Telefono || '';
  row[idx('FechaEntrega')] = data.FechaEntrega || '';
  row[idx('NumHogazas')] = data.NumHogazas || 0;
  row[idx('TipoMasa')] = data.TipoMasa || '';
  row[idx('TipoConjunto')] = data.TipoConjunto || '';
  row[idx('Subtipo')] = data.Subtipo || '';
  row[idx('SubtiposTexto')] = data.SubtiposTexto || '';
  row[idx('Notas')] = data.Notas || '';
  row[idx('Estado')] = 'nuevo';

  sh.appendRow(row);
}

/**
 * Actualiza el estado de un pedido identificado por ID.
 */
function apiActualizarEstado_(id, nuevoEstado) {
  if (!id) throw new Error('Falta ID');
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(HOJA_PEDIDOS);
  if (!sh) throw new Error('No existe la hoja "Pedidos"');

  const data = sh.getDataRange().getValues();
  const headers = data[0];
  const rows = data.slice(1);
  const idx = function(name) { return headers.indexOf(name); };

  const colId = idx('ID');
  const colEstado = idx('Estado');

  for (var i = 0; i < rows.length; i++) {
    if (rows[i][colId] == id) {
      sh.getRange(i + 2, colEstado + 1).setValue(nuevoEstado);
      return;
    }
  }
  throw new Error('No se encontró el pedido con ID ' + id);
}

/**
 * Devuelve los pedidos cuya producción debe iniciar HOY.
 * Regla: iniciar 1 día antes de la fecha de entrega.
 */
function obtenerPedidosParaHoy() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(HOJA_PEDIDOS);
  const data = sh.getDataRange().getValues();
  if (data.length < 2) return [];

  const headers = data[0];
  const rows = data.slice(1);
  const idx = function(name) { return headers.indexOf(name); };

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  var pedidosHoy = [];

  rows.forEach(function(row) {
    if (!row[idx('FechaEntrega')]) return;

    var fechaEntrega = new Date(row[idx('FechaEntrega')]);
    fechaEntrega.setHours(0, 0, 0, 0);

    var fechaInicio = new Date(fechaEntrega);
    fechaInicio.setDate(fechaInicio.getDate() - 1);

    var iso = function(d) {
      return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
    };

    if (iso(fechaInicio) === iso(hoy)) {
      pedidosHoy.push({
        id: row[idx('ID')],
        nombre: row[idx('Nombre')],
        telefono: row[idx('Telefono')],
        fechaEntrega: iso(fechaEntrega),
        numHogazas: row[idx('NumHogazas')],
        tipoMasa: row[idx('TipoMasa')],
        tipoConjunto: row[idx('TipoConjunto')],
        subtipo: row[idx('Subtipo')],
        subtiposTexto: row[idx('SubtiposTexto')],
        notas: row[idx('Notas')],
        estado: row[idx('Estado')]
      });
    }
  });

  return pedidosHoy;
}

/**
 * Construye el mensaje de WhatsApp con los pedidos de hoy.
 */
function construirMensajeRecordatorio(pedidos) {
  if (!pedidos.length) {
    return 'Hoy no tienes masas nuevas que empezar 🥖';
  }

  var msg = '⏰ Recordatorio Saint Latte – masas madre\n';
  msg += 'Hoy debes comenzar estas hogazas (se entregan mañana o en la fecha indicada):\n\n';

  pedidos.forEach(function(p, i) {
    var partes = [
      '#' + (i + 1),
      'Cliente: ' + p.nombre,
      'Hogazas: ' + p.numHogazas,
      'Masa: ' + p.tipoMasa
    ];
    if (p.tipoConjunto === 'mismo' && p.subtipo) {
      partes.push('Tipo: ' + p.subtipo);
    } else if (p.tipoConjunto === 'diferente' && p.subtiposTexto) {
      partes.push('Mix: ' + p.subtiposTexto);
    }
    partes.push('Entrega: ' + p.fechaEntrega);
    if (p.notas) partes.push('Notas: ' + p.notas);

    msg += partes.join(' · ') + '\n';
  });

  msg += '\nBuen día y buenas fermentaciones 😈';
  return msg;
}

/**
 * Envia un texto por WhatsApp Cloud API a un número.
 */
function enviarWhatsappTexto(to, text) {
  var url = 'https://graph.facebook.com/v20.0/' + PHONE_NUMBER_ID + '/messages';

  var payload = {
    messaging_product: 'whatsapp',
    to: to,
    type: 'text',
    text: { body: text }
  };

  var options = {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + WHATSAPP_TOKEN
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  var res = UrlFetchApp.fetch(url, options);
  Logger.log(res.getResponseCode());
  Logger.log(res.getContentText());
}

/**
 * Función programada (trigger) que se ejecuta cada día.
 * - Busca pedidos a comenzar hoy
 * - Construye mensaje
 * - Lo envia a los dos números configurados
 */
function enviarRecordatorioMasasHoy() {
  var pedidos = obtenerPedidosParaHoy();
  var mensaje = construirMensajeRecordatorio(pedidos);
  DESTINOS.forEach(function(num) {
    enviarWhatsappTexto(num, mensaje);
  });
}
