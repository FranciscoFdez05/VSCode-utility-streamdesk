<p align="center">
	<b>Español</b> · <a href="README.en.md"><img src="https://img.shields.io/badge/README-English-4EA1FF" alt="Read in English" /></a>
</p>

<p align="center">
	<img src="assets/logo.svg" alt="Logo de VSCode Utility Streamdesk" width="140" />
</p>

<h1 align="center">VSCode-utility-streamdesk</h1>

<p align="center">
	<img src="https://img.shields.io/badge/versi%C3%B3n-0.4.0-4EA1FF" alt="Versión 0.4.0" />
	<img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4" alt="Windows 10 y 11" />
	<img src="https://img.shields.io/badge/Linux-con%20OpenDeck-FCC624" alt="Linux con OpenDeck" />
	<img src="https://img.shields.io/badge/licencia-MIT-blue" alt="Licencia MIT" />
</p>

Controla y vigila Visual Studio Code desde un Stream Deck, con el software oficial de Elgato o con [OpenDeck](https://github.com/nekename/OpenDeck).

Las teclas muestran el estado real de VS Code, y todo pasa dentro de tu equipo.

<p align="center">
	<img src="assets/preview.png" alt="Teclas de ejemplo: conexión, Git, errores, tareas, depuración, terminal, archivos sin guardar, paleta, ventanas, abrir VS Code, IA, página web, carpeta y terminal de administrador" width="700" />
</p>

## ✨ Características ✨

| Acción | Qué hace | Qué muestra |
| --- | --- | --- |
| Conexión | Empareja el plugin con VS Code | La ventana conectada |
| Abrir VS Code | Lo abre aunque esté cerrado. Si ya está abierto, abre otra ventana o, si lo eliges, lo trae delante. También abre una carpeta reciente | Su icono o la carpeta |
| Ejecutar comando | Ejecuta cualquier comando, con argumentos si quieres | El texto que elijas |
| Atajo | Buscador de VS Code, paleta, buscar texto, archivo o ventana nuevos, guardar todo, pestañas, barras y más | Su icono |
| Tarea | Ejecuta una tarea de la carpeta | En curso, correcta o con error |
| Depuración | Inicia, para, reinicia, continúa y avanza paso a paso | Si hay sesión y si está en pausa |
| Terminal | Abre un terminal en la carpeta del proyecto: en VS Code, externo o de administrador. También ejecuta un comando fijo | Su texto |
| Git | Commit, push, pull y sincronizar | Rama y número de cambios |
| Estado | Abre los problemas, guarda todo o busca un archivo | Errores y avisos, sin guardar, o archivo y lenguaje |
| Ventanas | Cambia de ventana o abre una carpeta reciente | El nombre |
| IA | Abre Claude, ChatGPT, Copilot o Gemini, en una pestaña junto a los chats, en la barra lateral o en la web | El asistente y dónde se abre |
| Página web | Abre una dirección en el navegador o dentro de VS Code | La página |
| Carpeta | Abre la carpeta del proyecto o del archivo activo en tu gestor de archivos | Su icono |
| Dial | Cambia de pestaña o de zoom | La ventana |

- Funciona con varias ventanas: cada tecla sigue a la enfocada, o a la que fijes.
- Los cambios llegan en el momento, sin sondeo.
- Si algo falla, la tecla dice qué: `Sin VS Code`, `Sin emparejar`, `Denegado`, `Carpeta no confiable`...
- Sin telemetría.

Son dos piezas que se hablan entre ellas: un plugin para el Stream Deck y una extensión para VS Code.

## 🖥 Requisitos

VS Code 1.100 o superior, y una de estas combinaciones:

| Sistema | Programa | Requisito extra |
| --- | --- | --- |
| Windows 10 u 11 | Elgato Stream Deck 7.1 o superior | Ninguno: incluye su propio Node.js |
| Windows 10 u 11 | OpenDeck (revisado con el código de la 2.14.3) | [Node.js](https://nodejs.org) 20.5.1 o superior, en el PATH |
| Linux | OpenDeck (revisado con el código de la 2.14.3) | [Node.js](https://nodejs.org) 20.5.1 o superior, en el PATH |

## 📦 Guía de instalación ⚙

Hacen falta las dos piezas. Descárgalas de la [última versión](https://github.com/FranciscoFdez05/VSCode-utility-streamdesk/releases/latest):

| Pieza | Archivo |
| --- | --- |
| Plugin | `.streamDeckPlugin` |
| Extensión de VS Code | `.vsix` |

`SHA256SUMS` permite comprobar las descargas. Los cambios están en el [CHANGELOG](vscode-extension/CHANGELOG.md).

### Plugin

- **Elgato Stream Deck:** haz doble clic en el `.streamDeckPlugin` y confirma la instalación.
- **OpenDeck, en Windows o Linux:** en **Plugins**, instala el `.streamDeckPlugin` desde el archivo. Con el Flatpak, Node.js tiene que estar instalado en el sistema.

### Extensión de VS Code

1. En la paleta (`Ctrl+Mayús+P`), elige **Extensions: Install from VSIX...** y abre el `.vsix`.
2. En el programa del Stream Deck, arrastra **Conexión** a una tecla. En sus ajustes, pulsa **Mostrar y copiar**.
3. En la paleta de VS Code, ejecuta **Stream Deck: Emparejar** y pega el código.

Solo se empareja una vez: vale para todas las ventanas, y para Elgato y OpenDeck.

Al actualizar, instala las dos piezas a la vez: una versión antigua de la extensión no entiende las acciones nuevas.

### Instalar desde el código

Hace falta Node.js 22.18 o superior. Estos instaladores compilan las dos piezas, colocan el plugin y explican cómo instalar la extensión:

| Sistema | Pasos |
| --- | --- |
| Windows con Elgato | Doble clic en `instalar.cmd` y escribe `1` |
| Windows con OpenDeck | Cierra OpenDeck desde la bandeja, doble clic en `instalar.cmd` y escribe `2` |
| Linux con OpenDeck | Cierra OpenDeck y ejecuta `sh instalar.sh` |

Para compilar a mano:

```bash
npm ci
npm run pack
```

Los dos paquetes quedan en `dist/`.

## 📋 Guía de uso 🕹

1. Arrastra una acción a una tecla y elige qué hace en sus ajustes.
2. En **Ventana**, deja la enfocada o fija una. Si pulsas con otro programa delante, se usa la última ventana enfocada.
3. La primera vez que una tecla ejecuta una tarea, un comando de terminal o un comando fuera de tu lista, VS Code pregunta: permitir una vez, siempre o denegar.

| Ajuste de VS Code | Para qué sirve |
| --- | --- |
| `vscodeUtilityStreamdesk.allowedCommands` | Comandos que no piden confirmación |
| `vscodeUtilityStreamdesk.confirmGitOperations` | Operaciones de Git que la piden siempre. Por defecto, commit y push |
| `vscodeUtilityStreamdesk.fileManager` | Programa que abre las carpetas. Vacío, usa el predeterminado del sistema |
| `vscodeUtilityStreamdesk.basePort` | Primer puerto. Tiene que ser el mismo que en la acción **Conexión** |

El commit usa el mensaje escrito en el panel de Git. Si no hay archivos preparados, incluye todos los cambios, y la confirmación lo dice.

### Seguridad

El plugin escucha solo en `127.0.0.1`. Este es el modelo de amenazas:

| Situación | Qué pasa |
| --- | --- |
| Una web intenta conectar | Se rechaza: los navegadores envían `Origin`, y no se acepta ninguno |
| Otro programa intenta conectar sin el código | Se cierra la conexión sin procesar nada más. Hay límites de tamaño, tiempo e intentos |
| Otro programa ocupa el puerto y se hace pasar por el plugin | No recibe el código, porque nunca se envía. La extensión exige una prueba y no obedece |
| Se filtra el código | Quien lo tenga puede conectar desde tu equipo, pero siguen valiendo la lista permitida y las confirmaciones. Pulsa **Generar otro** para anularlo |
| Un repositorio intenta ampliar tus permisos | No puede: esos ajustes solo se leen de tu usuario. Y en una carpeta no confiable no se ejecutan tareas, terminal, depuración ni Git |
| Un programa malicioso con tu mismo usuario | **No protege de esto.** Puede leer el código del plugin, que está sin cifrar en `%APPDATA%\vscode-utility-streamdesk` o `~/.config/vscode-utility-streamdesk` |

- En VS Code, el código se guarda en su almacén de secretos.
- **Stream Deck: Olvidar permisos concedidos** borra los "siempre".
- **Stream Deck: Mostrar registro** enseña qué se ha ejecutado. No guarda argumentos, textos ni rutas.
- La conexión no va cifrada. Un administrador del equipo podría leer el estado que se envía.
- No escribas contraseñas en una tecla: el programa del Stream Deck guarda sus ajustes sin cifrar.

### Limitaciones

- **Remote (SSH, WSL y contenedores):** la extensión corre en tu equipo. No muestra la rama ni los cambios, porque la extensión Git está en el otro lado. El resto no está probado.
- **Dials:** en OpenDeck, revisados solo con su código. Hace falta un dispositivo con dials.
- **Cambiar de ventana:** no llega a las ventanas sin carpeta. Windows puede limitarse a hacer parpadear la barra de tareas.
- **Recientes:** aparecen las carpetas que hayas abierto con la extensión conectada. Con VS Code cerrado, usa **Abrir VS Code**.
- **Tareas:** sin código de salida, como al pararlas a mano, la tecla vuelve a su estado normal.
- **IA:** para abrirla en VS Code hace falta la extensión oficial de cada asistente. Si no está, la tecla dice `Falta la extension`.
- **Terminal de administrador:** en Windows lo confirmas en el aviso del sistema. En Linux se abre dentro de VS Code con `sudo`.
- Los textos están solo en español.

### Diferencias entre los dos programas

| Tema | Elgato Stream Deck | OpenDeck |
| --- | --- | --- |
| Node.js | Trae el suyo | Usa el del sistema |
| Linux | No existe | Sí |
| Imágenes | Sin efectos secundarios | Cada cambio marca el perfil para guardarse, así que solo se envía lo que cambia |

## 🤝 Contribuciones 🤝

Antes de enviar cambios, ejecuta `npm run build`, `npm run lint`, `npm test` y `npm run test:extension`. El último descarga un VS Code aparte y no toca el tuyo. Después repasa la [checklist de pruebas manuales](docs/checklist-pruebas.md).

## 📜 Licencia

[MIT](LICENSE). Incluye [sdpi-components](https://sdpi-components.dev), de Corsair Memory Inc. y colaboradores. Los avisos de todas las dependencias van dentro de cada paquete, en `THIRD-PARTY-NOTICES.txt`.

Proyecto independiente, sin relación con Microsoft, Elgato ni OpenDeck.

---

<p align="center">Developed with ❤ by <a href="https://github.com/FranciscoFdez05">Francisco</a></p>
