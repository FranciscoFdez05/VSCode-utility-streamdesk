// Muestra solo los campos que corresponden al modo elegido: data-when="ajuste=valor".
const conditionalItems = [...document.querySelectorAll("[data-when]")];

function updateVisibility() {
	for (const item of conditionalItems) {
		const [setting, expected] = item.dataset.when.split("=");
		const control = document.querySelector(`[setting="${setting}"]`);
		item.hidden = (control.value ?? control.getAttribute("default")) !== expected;
	}
}

document.addEventListener("valuechange", updateVisibility, true);
window.addEventListener("load", updateVisibility);
updateVisibility();
