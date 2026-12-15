# Randnotizen

[English](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.md) · [简体中文](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.zh.md) · [日本語](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.ja.md) · [Español](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.es.md) · [Français](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.fr.md) · **Deutsch** · [Português](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.pt.md) · [Русский](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.ru.md)

Markiere in DeepSeek Harness (DSH) eine Zeile in einem Dokument, einer Codedatei oder einem Chat und **stelle deine Frage direkt an dieser Stelle**. Die Antworten bleiben mit der jeweiligen Passage verknüpft.

![Markiere den 18. Juni, frage „Stimmt das Datum?“ und merke die Frage zur Prüfung vor. Im Einsatzplan der Freiwilligen findet der Agent den 19. Juni.](https://raw.githubusercontent.com/starryexplorer91-spec/dsh-margin-notes/main/docs/review-flow.de.png)

**18. oder 19. Juni?** Nimm die Datumsangaben aus der Ankündigung und dem Einsatzplan in dieselbe Prüfanfrage auf. Wähle über dem Dokument **Vorgemerkt → Prüfanfrage senden**. Der Agent weist auf den Widerspruch hin, statt zu raten.

*Echte DSH-Screenshots mit einer fiktiven Veranstaltungsankündigung auf Chinesisch. Die Sitzungsnamen sind ausgeblendet, die Schritte beschriftet.*

## Installation

Öffne in DSH **Plugins → Plugin hinzufügen** und füge diese Adresse in das Feld **Name des Plugin-Pakets** ein:

```text
https://github.com/starryexplorer91-spec/dsh-margin-notes
```

Wähle **Installieren** und dann **Jetzt aktivieren**. Falls DSH dich zum Neustart auffordert, beende DSH vollständig und öffne es erneut.

## Im Chat ausprobieren

1. Sobald der Agent fertig geantwortet hat, markiere einen Satz und klicke auf **Kommentieren**.
2. Frage „Kannst du mir ein Beispiel geben?“ und klicke auf **Notiz senden**.
3. Öffne oben in der Leiste **Notizen**, um die Antwort zu lesen. Wähle **Antworten**, um nachzufragen, oder **Als erledigt markieren**, wenn du fertig bist. Auf schmalen Bildschirmen erkennst du den Posteingang am Ablagesymbol.

## Ein Dokument prüfen lassen

Öffne rechts eine Datei und markiere etwas Text. Falls **Kommentieren** fehlt, wechsle in der Vorschau zu **Notizen · Markdown** oder **Notizen · Quelltext**.

- Klicke bei jeder Passage auf **Zur Prüfung vormerken**. Dabei wird noch nichts gesendet.
- Öffne **Vorgemerkt**, wähle einen Empfänger und klicke auf **Prüfanfrage senden**.
- Klicke im Posteingang auf ein Zitat, um zur entsprechenden Stelle im Dokument zu springen.

**Du möchtest nur eine Rückmeldung?** Wähle **Temporärer Prüfer**. Dieser Agent kann keine Dateien bearbeiten. Für Änderungen wähle einen Chat mit Schreibzugriff und nenne die Datei.

Das Plugin übernimmt die in DSH eingestellte Sprache. Ist sie nicht verfügbar, verwendet es Englisch. Deine Inhalte werden nicht übersetzt.

[Anleitung, Datenschutz und Fehlerbehebung](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/docs/guide.de.md)

## Projekt

[Änderungen](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/CHANGELOG.md) · [Mitmachen](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/CONTRIBUTING.md) · [Sicherheitsproblem vertraulich melden](https://github.com/starryexplorer91-spec/dsh-margin-notes/security/advisories/new)

Der eigene Projektcode steht unter [0BSD](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/LICENSE). Mitgelieferte Abhängigkeiten behalten ihre [Lizenzen](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/NOTICE.md).
