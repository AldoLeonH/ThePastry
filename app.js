// app.js

// --------- Constantes base ---------

const ESTADOS = [
  { id: "pendiente", label: "Pendiente" },
  { id: "masa", label: "Masa madre / Alimentar" },
  { id: "formado", label: "Formado / Segunda fermentación" },
  { id: "horneado", label: "Horneado / Entregado" }
];

const SUBTIPOS_DEFAULT = [
  { id: "ajo-finas-hierbas", nombre: "Ajo con finas hierbas", costo: 65 },
  { id: "semillas",          nombre: "Semillas",               costo: 65 },
  { id: "linaza",            nombre: "Linaza",                 costo: 65 },
  { id: "vino-arandanos",    nombre: "Vino tinto y arándanos", costo: 75 },
  { id: "arandano-nuez",     nombre: "Arándano y nuez",        costo: 75 },
  { id: "natural",           nombre: "Natural",                costo: 55 },
  { id: "personalizado",     nombre: "Personalizado",          costo: 0  }
];

// Estado en memoria (frontend)

let pedidos = [];
let costosSubtipos = {};
let draggedPedidoId = null;
let pedidosListenerInitialized = false;

// Detectar si es dispositivo táctil (iPad, cel, etc.)
const isTouchDevice =
  "ontouchstart" in window ||
  navigator.maxTouchPoints > 0 ||
  navigator.msMaxTouchPoints > 0;


// --------- Helpers de fecha ---------

function parseFecha(fechaStr) {
  if (!fechaStr) return null;
  const [y, m, d] = fechaStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function diffEnDiasDesdeHoy(fechaStr) {
  const fecha = parseFecha(fechaStr);
  if (!fecha) return 0;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const f = new Date(fecha);
  f.setHours(0, 0, 0, 0);
  const diffMs = f - hoy;
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

function getUrgenciaClase(dias) {
  if (dias < 0) return "urg-rojo";
  if (dias === 0) return "urg-naranja";
  if (dias <= 2) return "urg-amarillo";
  if (dias <= 5) return "urg-verde";
  return "urg-gris";
}

// --------- Helpers de subtipo / costos ---------

function inicializarCostosEnMemoria() {
  costosSubtipos = {};
  SUBTIPOS_DEFAULT.forEach(s => {
    costosSubtipos[s.id] = { nombre: s.nombre, costo: s.costo };
  });
}

function claveToNombreSubtipo(clave) {
  if (clave === "mixto") return "Pedidos mixtos";
  if (clave === "sin-subtipo") return "Sin subtipo";
  const info =
    costosSubtipos[clave] ||
    SUBTIPOS_DEFAULT.find(s => s.id === clave);
  return info ? info.nombre : clave;
}

function getSubtipoNombreDesdePedido(pedido) {
  if (pedido.tipoConjunto === "diferente") return "Mixto";
  const id = pedido.subtipo;
  if (!id) return "Sin subtipo";
  return claveToNombreSubtipo(id);
}

// --------- Tabs ---------

function setupTabs() {
  const tabButtons = document.querySelectorAll(".tab-btn");
  const panels = document.querySelectorAll(".panel");

  tabButtons.forEach(btn => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.tab;

      tabButtons.forEach(b => b.classList.remove("active"));
      panels.forEach(p => p.classList.remove("active"));

      btn.classList.add("active");
      const panel = document.getElementById(`panel-${tab}`);
      if (panel) panel.classList.add("active");
    });
  });
}

// --------- Lógica tipoConjunto (mismo/diferente) ---------

