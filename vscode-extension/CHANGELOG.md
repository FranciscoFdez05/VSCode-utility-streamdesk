# Cambios

## 0.4.0

Primera versión publicada con archivos para descargar: hasta ahora había que compilar el proyecto. Son dos piezas, y hay que instalar las dos, también al actualizar:

- `VSCode-utility-streamdesk-0.4.0.streamDeckPlugin`: el plugin, para Elgato Stream Deck en Windows y para OpenDeck en Windows y Linux.
- `VSCode-utility-streamdesk-0.4.0.vsix`: la extensión de VS Code.

Los cambios son respecto a la 0.2.0, que solo estaba disponible como código.

### Cambiado

- Terminal: «Terminal nuevo en VS Code» se abre siempre en la carpeta del proyecto. Si la ventana tiene varias carpetas, usa la del archivo activo en lugar de preguntar cuál.
- Terminal: el comando fijo también se ejecuta en la carpeta del proyecto del archivo activo cuando hay que crear su terminal.

### Añadido

- Acción «Abrir VS Code»: funciona con VS Code cerrado. Si ya está abierto, abre otra ventana o, si lo eliges, trae delante la que hay. También abre una carpeta reciente. Si no encuentra el programa, puedes escribir su ruta.
- Acción «IA»: abre Claude, ChatGPT (Codex), GitHub Copilot o Gemini en una pestaña junto a los demás chats, en la barra lateral o en su web. Dentro de VS Code hace falta la extensión oficial de cada uno; si no está, la tecla dice «Falta la extension». Gemini no tiene chat en pestaña y abre siempre su panel.
- Acción «Página web»: abre una dirección en el navegador o en una pestaña de VS Code. Dentro de VS Code pide permiso la primera vez.
- Acción «Carpeta»: abre la carpeta del proyecto o la del archivo activo en el gestor de archivos del sistema. Para usar otro programa, escribe su ruta en el ajuste `vscodeUtilityStreamdesk.fileManager`.
- Terminal: cuatro opciones nuevas, que son terminal externo, terminal de administrador, dividir y limpiar. El de administrador pide permiso a Windows cada vez; en Linux se abre dentro de VS Code con `sudo`. En una carpeta no confiable no se abre.
- Atajo: once opciones nuevas, que son buscador de VS Code, buscar texto en archivos, ir a símbolo, archivo nuevo, ventana nueva, cerrar pestaña, reabrir pestaña cerrada, dividir editor, explorador, chat rápido y ajustes.
- Los dos paquetes incluyen los avisos de licencia de las dependencias que llevan dentro, en `THIRD-PARTY-NOTICES.txt`.

## 0.2.0

Primera versión.
