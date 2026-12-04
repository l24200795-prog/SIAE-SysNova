document.addEventListener("DOMContentLoaded", async () => {
  const token = localStorage.getItem("siae_token");
  const alerta = document.getElementById("alertaError");

  const mostrarError = (msg) => {
    alerta.textContent = msg;
    alerta.classList.remove("hidden");
  };

  if (!token) {
    mostrarError("No se encontró tu token JWT (siae_token). Inicia sesión primero.");
    return;
  }

  try {
    const resp = await fetch(`/api/estudiante/mi-expediente${window.location.search}`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    const data = await resp.json();

    if (resp.status === 403) {
      mostrarError(`HTTP 403 Forbidden (Anti-IDOR): ${data.detail}`);
      document.getElementById("cuerpoHistorial").innerHTML = "";
      return;
    }

    if (!resp.ok) {
      mostrarError(data.detail || `Error HTTP ${resp.status}`);
      return;
    }

    document.getElementById("nombreAlumno").textContent = data.alumno.nombre_completo;
    document.getElementById("datosAlumno").textContent =
      `No. Control: ${data.alumno.numero_control} · ${data.alumno.carrera} · ${data.alumno.semestre}° Semestre`;
    document.getElementById("estatusAlumno").textContent = data.alumno.estatus_academico || "ACTIVO";

    document.getElementById("credAcreditados").textContent = data.tarjetas.acreditados;
    document.getElementById("credInscritos").textContent = data.tarjetas.inscritos;
    document.getElementById("credPendientes").textContent = data.tarjetas.pendientes;

    const tbody = document.getElementById("cuerpoHistorial");
    tbody.innerHTML = "";

    if (!data.talleres || data.talleres.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="py-6 text-center text-slate-400">Sin talleres registrados.</td></tr>`;
      return;
    }

    for (const t of data.talleres) {
      tbody.insertAdjacentHTML(
        "beforeend",
        `<tr>
          <td class="py-3 px-5 font-medium">${t.nombre_taller}</td>
          <td class="py-3 px-5">${t.categoria}</td>
          <td class="py-3 px-5">${t.periodo}</td>
          <td class="py-3 px-5 text-center font-semibold">${t.creditos}</td>
          <td class="py-3 px-5 text-center font-semibold">${t.estatus}</td>
        </tr>`
      );
    }
  } catch (err) {
    mostrarError(`Error de conexión: ${err.message}`);
  }

  document.getElementById("btnLogout").addEventListener("click", () => {
    localStorage.removeItem("siae_token");
    window.location.href = "/templates/login.html";
  });
});
