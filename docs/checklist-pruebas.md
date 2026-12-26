# Checklist de pruebas manuales

Estas pruebas las hace una persona, con el dispositivo físico. Repite la parte común en cada combinación. Cierra el otro programa antes de empezar: solo uno puede usar el Stream Deck.

## Instalación, según la combinación

### Windows con Elgato Stream Deck

- [ ] El `.streamDeckPlugin` se instala con doble clic.

### Windows con OpenDeck

- [ ] `node --version` responde con la 20.5.1 o superior.
- [ ] El `.streamDeckPlugin` se instala desde **Plugins** y no sale ningún aviso.

### Linux con OpenDeck

- [ ] `node --version` responde con la 20.5.1 o superior.
- [ ] El `.streamDeckPlugin` se instala desde **Plugins** y no sale ningún aviso, sin Wine.

## Parte común

### Emparejamiento

- [ ] Aparecen las catorce acciones con su icono.
- [ ] Sin la extensión, las teclas dicen `Sin VS Code`. Con ella y sin código, `Sin emparejar`.
- [ ] En **Conexión**, **Mostrar y copiar** enseña el código y lo copia.
- [ ] Tras **Stream Deck: Emparejar**, la tecla muestra el nombre de la ventana.
- [ ] Al reiniciar el programa y VS Code, se conectan solos.
- [ ] **Generar otro** deja la tecla en `Sin emparejar`.
- [ ] Los textos de las teclas se leen enteros.

### Acciones

- [ ] **Abrir VS Code**: con VS Code cerrado, lo abre. Abierto, abre otra ventana. Con «La ventana que ya está abierta», la trae delante. Al salir del programa del Stream Deck, VS Code sigue abierto.
- [ ] **Atajo**: todos los modos hacen lo que dicen.
- [ ] **Ejecutar comando**: uno fuera de la lista abre la confirmación. Prueba las tres respuestas.
- [ ] **Tarea**: la lista se carga, y la tecla pasa a en curso y después a correcta o error.
- [ ] **Depuración**: iniciar, pausa en un punto, los tres pasos, continuar, reiniciar y parar.
- [ ] **Terminal**: el comando fijo pide permiso la primera vez y se ejecuta.
- [ ] **Terminal**: nuevo, externo y de administrador se abren en la carpeta del proyecto. Al rechazar el aviso de Windows, la tecla dice `Denegado`.
- [ ] **IA**: cada asistente instalado abre una pestaña junto a los chats (por defecto), su barra lateral y su web.
- [ ] **Página web**: se abre en el navegador y dentro de VS Code.
- [ ] **Carpeta**: abre el proyecto en el gestor predeterminado, y en otro con `fileManager`.
- [ ] **Git**: rama y cambios correctos. Commit y push piden confirmación, en un repositorio de pruebas.
- [ ] **Estado**: los tres modos cambian al editar.

### Varias ventanas

- [ ] Con dos ventanas, las teclas siguen a la enfocada.
- [ ] Una tecla fijada a la otra ventana actúa en ella. Al cerrarla dice `Ventana cerrada`.
- [ ] **Ventanas** trae delante la siguiente. Apunta si solo parpadea en la barra de tareas.
- [ ] **Abrir una carpeta reciente** la abre, o la enfoca si ya lo estaba.

### Seguridad

- [ ] En una carpeta no confiable, tarea, terminal, depuración y Git dicen `Carpeta no confiable`.
- [ ] **Stream Deck: Mostrar registro** no enseña argumentos ni textos.

### Solo con dials

- [ ] Girar cambia de pestaña o de zoom, y pulsar abre la lista o restaura el zoom.

### Remote, si lo usas

- [ ] Con SSH o WSL, la ventana se conecta. Apunta qué acciones funcionan.

## Qué está probado sin intervención

`npm test` arranca el plugin compilado como lo hace OpenDeck, con ventanas simuladas. `npm run test:extension` prueba la extensión en un VS Code aislado, en Windows.