function setupTipoConjunto() {
  const radios = document.querySelectorAll('input[name="tipoConjunto"]');
  const bloqueMismo = document.getElementById("bloque-mismo-tipo");
  const bloqueDif = document.getElementById("bloque-diferentes-tipos");

  function actualizarVisibilidad() {
    const seleccionado = document.querySelector(
      'input[name="tipoConjunto"]:checked'
    );
    if (!seleccionado) return;
    if (seleccionado.value === "mismo") {
      bloqueMismo.style.display = "block";
      bloqueDif.style.display = "none";
    } else {
      bloqueMismo.style.display = "none";
      bloqueDif.style.display = "block";
    }
  }

  radios.forEach(r => r.addEventListener("change", actualizarVisibilidad));
  actualizarVisibilidad();
}

// --------- Formulario de pedidos ---------

function setupFormPedidos() {
  const form = document.getElementById("pedido-form");
  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const nombrePedido = document.getElementById("nombrePedido").value.trim();
    const telefono     = document.getElementById("telefono").value.trim();
    const fechaEntrega = document.getElementById("fechaEntrega").value;
    const numHogazas   = parseInt(document.getElementById("numHogazas").value, 10) || 0;
    const tipoMasa     = document.getElementById("tipoMasa").value;

    const tipoConjunto = document.querySelector(
      'input[name="tipoConjunto"]:checked'
    ).value;

    const subtipo       = document.getElementById("subtipo").value;
    const subtiposTexto = document.getElementById("subtiposTexto").value.trim();
    const notas         = document.getElementById("notas").value.trim();

    if (!nombrePedido || !telefono || !fechaEntrega || numHogazas <= 0) {
      alert("Por favor, completa todos los campos obligatorios.");
      return;
    }

    const pedido = {
      nombrePedido,
      telefono,
      fechaEntrega,          // YYYY-MM-DD
      numHogazas,
      tipoMasa,              // blanca / integral
      tipoConjunto,          // mismo / diferente
      subtipo: tipoConjunto === "mismo" ? subtipo : null,
      subtiposTexto: tipoConjunto === "diferente" ? subtiposTexto : "",
      notas,
      estado: "pendiente",
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    try {
      await db.collection("pedidos").add(pedido);
      // alert("Pedido guardado en Firebase ✅");

      form.reset();
      // Volver a dejar seleccionado "mismo tipo"
      document.querySelector('input[name="tipoConjunto"][value="mismo"]').checked = true;
      document.getElementById("bloque-mismo-tipo").style.display = "block";
      document.getElementById("bloque-diferentes-tipos").style.display = "none";

      await cargarPedidos();
    } catch (error) {
      console.error("Error al guardar pedido:", error);
      alert("No se pudo guardar el pedido. Revisa la consola.");
    }
  });
}

// --------- Costos ---------

async function setupCostos() {
  inicializarCostosEnMemoria();

  const tbody = document.getElementById("tabla-costos-body");
  if (!tbody) return;

  const docRef = db.collection("config").doc("costosHogazas");

  try {
    const snap = await docRef.get();
    if (snap.exists) {
      const data = snap.data();
      const guardados = (data && data.costos) || {};
      Object.keys(guardados).forEach(id => {
        if (!costosSubtipos[id]) {
          costosSubtipos[id] = { nombre: id, costo: 0 };
        }
        costosSubtipos[id].nombre = guardados[id].nombre || costosSubtipos[id].nombre;
        costosSubtipos[id].costo  = guardados[id].costo  ?? costosSubtipos[id].costo;
      });
    }
  } catch (error) {
    console.warn("No se pudieron cargar costos, se usan los default:", error);
  }

  // Render tabla
  tbody.innerHTML = "";
  Object.keys(costosSubtipos).forEach(id => {
    const info = costosSubtipos[id];
    const tr = document.createElement("tr");
    tr.dataset.subtipoId = id;
    tr.innerHTML = `
      <td>${info.nombre}</td>
      <td>
        <input
          type="number"
          min="0"
          step="0.01"
          value="${info.costo != null ? info.costo : 0}"
        />
      </td>
    `;
    tbody.appendChild(tr);
  });

  const btnGuardar = document.getElementById("btn-guardar-costos");
  if (btnGuardar) {
    btnGuardar.addEventListener("click", async () => {
      const filas = document.querySelectorAll("#tabla-costos-body tr");
      const nuevosCostos = {};

      filas.forEach(tr => {
        const id = tr.dataset.subtipoId;
        const input = tr.querySelector("input");
        const costo = parseFloat(input.value) || 0;
        const nombre = costosSubtipos[id].nombre;
        nuevosCostos[id] = { nombre, costo };
      });

      try {
        await docRef.set({ costos: nuevosCostos }, { merge: true });
        costosSubtipos = nuevosCostos;
        // alert("Costos guardados en Firebase ✅");
        renderStats(); // refrescar stats si dependen de costos
      } catch (error) {
        console.error("Error al guardar costos:", error);
        alert("No se pudieron guardar los costos.");
      }
    });
  }
}

