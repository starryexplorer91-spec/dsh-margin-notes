# Anleitung für Randnotizen

[English](guide.md) · [简体中文](guide.zh.md) · [日本語](guide.ja.md) · [Español](guide.es.md) · [Français](guide.fr.md) · **Deutsch** · [Português](guide.pt.md) · [Русский](guide.ru.md)

[Zurück zu Installation und ersten Schritten](../README.de.md)

## Häufige Fragen

### Was kann ich tun, wenn GitHub bei der Installation nicht erreichbar ist?

Du kannst auf einem Gerät mit Zugriff auf GitHub [die ZIP-Datei herunterladen](https://github.com/starryexplorer91-spec/dsh-margin-notes/archive/refs/heads/main.zip) und sie auf den Computer kopieren, auf dem DSH läuft.

Entpacke die Datei und lege den Ordner `dsh-margin-notes-main` an einem festen Ort ab. Gib unter **Plugins → Plugin hinzufügen** im Feld **Name des Plugin-Pakets** den vollständigen Pfad zu diesem Ordner ein. Klicke auf **Installieren** und dann auf **Jetzt aktivieren**. Gib nicht den Pfad zur ZIP-Datei ein. Behalte den Ordner nach der Installation.

Wenn du ein `.tgz`-Paket verwendest, entpacke es und wähle den darin enthaltenen Ordner `package`. In beiden Fällen musst du nichts selbst kompilieren.

### Warum erscheint nach dem Markieren kein „Kommentieren“?

- **Im Dokument:** Wähle im Vorschaumenü rechts **Notizen · Markdown** oder **Notizen · Quelltext** und markiere dann den Text. Das funktioniert in Markdown-, Text- und gängigen Codedateien, aber nicht direkt in PDFs, Word-Dokumenten oder Bildern.
- **Im Chat:** Markiere zunächst Text innerhalb einer einzelnen Nachricht. Du kannst deine eigenen Nachrichten und abgeschlossene Antworten des Agenten auswählen, nicht aber Gedankengänge, Werkzeugausgaben oder Anhänge.
- **Wenn die Schaltfläche an beiden Stellen fehlt:** Prüfe unter **Plugins**, ob „Randnotizen“ aktiviert ist. Falls DSH einen Neustart verlangt, reicht es nicht, die Seite neu zu laden.

### Wie stelle ich eine Frage zu mehreren Chatnachrichten?

Wähle oben in der Leiste **Notizen → Nachrichten auswählen**. Setze bei den gewünschten Nachrichten einzeln ein Häkchen oder lege mit **Hier beginnen** und **Hier enden** einen Bereich fest. Entferne danach die Häkchen bei den Nachrichten dazwischen, die du nicht mitsenden möchtest. Für einen einzelnen Satz klicke auf **Aufklappen** und markiere den Satz.

So stellst du eine gemeinsame Frage zu allen ausgewählten Nachrichten. Soll der Agent mehrere Fragen einzeln beantworten, schreibe zu jeder Stelle eine Notiz, klicke jeweils auf **Zur Prüfung vormerken** und sende am Ende alles zusammen. Du kannst nur Notizen aus demselben Dokument oder demselben Chat bündeln. Wähle unter **Vorgemerkt** einen gemeinsamen Empfänger.

### Wo finde ich eine Notiz, die ich vor dem Fertigschreiben geschlossen habe?

Wenn du das Eingabefeld schließt und es nicht leer ist, wird ein Entwurf gespeichert. Entwürfe für Dokumente findest du über der Vorschau. Für Chatentwürfe öffne oben in der Leiste **Notizen** und scrolle im Posteingang nach unten. Weder Entwürfe noch Notizen unter **Vorgemerkt** wurden bereits an den Agenten gesendet.

Entwürfe, Antworten und Lesestatus werden auf diesem Gerät im aktuellen Browser gespeichert und nicht zwischen Geräten synchronisiert. Wenn du den Browser oder den Port der Weboberfläche wechselst oder die Websitedaten löschst, sind frühere Einträge möglicherweise nicht mehr sichtbar.

### Ich bekomme keine Antwort. Soll ich die Notiz erneut senden?

Sieh zuerst in der Sitzung nach, an die du die Notiz gesendet hast. Vielleicht arbeitet der Agent noch daran oder hat nur eine zusammenfassende Antwort im Chat gegeben. Kehre zur Diskussion zurück und klicke auf **Antworten aktualisieren**. Bei einer gemeinsamen Prüfanfrage kopiert das Plugin eine Sammelantwort nicht unter jede einzelne Frage.

Wenn der Versand unterbrochen wurde, vergewissere dich zuerst, dass die Anfrage nicht angekommen ist. Klicke dann unter **Vorgemerkt** auf **Freigabe widerrufen und Entwürfe wiederherstellen**. Das Plugin sendet nichts automatisch erneut.

### Wie kann ein anderer Agent die Arbeit fortsetzen?

Angenommen, der erste Agent hat vorgeschlagen, „Westtor“ durch „Südtor“ zu ersetzen. Klicke in der ursprünglichen Diskussion auf **Antworten**, schreibe „Bitte ändere die Veranstaltungsankündigung wie vorgeschlagen“ und wähle eine Sitzung mit Schreibzugriff.

Klicke auf **Freigabe prüfen**, kontrolliere den Empfänger sowie die Fragen und Antworten, die mitgesendet werden, und klicke auf **Senden bestätigen**. Wenn du keinen früheren Austausch mitschicken möchtest, entferne das Häkchen bei **Diese Diskussion mitsenden** und beschreibe in der neuen Notiz genau, was du möchtest. Bei einem Agentenwechsel wird nicht automatisch der gesamte Chat weitergegeben.

### Wird der Originaltext geändert, wenn ich auf „Als erledigt markieren“ klicke?

Nein. **Als erledigt markieren** zeigt nur an, dass die Diskussion abgeschlossen ist. Um sie fortzusetzen, klicke unter **Erledigt** auf **Wieder öffnen**. Über neue Antworten wirst du auch bei erledigten Diskussionen benachrichtigt.

### Finde ich den kommentierten Satz wieder, wenn sich der Text inzwischen geändert hat?

Klicke im Posteingang auf das Zitat. Das Plugin sucht zuerst den ursprünglichen Satz. Wurde er geändert und wird die Datei von Git verwaltet, versucht das Plugin, die Stelle in der Nähe der Änderung zu finden. In der alten Notiz bleibt der damalige Wortlaut erhalten. Um die neue Fassung zu besprechen, markiere den geänderten Satz erneut.

Klappe **Git-Änderungen** auf, um zu sehen, welche Zeilen seit dem letzten Commit rund um die Passage hinzugekommen oder weggefallen sind. Die Ansicht umfasst sowohl für den nächsten Commit vorgemerkte als auch nicht vorgemerkte Änderungen aller Beteiligten. Daraus lässt sich nicht ablesen, wer etwas geändert hat. Das Plugin initialisiert keine Repositorys, merkt keine Änderungen für Commits vor und erstellt keine Commits.

Die Option erscheint nicht, wenn es keine relevanten Änderungen gibt, Git die Datei nicht nachverfolgt, der Lesezugriff fehlt oder die Zuordnung unsicher ist. Sie funktioniert nur bei gewöhnlichen lokalen Git-Repositorys, auf die die aktuelle Sitzung lesend zugreifen kann. Ist eine der Dateiversionen oder der Vergleich größer als 1 MiB, überspringt das Plugin den Vergleich ebenfalls.

## Was wird geteilt?

**Vor dem Senden** bleiben deine Entwürfe lokal gespeichert. **Beim Senden** erhält der Empfänger den markierten Text, deine Notizen, den Namen der Quelle, die Fundstelle und deinen übergreifenden Prüfauftrag. Die gesamte Datei, benachbarte Absätze, andere Entwürfe oder Git-Änderungen werden nicht automatisch mitgesendet.

- **Regulärer Agent:** Er kann weiterhin auf den Kontext und die Werkzeuge seiner bisherigen Sitzung zugreifen. Die Notiz bestimmt nur, was diesmal mitgesendet wird. Bestehende Berechtigungen schränkt sie nicht ein.
- **Temporärer Prüfer:** Für ihn wird eine neue Sitzung mit reinem Lesezugriff geöffnet. Er kann nur das bereitgestellte Prüfmaterial lesen und darauf antworten, keine anderen Dateien öffnen und keine Befehle ausführen. Die Sitzung wird nicht automatisch gelöscht.
- **Rückfragen:** Du kannst bereits beantwortete Fragen und die zugehörigen Antworten aus dieser Diskussion mitsenden. Andere Fragen derselben Prüfanfrage und der frühere Prüfauftrag sind nicht enthalten. Frühere Fragen und Antworten dienen nur zur Orientierung. Ist die Freigabe abgelaufen oder widerrufen, werden sie nicht mehr automatisch angefügt. Mit **Vorschau** kannst du vor dem Senden den genauen Wortlaut prüfen.

### Wie beende ich die Freigabe?

Öffne die betreffende Prüfanfrage und wähle **Weitere Aktionen → Freigabe für diese Prüfung widerrufen**. Der Empfänger kann dann über das Plugin weder weiterlesen noch antworten. Das gilt für alle gemeinsam gesendeten Notizen dieser Anfrage. Die Freigabe gilt höchstens 30 Tage.

Bereits zugestellte Nachrichten lassen sich durch den Widerruf nicht zurückholen. Wenn du Fragen und Antworten später in einer weiteren Anfrage geteilt hast, musst du die Freigabe dort separat widerrufen. Weder **Als erledigt markieren** noch das Löschen der Originaldatei oder der Browserdaten ersetzt den Widerruf.

### Wie viel kann ich auf einmal senden?

| Inhalt | Obergrenze |
| --- | --- |
| Pro Prüfanfrage | 80 Notizen, insgesamt etwa 1,5 MiB |
| Pro Zitat | 1 MiB |
| Pro Notiz und pro Prüfauftrag | Je 6.000 UTF-16-Codeeinheiten |
| Frühere Fragen und Antworten pro Rückfrage | Die letzten 32 vollständigen Frage-Antwort-Paare, insgesamt höchstens 128 KiB |

Lange Texte erhält der Agent abschnittsweise. Soll er jeden Abschnitt einzeln prüfen, schreibe das ausdrücklich in die Notiz. In der Diskussion kannst du nachsehen, wie viele Abschnitte er gelesen hat. Bei Überschreitung der Obergrenzen verteile die Notizen auf mehrere Anfragen.

## Entwicklung und Tests

Für die normale Installation sind diese Schritte nicht nötig. Das Plugin wurde für die Schnittstellen von DSH 0.3.0-rc.2 entwickelt. Um den Quelltext zu ändern, benötigst du Node.js 22 oder neuer und npm.

```sh
npm ci
npm test
npm run build && npm pack
```

Das Repository enthält den vorkompilierten Client. Wenn du dessen Quelltext änderst, erstelle den Client neu und nimm die aktualisierten Build-Dateien in denselben Commit auf.

Die optionalen Tests verwenden isolierte Testdaten und benötigen keine persönlichen Chatverläufe:

```sh
# Zusätzliche Integrationstests mit der passenden Version des DSH SDK ausführen
DSH_NOTE_MODULES="/path/to/dsh/node_modules/@deepseek-ai" npm test

# Interaktionstests mit lokal installiertem Chrome ausführen
CHROME_BIN="/path/to/chrome" npm run test:browser
```

Diese Tests prüfen nicht, ob Antworten in echten Sitzungen ankommen. Sende nach der Installation eine kurze Notiz und prüfe, ob die zugehörige Antwort im Posteingang erscheint. Angaben zu den Lizenzen der Abhängigkeiten findest du in den [Drittanbieterhinweisen](../NOTICE.md).

## Sprache

Das Plugin übernimmt die in DSH eingestellte Sprache. Ist sie unbekannt oder nicht verfügbar, verwendet es Englisch. Deine eigenen Inhalte werden nicht übersetzt.
