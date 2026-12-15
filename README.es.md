# Notas al margen

[English](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.md) · [简体中文](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.zh.md) · [日本語](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.ja.md) · **Español** · [Français](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.fr.md) · [Deutsch](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.de.md) · [Português](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.pt.md) · [Русский](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.ru.md)

Selecciona una línea en un documento, un archivo de código o un chat de DeepSeek Harness (DSH) y **pregunta por ella ahí mismo**. Las respuestas quedan vinculadas al fragmento al que se refieren.

![Seleccionas el 18 de junio, preguntas «¿Es correcta esta fecha?» y añades la pregunta a una revisión. El agente encuentra el 19 de junio en el calendario del voluntariado.](https://raw.githubusercontent.com/starryexplorer91-spec/dsh-margin-notes/main/docs/review-flow.es.png)

**¿El 18 o el 19 de junio?** Añade la fecha del anuncio y la del calendario a la misma revisión. Encima del documento, elige **Por enviar → Enviar revisión**. En lugar de adivinar la fecha, el agente señala la discrepancia.

*Capturas reales de DSH con un aviso ficticio en chino sobre un evento. Se han ocultado los nombres de las sesiones y se han añadido indicaciones para cada paso.*

## Instalación

En DSH, abre **Complementos → Agregar complemento** y pega esta dirección en **Nombre del paquete del complemento**:

```text
https://github.com/starryexplorer91-spec/dsh-margin-notes
```

Pulsa **Instalar** y luego **Habilitar ahora**. Si se te pide reiniciar DSH, ciérralo por completo y vuelve a abrirlo.

## Pruébalo en un chat

1. Cuando el agente termine de responder, selecciona una frase y pulsa **Comentar**.
2. Escribe «¿Puedes darme un ejemplo?» y pulsa **Enviar nota**.
3. Abre **Notas** en la barra superior para ver la respuesta. Pulsa **Responder** para continuar o **Resolver** cuando hayas terminado. En pantallas pequeñas, busca el icono de la bandeja de entrada.

## Revisa un documento

Abre un archivo en el panel derecho y selecciona texto. Si no aparece **Comentar**, cambia la vista previa a **Notas · Markdown** o **Notas · Código fuente**.

- Pulsa **Añadir a la revisión** en cada fragmento. Aún no se enviará nada.
- Abre **Por enviar**, elige un destinatario y pulsa **Enviar revisión**.
- Pulsa una cita en la bandeja de revisiones para volver a ese punto del documento.

**¿Solo quieres una opinión?** Elige **Revisor temporal**. No puede editar archivos. Para pedir cambios, elige un chat con permiso de escritura e indica el nombre del archivo.

El complemento usa el idioma elegido en DSH. Si no está disponible, usa el inglés. No traduce tu contenido.

[Uso, privacidad y solución de problemas](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/docs/guide.es.md)

## Proyecto

[Cambios](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/CHANGELOG.md) · [Cómo contribuir](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/CONTRIBUTING.md) · [Informar de un problema de seguridad en privado](https://github.com/starryexplorer91-spec/dsh-margin-notes/security/advisories/new)

El código propio se distribuye bajo [0BSD](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/LICENSE). Las dependencias incluidas conservan sus [licencias](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/NOTICE.md).