// --------- Cargar pedidos desde Firestore ---------

async function cargarPedidos() {
  // Solo queremos crear el listener UNA vez
  if (pedidosListenerInitialized) return;
  pedidosListenerInitialized = true;

  db.collection("pedidos")
    .orderBy("fechaEntrega")
    .onSnapshot(
      (snap) => {
        pedidos = snap.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));

        // Cada vez que cambie algo en la BD, se repinta todo
        renderScrumBoard();
        renderStats();
      },
      (error) => {
        console.error("Error escuchando cambios en pedidos:", error);
      }
    );
}


// --------- Scrum Board ---------

function renderScrumBoard() {
  const board = document.getElementById("scrum-board");
  if (!board) return;

  board.innerHTML = "";

  const pedidosPorEstado = {};
  ESTADOS.forEach(e => { pedidosPorEstado[e.id] = []; });

  pedidos.forEach(p => {
    const estado = p.estado || "pendiente";
    if (!pedidosPorEstado[estado]) pedidosPorEstado[estado] = [];
    pedidosPorEstado[estado].push(p);
  });

  ESTADOS.forEach(col => {
    const colDiv = document.createElement("div");
    colDiv.className = "scrum-column";
    colDiv.dataset.estadoId = col.id;

    // Drag & drop SOLO en desktop (no touch)
    if (!isTouchDevice) {
      colDiv.addEventListener("dragover", (e) => {
        e.preventDefault(); // necesario para permitir drop
        colDiv.classList.add("scrum-column-over");
      });

      colDiv.addEventListener("dragleave", () => {
        colDiv.classList.remove("scrum-column-over");
      });

      colDiv.addEventListener("drop", async (e) => {
        e.preventDefault();
        colDiv.classList.remove("scrum-column-over");
        if (!draggedPedidoId) return;

        const nuevoEstado = col.id;

        try {
          await db.collection("pedidos").doc(draggedPedidoId).update({
            estado: nuevoEstado
          });

          const pedido = pedidos.find(p => p.id === draggedPedidoId);
          if (pedido) pedido.estado = nuevoEstado;

          draggedPedidoId = null;
          // onSnapshot se encarga de refrescar, pero por si acaso:
          renderScrumBoard();
          renderStats();
        } catch (error) {
          console.error("Error al mover ticket:", error);
          alert("No se pudo cambiar el estado del pedido.");
        }
      });
    }

    const count = (pedidosPorEstado[col.id] || []).length;

    const header = document.createElement("div");
    header.className = "scrum-column-header";
    header.innerHTML = `
      <div class="scrum-column-title">${col.label}</div>
      <div class="scrum-count">${count}</div>
    `;
    colDiv.appendChild(header);

    (pedidosPorEstado[col.id] || []).forEach(p => {
      const ticket = document.createElement("div");
      ticket.className = "ticket";

      const dias = diffEnDiasDesdeHoy(p.fechaEntrega);
      const urgenciaClase = getUrgenciaClase(dias);
      const badgeTexto =
        dias < 0 ? `Vencido hace ${Math.abs(dias)} d` :
        dias === 0 ? "Entrega hoy" :
        `En ${dias} d`;

      const subtipoNombre = getSubtipoNombreDesdePedido(p);

      // --- Comportamiento distinto según dispositivo ---

      if (!isTouchDevice) {
        // 🖥 Desktop: drag & drop

        ticket.draggable = true;
        ticket.dataset.pedidoId = p.id;

        ticket.addEventListener("dragstart", (e) => {
          draggedPedidoId = p.id;
          e.dataTransfer.effectAllowed = "move";
        });

        ticket.addEventListener("dragend", () => {
          draggedPedidoId = null;
        });
      }

      ticket.innerHTML = `
        <div class="ticket-header">
          <div class="ticket-title">${p.nombrePedido}</div>
          <span class="badge-urgencia ${urgenciaClase}">
            ${badgeTexto}
          </span>
        </div>
        <div class="ticket-meta">
          Entrega ${p.fechaEntrega} · ${p.numHogazas || 0} hogazas · ${subtipoNombre}
        </div>
      `;

      const footer = document.createElement("div");
      footer.className = "ticket-footer";

      const telefonoSpan = document.createElement("div");
      telefonoSpan.className = "small-muted";
      telefonoSpan.textContent = p.telefono || "";

      footer.appendChild(telefonoSpan);

      if (!isTouchDevice) {
        // 🖥 Desktop: texto de ayuda para arrastrar
        const hint = document.createElement("div");
        hint.className = "small-muted";
        hint.textContent = "Arrastra a otra columna para cambiar el estado";
        footer.appendChild(hint);
      } else {
        // 📱 Móvil / iPad: selector rápido de estado
        const select = document.createElement("select");
        select.className = "status-select";

        ESTADOS.forEach(e => {
          const opt = document.createElement("option");
          opt.value = e.id;
          opt.textContent = e.label;
          if (e.id === (p.estado || "pendiente")) opt.selected = true;
          select.appendChild(opt);
        });

        select.addEventListener("change", async (ev) => {
          const nuevoEstado = ev.target.value;
          try {
            await db.collection("pedidos").doc(p.id).update({ estado: nuevoEstado });
            p.estado = nuevoEstado;
            // onSnapshot actualizará igual, pero reforzamos
            renderScrumBoard();
            renderStats();
          } catch (error) {
            console.error("Error al actualizar estado (móvil):", error);
            alert("No se pudo actualizar el estado.");
            ev.target.value = p.estado || "pendiente";
          }
        });

        footer.appendChild(select);
      }

      ticket.appendChild(footer);
      colDiv.appendChild(ticket);
    });

    board.appendChild(colDiv);
  });
}


