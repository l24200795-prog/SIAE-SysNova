const API_BASE = "http://127.0.0.1:8000/api/ventanilla/expediente";
const REGEX_CONTROL = /^\d{8}$/;

const formBusqueda = document.getElementById("formBusqueda");
const inputControl = document.getElementById("inputControl");
const btnBuscar = document.getElementById("btnBuscar");

const alertaValidacion = document.getElementById("alertaValidacion");
const textoValidacion = document.getElementById("textoValidacion");
const alertaNoEncontrado = document.getElementById("alertaNoEncontrado");
const ncBuscadoSpan = document.getElementById("ncBuscadoSpan");
const btnAltaExpediente = document.getElementById("btnAltaExpediente");
const panelExpediente = document.getElementById("panelExpediente");

const nombreAlumno = document.getElementById("nombreAlumno");
const carreraAlumno = document.getElementById("carreraAlumno");
const estatusAlumno = document.getElementById("estatusAlumno");
const ncAlumno = document.getElementById("ncAlumno");
const semestreAlumno = document.getElementById("semestreAlumno");
const correoAlumno = document.getElementById("correoAlumno");
const saldoCreditos = document.getElementById("saldoCreditos");
const barraProgreso = document.getElementById("barraProgreso");
const tiempoRespuesta = document.getElementById("tiempoRespuesta");
const totalTalleres = document.getElementById("totalTalleres");
const tablaTalleres = document.getElementById("tablaTalleres");

const btnAbrirDashboardEstudiante = document.getElementById("btnAbrirDashboardEstudiante");
const contenedorDashboardEstudiante = document.getElementById("contenedorDashboardEstudiante");

function ocultarEstados() {
  alertaValidacion?.classList.add("hidden");
  alertaNoEncontrado?.classList.add("hidden");
  panelExpediente?.classList.add("hidden");
}

function mostrarValidacion(mensaje) {
  if (textoValidacion && mensaje) {
    textoValidacion.textContent = mensaje;
  }
  alertaValidacion?.classList.remove("hidden");
  inputControl?.focus();
}

function obtenerClaseEstatus(estatus) {
  if (estatus === "ACREDITADO") {
    return "bg-emerald-100 text-emerald-800";
  }
  if (estatus === "CURSANDO") {
    return "bg-blue-100 text-blue-800";
  }
  return "bg-red-100 text-red-800";
}

function renderizarExpediente(data, segundos) {
  const { alumno, talleres = [], saldo_creditos = 0, creditos_requeridos = 5.0 } = data;

  if (nombreAlumno) nombreAlumno.textContent = alumno.nombre_completo ?? "—";
  if (carreraAlumno) carreraAlumno.textContent = alumno.carrera ?? "—";
  if (ncAlumno) ncAlumno.textContent = alumno.numero_control ?? "—";
  if (semestreAlumno) semestreAlumno.textContent = `${alumno.semestre ?? "—"}° Semestre`;
  if (correoAlumno) correoAlumno.textContent = alumno.correo_institucional ?? "—";
  if (estatusAlumno) estatusAlumno.textContent = alumno.estatus_academico ?? "ACTIVO";

  const saldo = Number(saldo_creditos || 0);
  const requerido = Number(creditos_requeridos || 5.0);

  if (saldoCreditos) saldoCreditos.textContent = saldo.toFixed(1);
  if (barraProgreso) {
    const porcentaje = Math.min(Math.max((saldo / requerido) * 100, 0), 100);
    barraProgreso.style.width = `${porcentaje}%`;
  }
  if (tiempoRespuesta) {
    tiempoRespuesta.textContent = `Tiempo de respuesta: ${segundos} s (Meta <= 2.0 s)`;
  }

  if (totalTalleres) {
    totalTalleres.textContent = `${talleres.length} registro(s)`;
  }

  if (tablaTalleres) {
    tablaTalleres.innerHTML = "";

    if (talleres.length === 0) {
      tablaTalleres.innerHTML = `
        <tr>
          <td colspan="5" class="px-6 py-6 text-center text-slate-400">
            El estudiante aún no tiene talleres registrados.
          </td>
        </tr>
      `;
    } else {
      talleres.forEach((taller) => {
        const badgeClass = obtenerClaseEstatus(taller.estatus);
        const fila = document.createElement("tr");
        fila.className = "hover:bg-slate-50";
        fila.innerHTML = `
          <td class="px-6 py-3.5 font-medium text-slate-900">${taller.nombre_taller}</td>
          <td class="px-6 py-3.5 text-slate-600">${taller.categoria}</td>
          <td class="px-6 py-3.5 font-mono text-slate-600">${taller.periodo}</td>
          <td class="px-6 py-3.5 font-semibold text-slate-800">${Number(taller.creditos).toFixed(1)}</td>
          <td class="px-6 py-3.5">
            <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold ${badgeClass}">
              ${taller.estatus}
            </span>
          </td>
        `;
        tablaTalleres.appendChild(fila);
      });
    }
  }

  panelExpediente?.classList.remove("hidden");
}

async function buscarExpediente(numeroControl) {
  ocultarEstados();

  const nc = String(numeroControl || "").trim();

  // FA-2: Validación en frontend antes de llamar al servidor
  if (!REGEX_CONTROL.test(nc)) {
    mostrarValidacion(
      "El Número de Control debe contener exactamente 8 dígitos numéricos (sin espacios ni letras)."
    );
    return;
  }

  if (btnBuscar) btnBuscar.disabled = true;
  const inicio = performance.now();

  try {
    const response = await fetch(`${API_BASE}/${encodeURIComponent(nc)}`);
    const segundos = ((performance.now() - inicio) / 1000).toFixed(3);

    // CA-003-2: Estudiante no localizado en BD
    if (response.status === 404) {
      if (ncBuscadoSpan) ncBuscadoSpan.textContent = nc;
      if (btnAltaExpediente) {
        btnAltaExpediente.href = `alta_expediente.html?numero_control=${encodeURIComponent(nc)}`;
      }
      alertaNoEncontrado?.classList.remove("hidden");
      return;
    }

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      throw new Error(errorBody.detail || `Error HTTP ${response.status}`);
    }

    const data = await response.json();
    renderizarExpediente(data, segundos);
  } catch (error) {
    mostrarValidacion(
      `No se pudo consultar el expediente (${error.message}). Verifica que el servidor FastAPI esté activo.`
    );
  } finally {
    if (btnBuscar) btnBuscar.disabled = false;
  }
}

formBusqueda?.addEventListener("submit", (event) => {
  event.preventDefault();
  buscarExpediente(inputControl?.value);
});

inputControl?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    buscarExpediente(inputControl.value);
  }
});

btnAbrirDashboardEstudiante?.addEventListener("click", () => {
  if (!contenedorDashboardEstudiante) return;

  const estaOculto = contenedorDashboardEstudiante.classList.contains("hidden");
  contenedorDashboardEstudiante.classList.toggle("hidden", !estaOculto);

  if (estaOculto && !contenedorDashboardEstudiante.dataset.cargado) {
    contenedorDashboardEstudiante.innerHTML = `
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <iframe
          src="/estudiante/dashboard"
          title="Dashboard de Autoconsulta de Créditos"
          class="w-full min-h-[720px] border-0"
        ></iframe>
      </div>
    `;
    contenedorDashboardEstudiante.dataset.cargado = "1";
  }
});