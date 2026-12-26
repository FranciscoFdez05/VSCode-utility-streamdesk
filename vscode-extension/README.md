# VSCode Utility Streamdesk

Controla y vigila VS Code desde un Stream Deck, con el software de Elgato o con [OpenDeck](https://github.com/nekename/OpenDeck). Funciona en Windows y Linux.

**Esta extensión necesita el plugin de Stream Deck del mismo proyecto.** Descárgalo en [GitHub](https://github.com/FranciscoFdez05/VSCode-utility-streamdesk/releases/latest), en la misma versión que la extensión.

## Qué permite

- Ejecutar comandos, tareas, depuración, terminal y Git desde las teclas.
- Ver en ellas errores, avisos, archivos sin guardar, rama, tareas y sesión de depuración.
- Trabajar con varias ventanas a la vez.

## Primer uso

1. En el programa del Stream Deck, arrastra la acción **Conexión** a una tecla y pulsa **Mostrar y copiar**.
2. En VS Code, ejecuta **Stream Deck: Emparejar** y pega el código.

## Permisos

- Solo se ejecutan sin preguntar los comandos de `vscodeUtilityStreamdesk.allowedCommands`. Los demás piden confirmación.
- Las tareas y los textos de terminal la piden la primera vez. El commit y el push, siempre, salvo que lo cambies en `vscodeUtilityStreamdesk.confirmGitOperations`.
- En una carpeta no confiable no se ejecutan tareas, terminal, depuración ni Git.
- La conexión no sale de tu equipo y no hay telemetría.

## Limitaciones

En ventanas remotas (SSH, WSL y contenedores) no se muestran la rama ni los cambios.

## Licencia

MIT
