
const form = document.getElementById('form-estudiante');
const alertaGlobal = document.getElementById('alerta-global');

document.addEventListener('DOMContentLoaded', cargarEstudiantes);

function mostrarAlerta(mensaje, tipo) {
    alertaGlobal.textContent = mensaje;
    alertaGlobal.className = `alerta alerta-${tipo}`;
    alertaGlobal.style.display = 'block';

    setTimeout(() => {
        alertaGlobal.style.display = 'none';
    }, 5000);
}

// ==========================================
// VALIDACIÓN DEL FORMULARIO
// ==========================================

function validarFormulario() {
    let esValido = true;

    const camposObligatorios = [
        'numero_control',
        'nombre',
        'carrera',
        'correo_institucional'
    ];

    camposObligatorios.forEach(id => {
        const input = document.getElementById(id);
        const errorSpan = document.getElementById(`error-${id}`);

        if (!input.value.trim()) {
            input.classList.add('input-error');
            errorSpan.style.display = 'block';
            esValido = false;
        } else {
            input.classList.remove('input-error');
            errorSpan.style.display = 'none';
        }
    });

    return esValido;
}

// Limpiar errores mientras se escribe
[
    'numero_control',
    'nombre',
    'carrera',
    'correo_institucional'
].forEach(id => {
    document.getElementById(id).addEventListener('input', function () {
        if (this.value.trim()) {
            this.classList.remove('input-error');
            document.getElementById(`error-${id}`).style.display = 'none';
        }
    });
});


// ==========================================
// ALTA Y EDICIÓN
// ==========================================

form.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (!validarFormulario()) {
        mostrarAlerta(
            'Por favor, complete todos los campos obligatorios marcados en rojo.',
            'error'
        );
        return;
    }

    const esEdicion =
        document.getElementById('modo-edicion').value === 'true';

    const numeroControl =
        document.getElementById('numero_control').value.trim();

    const payload = {
        nombre: document.getElementById('nombre').value.trim(),
        carrera: document.getElementById('carrera').value.trim(),
        correo_institucional:
            document.getElementById('correo_institucional').value.trim()
    };

    // En alta se agregan los datos que no se modifican durante edición.
    if (!esEdicion) {
        const creditos = Number(
            document.getElementById('creditos_acumulados').value
        );

        if (!Number.isInteger(creditos) || creditos < 0) {
            mostrarAlerta(
                'Los créditos deben ser un número entero igual o mayor que cero.',
                'error'
            );
            return;
        }

        payload.numero_control = numeroControl;
        payload.creditos_acumulados = creditos;
    }

    const url = esEdicion
        ? `/api/estudiantes/${encodeURIComponent(numeroControl)}`
        : '/api/estudiantes';

    const method = esEdicion ? 'PUT' : 'POST';

    try {
        const response = await fetch(url, {
            method,
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!response.ok) {
            mostrarAlerta(
                data.error || 'No fue posible guardar el expediente.',
                'error'
            );

            if (response.status === 409) {
                document.getElementById('numero_control')
                    .classList.add('input-error');
            }

            return;
        }

        mostrarAlerta(data.mensaje, 'exito');

        resetearFormulario();
        await cargarEstudiantes();

    } catch (error) {
        console.error('Error al guardar:', error);
        mostrarAlerta('Error de conexión con el servidor.', 'error');
    }
});


// ==========================================
// CONSULTAR Y MOSTRAR ESTUDIANTES
// ==========================================