// --------- Stats & Historial ---------

function renderStats() {
  const totalEl         = document.getElementById("stat-total-hogazas");
  const masPedidoEl     = document.getElementById("stat-mas-pedido");
  const masPedidoDetEl  = document.getElementById("stat-mas-pedido-detalle");
  const resumenEl       = document.getElementById("stat-resumen-subtipos");

  if (!totalEl) return;

  let total = 0;
  const conteoPorSubtipo = {};

  pedidos.forEach(p => {
    const n = Number(p.numHogazas) || 0;
    total += n;

    const clave =
      p.tipoConjunto === "diferente"
        ? "mixto"
        : (p.subtipo || "sin-subtipo");

    if (!conteoPorSubtipo[clave]) conteoPorSubtipo[clave] = 0;
    conteoPorSubtipo[clave] += n;
  });

  totalEl.textContent = total;

  if (total === 0) {
    if (masPedidoEl) masPedidoEl.textContent = "—";
    if (masPedidoDetEl) masPedidoDetEl.textContent = "";
    if (resumenEl) resumenEl.textContent = "Aún no hay pedidos.";
  } else {
    let maxClave = null;
    let maxValor = 0;
    Object.keys(conteoPorSubtipo).forEach(clave => {
      if (conteoPorSubtipo[clave] > maxValor) {
        maxValor = conteoPorSubtipo[clave];
        maxClave = clave;
      }
    });

    const nombreMas = claveToNombreSubtipo(maxClave);

    if (masPedidoEl) masPedidoEl.textContent = nombreMas;
    if (masPedidoDetEl) {
      masPedidoDetEl.textContent = `${maxValor} hogazas registradas`;
    }

    if (resumenEl) {
      resumenEl.innerHTML = "";
      Object.keys(conteoPorSubtipo).forEach(clave => {
        const div = document.createElement("div");
        div.className = "pill";
        div.textContent = `${claveToNombreSubtipo(clave)} · ${conteoPorSubtipo[clave]}`;
        resumenEl.appendChild(div);
      });
    }
  }

  renderListasFechas();
}

