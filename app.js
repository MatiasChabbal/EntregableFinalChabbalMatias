let usuarios = [];
let usuarioActivo = null;
let conversionController = null;
const EXCHANGERATE_API_KEY = "";

document.addEventListener("DOMContentLoaded", async () => {

await cargarDatos();

const btnLogin = document.getElementById("btnLogin");
const btnTransferir = document.getElementById("btnTransferir");
const btnConvertir = document.getElementById("btnConvertir");
const btnResumen = document.getElementById("btnResumen");
const btnLogout = document.getElementById("btnLogout");

btnLogin.addEventListener("click", iniciarSesion);
btnTransferir.addEventListener("click", transferir);
btnConvertir.addEventListener("click", convertirMoneda);
btnResumen.addEventListener("click", mostrarResumenTransacciones);
btnLogout.addEventListener("click", logout);

});

// Cargar usuarios
async function cargarDatos() {
const dataLS = localStorage.getItem("usuarios");

if (dataLS) {
usuarios = JSON.parse(dataLS);
} else {
const res = await fetch("data.json");
const data = await res.json();


usuarios = data.usuarios;
guardarDatos();


}

usuarios = usuarios.map((u) => ({
...u,
transacciones: Array.isArray(u.transacciones) ? u.transacciones : []
}));
}

// Guardar datos
function guardarDatos() {
localStorage.setItem("usuarios", JSON.stringify(usuarios));
}

// LOGIN
function iniciarSesion() {
const user = document.getElementById("username").value.trim();
const pass = document.getElementById("password").value.trim();

const encontrado = usuarios.find(u =>
u.username === user && u.password === pass
);

if (!encontrado) {
alert("Credenciales incorrectas");
return;
}

usuarioActivo = encontrado;

document.getElementById("login").style.display = "none";
document.getElementById("panel").style.display = "block";

render();
}

// RENDER
function render() {
document.getElementById("userActivo").textContent = usuarioActivo.username;
document.getElementById("saldo").textContent = usuarioActivo.saldo;
}

// TRANSFERENCIA
function transferir() {
const destinoUser = document.getElementById("destino").value.trim();
const monto = Number(document.getElementById("monto").value);

const destino = usuarios.find(u => u.username === destinoUser);

if (!destino) {
alert("Usuario destino no existe");
return;
}

if (monto <= 0 || isNaN(monto)) {
alert("Monto inválido");
return;
}

if (monto > usuarioActivo.saldo) {
alert("Saldo insuficiente");
return;
}

usuarioActivo.saldo -= monto;
destino.saldo += monto;

const fecha = new Date().toLocaleString("es-AR");

usuarioActivo.transacciones.unshift({
tipo: "enviada",
usuario: destino.username,
monto,
fecha
});

destino.transacciones.unshift({
tipo: "recibida",
usuario: usuarioActivo.username,
monto,
fecha
});

guardarDatos();
render();

alert("Transferencia realizada");
const resumen = document.getElementById("resumen");
if (resumen.style.display === "block") {
    //Lo llamo 2 veces para que se actualice ya que con un llamado se cierra nomas.
    mostrarResumenTransacciones();
    mostrarResumenTransacciones();
}
}
function mostrarResumenTransacciones() {
const resumen = document.getElementById("resumen");
const lista = document.getElementById("listaTransacciones");

if (resumen.style.display === "none") {
lista.innerHTML = "";

if (!usuarioActivo.transacciones.length) {
const li = document.createElement("li");
li.textContent = "No hay transacciones registradas.";
lista.appendChild(li);
} else {
usuarioActivo.transacciones.forEach((t) => {
const li = document.createElement("li");
const accion = t.tipo === "enviada" ? "Enviada a" : "Recibida de";
li.textContent = `${t.fecha} - ${accion} ${t.usuario}: $${t.monto}`;
lista.appendChild(li);
});
}

resumen.style.display = "block";
return;
}

resumen.style.display = "none";
}

async function convertirMoneda() {
const monto = Number(document.getElementById("montoConversion").value);
const from = document.getElementById("monedaOrigen").value;
const to = document.getElementById("monedaDestino").value;
const resultado = document.getElementById("resultadoConversion");
const btnConvertir = document.getElementById("btnConvertir");

if (isNaN(monto) || monto <= 0) {
resultado.textContent = "Ingresá un monto válido mayor a 0.";
return;
}

if (from === to) {
resultado.textContent = "Elegí monedas distintas para convertir.";
return;
}

if (conversionController) {
conversionController.abort();
}

conversionController = new AbortController();
const timeoutId = setTimeout(() => conversionController.abort(), 10000);

btnConvertir.disabled = true;
resultado.textContent = "Consultando cotización...";

try {
const conversion = await obtenerConversionMoneda(monto, from, to, conversionController.signal);
resultado.textContent = `${formatearNumero(monto)} ${from} = ${formatearNumero(conversion.valorConvertido)} ${to} | Tasa: 1 ${from} = ${formatearNumero(conversion.tasa)} ${to} | Fuente: ${conversion.fuente}`;
} catch (error) {
if (error.name === "AbortError") {
resultado.textContent = "La consulta demoró demasiado o fue cancelada. Intentá nuevamente.";
} else {
resultado.textContent = `Error al convertir moneda: ${error.message}`;
}
} finally {
clearTimeout(timeoutId);
btnConvertir.disabled = false;
conversionController = null;
}
}

async function obtenerConversionMoneda(monto, from, to, signal) {
try {
return await convertirConExchangeRateHost(monto, from, to, signal);
} catch (error) {
if (error.name === "AbortError") {
throw error;
}

return await convertirConOpenErApi(monto, from, to, signal);
}
}

async function convertirConExchangeRateHost(monto, from, to, signal) {
const params = new URLSearchParams({
from,
to,
amount: String(monto)
});

if (EXCHANGERATE_API_KEY) {
params.append("access_key", EXCHANGERATE_API_KEY);
}

const res = await fetch(`https://api.exchangerate.host/convert?${params.toString()}`, {
signal
});

if (!res.ok) {
throw new Error("No se pudo obtener la cotización en exchangerate.host.");
}

const data = await res.json();

if (data.success === false) {
const detalle = data?.error?.info || "La API rechazó la solicitud.";
throw new Error(detalle);
}

const valorConvertido = Number(data.result);
const tasa = Number(data?.info?.rate);

if (!Number.isFinite(valorConvertido) || !Number.isFinite(tasa)) {
throw new Error("Formato inesperado en exchangerate.host.");
}

return {
valorConvertido,
tasa,
fuente: "exchangerate.host"
};
}

async function convertirConOpenErApi(monto, from, to, signal) {
const res = await fetch(`https://open.er-api.com/v6/latest/${from}`, {
signal
});

if (!res.ok) {
throw new Error("No se pudo obtener la cotización alternativa.");
}

const data = await res.json();
const tasa = Number(data?.rates?.[to]);

if (!Number.isFinite(tasa)) {
throw new Error("Formato inesperado en la API alternativa.");
}

return {
valorConvertido: monto * tasa,
tasa,
fuente: "open.er-api.com"
};
}

function formatearNumero(valor) {
return new Intl.NumberFormat("es-AR", {
maximumFractionDigits: 2
}).format(valor);
}

// LOGOUT
function logout() {
usuarioActivo = null;

document.getElementById("login").style.display = "block";
document.getElementById("panel").style.display = "none";
document.getElementById("resumen").style.display = "none";
}
