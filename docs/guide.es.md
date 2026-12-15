# Guía de Notas al margen

[English](guide.md) · [简体中文](guide.zh.md) · [日本語](guide.ja.md) · **Español** · [Français](guide.fr.md) · [Deutsch](guide.de.md) · [Português](guide.pt.md) · [Русский](guide.ru.md)

[Volver a la instalación y los primeros pasos](../README.es.md)

## Preguntas frecuentes

### ¿Qué hago si no puedo conectarme a GitHub durante la instalación?

Puedes [descargar el ZIP](https://github.com/starryexplorer91-spec/dsh-margin-notes/archive/refs/heads/main.zip) en un dispositivo con acceso a GitHub y copiarlo al equipo donde usas DSH.

Descomprime el ZIP y coloca la carpeta `dsh-margin-notes-main` en una ubicación permanente. Abre **Complementos → Agregar complemento**, introduce la ruta completa de la carpeta en **Nombre del paquete del complemento** y pulsa **Instalar** y luego **Habilitar ahora**. No introduzcas la ruta del ZIP. Conserva la carpeta después de instalar el complemento.

Si usas un paquete `.tgz`, descomprímelo y selecciona la carpeta `package` que contiene. Ninguna de las dos opciones requiere que compiles el código.

### ¿Por qué no aparece «Comentar» al seleccionar texto?

- **En un documento**: en el menú de vista previa del panel derecho, elige **Notas · Markdown** o **Notas · Código fuente** y selecciona texto en el cuerpo del documento. Funciona con Markdown, texto plano y los formatos de código más habituales. No puedes seleccionar texto directamente en archivos PDF, documentos de Word o imágenes.
- **En un chat**: empieza por seleccionar texto dentro de un solo mensaje. Puedes seleccionar tus mensajes y las respuestas completas del agente, pero no su razonamiento, los resultados de herramientas ni los archivos adjuntos.
- **Si no aparece en ninguno de los dos**: ve a **Complementos** y comprueba que «Notas al margen» esté activado. Si DSH te pide reiniciar, no basta con actualizar la página.

### ¿Cómo hago una pregunta sobre varios mensajes a la vez?

En la barra superior, pulsa **Notas → Seleccionar mensajes**. Puedes marcar los mensajes uno a uno o pulsar **Desde aquí** y **Hasta aquí** y luego desmarcar los que no quieras enviar dentro de ese intervalo. Si solo quieres enviar una frase, pulsa **Expandir** y selecciónala.

Así podrás hacer una pregunta sobre el conjunto de mensajes. Si quieres que el agente responda a varias preguntas por separado, escribe una nota en cada fragmento, pulsa **Añadir a la revisión** y envíalas todas juntas al final. Solo puedes agrupar notas de un mismo documento o de un mismo chat. Elige un único destinatario para todo el lote en **Por enviar**.

### Cerré el cuadro de comentario mientras escribía. ¿Dónde encuentro lo que escribí?

Si cierras el cuadro de comentario y contiene texto, se guarda un borrador. Los borradores de documentos aparecen encima de la vista previa. Para ver los de un chat, abre **Notas** en la barra superior y ve al final de la bandeja de revisiones. Ni los borradores ni las notas de **Por enviar** se han enviado al agente.

Los borradores, las respuestas y el estado de lectura se guardan en el navegador actual de este equipo y no se sincronizan entre dispositivos. Si cambias de navegador o de puerto web, o borras los datos del sitio, es posible que ya no veas el historial anterior.

### No he recibido respuesta. ¿Debo volver a enviar la nota?

Revisa primero el chat al que enviaste la nota. Puede que el agente siga trabajando o que haya dado una respuesta general solo en el chat. Vuelve a la conversación y pulsa **Actualizar respuestas**. Si enviaste varias notas juntas, el complemento no repite la misma respuesta general debajo de cada pregunta.

Si el envío se interrumpió, comprueba primero que el destinatario no lo haya recibido. Después, ve a **Por enviar** y pulsa **Revocar acceso y recuperar borradores**. El complemento no reenvía nada automáticamente.

### ¿Cómo le pido a otro agente que continúe?

Supongamos que el agente anterior sugirió cambiar «puerta oeste» por «puerta sur». En la conversación original, pulsa **Responder**, escribe «Modifica el aviso del evento siguiendo esta sugerencia» y elige un chat con permiso de edición.

Pulsa **Revisar lo que se compartirá**, comprueba el destinatario y las preguntas y respuestas que se incluirán y pulsa **Confirmar envío**. Si prefieres no incluir el contexto anterior, desmarca **Incluir esta conversación** y explica en la nueva nota qué necesitas. Al cambiar de agente no se transfiere automáticamente todo el chat.

### ¿Al pulsar «Resolver» se modifica el texto original?

No. **Resolver** solo indica que has terminado de tratar el tema. Para retomarlo, ve a **Resueltas** y pulsa **Reabrir**. Seguirás recibiendo avisos si llegan nuevas respuestas, aunque la conversación esté resuelta.

### Si el texto ha cambiado, ¿puedo encontrar la frase que comenté?

Pulsa la cita en la bandeja de revisiones. El complemento buscará primero la frase original. Si ha cambiado y Git lleva el control de versiones del archivo, el complemento intentará localizar la zona del cambio. La nota conserva el texto que seleccionaste en su momento. Para comentar la nueva versión, vuelve a seleccionar la frase modificada.

Expande **Diferencias de Git** para ver qué líneas se han añadido o eliminado cerca de la frase desde el último commit. Se incluyen los cambios de todos, tanto los preparados para el próximo commit como los que no lo están. Esta vista no permite saber quién hizo cada cambio. El complemento no inicializa repositorios, no prepara cambios ni crea commits por ti.

La opción no aparece si no hay cambios relevantes, si Git no hace seguimiento del archivo, si falta permiso de lectura o si no se puede identificar el fragmento con suficiente certeza. Solo funciona con repositorios Git locales normales que la sesión actual pueda leer. También se omite si alguna de las versiones del archivo o el conjunto de diferencias supera 1 MiB.

## ¿Qué se comparte?

**Antes del envío**, los borradores se guardan localmente. **Al enviar**, el complemento entrega al destinatario el texto seleccionado, las notas, el nombre y la ubicación de la fuente y las instrucciones generales que hayas escrito. No adjunta automáticamente el archivo completo, los párrafos contiguos, otros borradores ni las diferencias de Git.

- **Agente habitual**: conserva el contexto y las herramientas de su sesión. La nota solo determina qué se adjunta esta vez; no restringe los permisos que el agente ya tenía.
- **Revisor temporal**: abre una sesión nueva de solo lectura. Solo puede consultar el material que le envías para revisar y responder a las notas. No puede abrir otros archivos ni ejecutar comandos. La sesión no se elimina automáticamente.
- **Preguntas de seguimiento**: puedes incluir las preguntas ya respondidas de esa conversación junto con sus respuestas. No se incluyen otras preguntas del mismo lote ni las instrucciones generales anteriores. Los intercambios anteriores solo sirven de referencia. Si el acceso ha caducado o se ha revocado, ya no se incluyen automáticamente. Antes de enviar, pulsa **Vista previa** para comprobar el texto exacto.

### ¿Cómo dejo de compartir una revisión?

Abre la revisión correspondiente y pulsa **Más acciones → Revocar acceso a la revisión**. El destinatario ya no podrá seguir leyendo las notas ni respondiendo a través del complemento. Esto afecta a todas las notas enviadas juntas en esa revisión. El permiso dura como máximo 30 días.

Revocar el acceso no retira los mensajes que el destinatario ya haya recibido. Si después compartiste esas preguntas y respuestas en otra revisión, tendrás que revocar el acceso a cada revisión por separado. Pulsar **Resolver**, eliminar el archivo original o borrar los datos del navegador no revoca el acceso.

### ¿Cuánto puedo enviar de una vez?

| Contenido | Límite |
| --- | --- |
| Una revisión | 80 notas, unos 1.5 MiB en total |
| Una cita | 1 MiB |
| Una nota o las instrucciones generales | 6,000 unidades de código UTF-16 por separado |
| Contexto de cada pregunta de seguimiento | Los 32 intercambios completos más recientes, hasta 128 KiB en total |

El agente recibe los textos largos por secciones. Si necesitas que revise cada sección, indícalo expresamente en la nota y comprueba en la conversación cuántas secciones ha leído. Si superas los límites, divide el envío en varios lotes.

## Desarrollo y pruebas

Para una instalación normal no necesitas seguir estos pasos. El complemento se desarrolló para las interfaces de DSH 0.3.0-rc.2. Para modificar el código fuente necesitas Node.js 22 o posterior y npm.

```sh
npm ci
npm test
npm run build && npm pack
```

El repositorio incluye el cliente precompilado. Si modificas el código fuente del cliente, vuelve a compilarlo e incluye los archivos generados en el mismo commit.

Las pruebas opcionales usan datos aislados y no necesitan tu historial de chats personales:

```sh
# Ejecutar pruebas de integración adicionales con la versión correspondiente del SDK de DSH
DSH_NOTE_MODULES="/path/to/dsh/node_modules/@deepseek-ai" npm test

# Ejecutar pruebas de interacción con Chrome instalado en este equipo
CHROME_BIN="/path/to/chrome" npm run test:browser
```

Estas pruebas no verifican las respuestas en sesiones reales. Después de instalar el complemento, envía una nota breve y comprueba que su respuesta aparezca en la bandeja de revisiones. Consulta las licencias de las dependencias en los [avisos de terceros](../NOTICE.md).

El complemento usa el idioma seleccionado en DSH. Si no reconoce ese idioma, usa el inglés. No traduce tu contenido.