async function cargarEstudiantes() {
    try {
        const response = await fetch('/api/estudiantes');
        const estudiantes = await response.json();

        const tbody = document.getElementById('tabla-estudiantes');
        tbody.innerHTML = '';

        if (!response.ok) {
            mostrarAlerta(
                estudiantes.error || 'Error al cargar los datos.',
                'error'
            );
            return;
        }

        estudiantes.forEach(est => {
            const tr = document.createElement('tr');

            if (!est.activo) {
                tr.classList.add('fila-inactiva');
            }

            // Número de control
            const tdControl = document.createElement('td');
            const strong = document.createElement('strong');
            strong.textContent = est.numero_control;
            tdControl.appendChild(strong);

            // Datos del estudiante
            const tdNombre = document.createElement('td');
            tdNombre.textContent = est.nombre;

            const tdCarrera = document.createElement('td');
            tdCarrera.textContent = est.carrera;

            const tdCorreo = document.createElement('td');
            tdCorreo.textContent = est.correo_institucional;

            const tdCreditos = document.createElement('td');
            tdCreditos.textContent = est.creditos_acumulados;

            // Estado
            const tdEstado = document.createElement('td');
            const badge = document.createElement('span');

            badge.className = est.activo
                ? 'badge badge-activo'
                : 'badge badge-baja';

            badge.textContent = est.activo
                ? 'Activo'
                : 'Baja Lógica';

            tdEstado.appendChild(badge);

            // Acciones
            const tdAcciones = document.createElement('td');

            const btnEditar = document.createElement('button');
            btnEditar.type = 'button';
            btnEditar.className = 'btn-edit';
            btnEditar.textContent = 'Editar';

            btnEditar.addEventListener('click', () => {
                prepararEdicion(est);
            });

            const btnEstado = document.createElement('button');

            btnEstado.type = 'button';
            btnEstado.className = est.activo
                ? 'btn-baja'
                : 'btn-reactivar';

            btnEstado.textContent = est.activo
                ? 'Baja Lógica'
                : 'Reactivar';

            btnEstado.addEventListener('click', () => {
                aplicarBajaLogica(est.numero_control, !est.activo);
            });

            tdAcciones.append(btnEditar, btnEstado);

            tr.append(
                tdControl,
                tdNombre,
                tdCarrera,
                tdCorreo,
                tdCreditos,
                tdEstado,
                tdAcciones
            );

            tbody.appendChild(tr);
        });

    } catch (error) {
        console.error('Error al consultar estudiantes:', error);
        mostrarAlerta('No se pudo conectar con el servidor.', 'error');
    }
}


// ==========================================
// PREPARAR EDICIÓN
// ==========================================

function prepararEdicion(estudiante) {
    document.getElementById('modo-edicion').value = 'true';

    document.getElementById('form-titulo').textContent =
        `Editando Expediente: ${estudiante.numero_control}`;

    const inputControl = document.getElementById('numero_control');

    inputControl.value = estudiante.numero_control;
    inputControl.disabled = true;

    document.getElementById('nombre').value = estudiante.nombre;
    document.getElementById('carrera').value = estudiante.carrera;

    document.getElementById('correo_institucional').value =
        estudiante.correo_institucional;

    document.getElementById('grupo-creditos').style.display = 'none';

    document.getElementById('btn-guardar').textContent =
        'Guardar Cambios';

    document.getElementById('btn-cancelar').style.display =
        'inline-block';

    [
        'numero_control',
        'nombre',
        'carrera',
        'correo_institucional'
    ].forEach(id => {
        document.getElementById(id).classList.remove('input-error');

        document.getElementById(`error-${id}`).style.display = 'none';
    });
}


// ==========================================
// RESTABLECER FORMULARIO
// ==========================================

function resetearFormulario() {
    form.reset();

    document.getElementById('modo-edicion').value = 'false';

    document.getElementById('form-titulo').textContent =
        'Registrar Nuevo Estudiante';

    const inputControl = document.getElementById('numero_control');
    inputControl.disabled = false;

    document.getElementById('grupo-creditos').style.display = 'block';

    document.getElementById('btn-guardar').textContent =
        'Registrar Expediente';

    document.getElementById('btn-cancelar').style.display = 'none';

    [
        'numero_control',
        'nombre',
        'carrera',
        'correo_institucional'
    ].forEach(id => {
        document.getElementById(id).classList.remove('input-error');

        document.getElementById(`error-${id}`).style.display = 'none';
    });
}


// ==========================================
// BAJA LÓGICA Y REACTIVACIÓN
// ==========================================

async function aplicarBajaLogica(numeroControl, nuevoEstado) {

    const accion = nuevoEstado ? 'reactivar' : 'dar de baja';

    const confirmar = confirm(
        `¿Está seguro de que desea ${accion} el expediente ${numeroControl}?`
    );

    if (!confirmar) {
        return;
    }

    try {
        const response = await fetch(
            `/api/estudiantes/${encodeURIComponent(numeroControl)}/baja`,
            {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    activo: nuevoEstado
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            mostrarAlerta(
                data.error || 'No fue posible cambiar el estado.',
                'error'
            );
            return;
        }

        mostrarAlerta(data.mensaje, 'exito');

        await cargarEstudiantes();

    } catch (error) {
        console.error('Error al procesar baja lógica:', error);
        mostrarAlerta(
            'Error de conexión al procesar la baja lógica.',
            'error'
        );
    }
}