function renderListasFechas() {
  const ulHoy  = document.getElementById("lista-empezar-hoy");
  const ulProx = document.getElementById("lista-proximos");
  if (!ulHoy || !ulProx) return;

  ulHoy.innerHTML  = "";
  ulProx.innerHTML = "";

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  const limiteProximos = new Date(hoy.getTime() + 5 * 24 * 60 * 60 * 1000);

  pedidos.forEach(p => {
    const fEnt = parseFecha(p.fechaEntrega);
    if (!fEnt) return;

    const inicio = new Date(fEnt.getTime() - 24 * 60 * 60 * 1000);
    inicio.setHours(0, 0, 0, 0);

    const texto = `${p.fechaEntrega} · ${p.nombrePedido} · ${p.numHogazas || 0} hogazas (${getSubtipoNombreDesdePedido(p)})`;

    if (inicio.getTime() === hoy.getTime()) {
      const li = document.createElement("li");
      li.textContent = texto;
      ulHoy.appendChild(li);
    }

    if (fEnt >= hoy && fEnt <= limiteProximos) {
      const li2 = document.createElement("li");
      li2.textContent = texto;
      ulProx.appendChild(li2);
    }
  });

  if (!ulHoy.children.length) {
    const li = document.createElement("li");
    li.textContent = "Hoy no hay nada nuevo que empezar.";
    ulHoy.appendChild(li);
  }

  if (!ulProx.children.length) {
    const li = document.createElement("li");
    li.textContent = "Sin pedidos próximos en los próximos días.";
    ulProx.appendChild(li);
  }
}
async function limpiarEntregados() {
  try {
    const snap = await db.collection("pedidos")
      .where("estado", "==", "horneado")
      .get();

    console.log("Pedidos con estado 'horneado' encontrados:", snap.size);

    // if (snap.empty) {
    //   alert("No hay pedidos en 'Horneado / Entregado' para borrar.");
    //   return;
    // }

    // if (!confirm(`Vas a borrar ${snap.size} pedido(s) entregado(s). ¿Seguro?`)) {
    //   return;
    // }

    // Borrar UNO POR UNO con await directo
    for (const doc of snap.docs) {
      console.log("Borrando pedido id:", doc.id);
      await db.collection("pedidos").doc(doc.id).delete();
    }

    // alert("Pedidos entregados eliminados correctamente.");

    // El onSnapshot se encargará de actualizar la vista automáticamente
  } catch (error) {
    console.error("Error al limpiar entregados:", error);
    alert("No se pudieron borrar los entregados. Revisa la consola.");
  }
}




// --------- Init ---------

document.addEventListener("DOMContentLoaded", async () => {
  setupTabs();
  setupTipoConjunto();
  setupFormPedidos();
  await setupCostos();
  await cargarPedidos();

  const btnLimpiar = document.getElementById("btn-limpiar-entregados");
  if (btnLimpiar) {
    btnLimpiar.addEventListener("click", limpiarEntregados);
  }
});

