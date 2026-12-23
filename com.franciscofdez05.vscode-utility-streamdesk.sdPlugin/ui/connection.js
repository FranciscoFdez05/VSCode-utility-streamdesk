const { streamDeckClient } = window.SDPIComponents;
const elements = Object.fromEntries(["status", "code", "showCode", "newCode", "port", "savePort", "environment"].map((id) => [id, document.getElementById(id)]));
const statusRefreshMs = 3000;

function send(payload) {
	streamDeckClient.send("sendToPlugin", payload);
}

function describeStatus({ port, windows }) {
	if (port === null) {
		return "Todos los puertos del rango están ocupados.";
	}
	return windows.length > 0 ? `Conectado (puerto ${port}): ${windows.join(", ")}` : `Sin ventanas conectadas. Escuchando en el puerto ${port}.`;
}

streamDeckClient.sendToPropertyInspector.subscribe(({ payload }) => {
	if (payload?.type === "status") {
		elements.status.textContent = describeStatus(payload);
		elements.environment.textContent = payload.environment;
		if (document.activeElement !== elements.port && !elements.port.dataset.edited) {
			elements.port.value = payload.basePort;
		}
	} else if (payload?.type === "pairingCode") {
		elements.code.value = payload.code;
		elements.code.select();
		// El programa puede negar el portapapeles moderno: esta forma funciona con el texto seleccionado.
		document.execCommand("copy");
	}
});

elements.showCode.addEventListener("click", () => send({ type: "getPairingCode" }));
elements.newCode.addEventListener("click", () => send({ type: "regeneratePairingCode" }));
elements.port.addEventListener("input", () => (elements.port.dataset.edited = "true"));
elements.savePort.addEventListener("click", () => {
	delete elements.port.dataset.edited;
	send({ type: "setBasePort", port: Number(elements.port.value) });
});

send({ type: "getStatus" });
setInterval(() => send({ type: "getStatus" }), statusRefreshMs);
